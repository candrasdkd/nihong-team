import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import vm from "node:vm";
import ts from "typescript";

// Execute the real service modules against a deterministic, transactional store.
// No Firebase project or network is used.
// `mocks` maps an import specifier suffix (e.g. "/hooks/useExchangeRate") to a
// stand-in module, for services that import browser-only or external modules.
export function ledgerHarness({ publicReportsEnabled = true, authenticated = true, mocks = {} } = {}) {
  const currentUser = authenticated ? { uid: "tester", email: "tester@example.test" } : null;
  const records = new Map();
  const versions = new Map();
  const modules = new Map();
  let sequence = 0;
  let afterQuery;
  const reads = [];
  const queries = [];
  const listeners = new Set();
  const clone = value => value === undefined ? undefined : structuredClone(value);
  const snapshot = (path, fromCache = false) => { const exists = records.has(path); const value = clone(records.get(path)); return { id: path.split("/").at(-1), exists: () => exists, data: () => value, metadata: { fromCache } }; };
  const write = (path, value, merge = false) => {
    const old = records.get(path) || {};
    const next = merge ? { ...old } : {};
    for (const [key, field] of Object.entries(value)) {
      next[key] = field && field.__increment !== undefined ? (old[key] || 0) + field.__increment : clone(field);
    }
    records.set(path, next);
    versions.set(path, (versions.get(path) || 0) + 1);
    for (const listener of listeners) if (listener.path === path) listener.callback(snapshot(path));
  };
  const firestore = {
    collection: (parent, ...parts) => ({ path: [parent.path, ...parts].filter(Boolean).join("/") }),
    doc: (parent, ...parts) => {
      const path = [parent.path, ...(parts.length ? parts : [String(++sequence)])].filter(Boolean).join("/");
      return { path, id: path.split("/").at(-1) };
    },
    where: (field, operator, value) => ({ field, operator, value }),
    orderBy: (field, direction = "asc") => ({ sort: field, direction }),
    limit: count => ({ count }),
    startAfter: cursor => ({ cursor }),
    query: (ref, ...constraints) => ({ ...ref, constraints }),
    increment: value => ({ __increment: value }),
    documentId: () => "__name__",
    serverTimestamp: () => Date.now(),
    getDoc: async ref => { reads.push(ref.path); return snapshot(ref.path); },
    getDocs: async ref => {
      reads.push(ref.path);
      queries.push({ path: ref.path, constraints: [...(ref.constraints || [])] });
      let docs = [...records.keys()].filter(path => path.startsWith(ref.path + "/") && path.split("/").length === ref.path.split("/").length + 1).map(path => {
        const value = clone(records.get(path));
        return { id: path.split("/").at(-1), ref: { path, id: path.split("/").at(-1) }, data: () => value };
      });
      for (const c of ref.constraints || []) {
        if (c.field) docs = docs.filter(d => {
          // Mendukung field bersarang seperti "pelanggan.id".
          const value = c.field === "__name__" ? d.id : c.field.split(".").reduce((node, key) => node?.[key], d.data());
          switch (c.operator) {
            case "==": return value === c.value;
            case "!=": return value !== c.value;
            case "<": return value < c.value;
            case ">": return value > c.value;
            case ">=": return value >= c.value;
            case "<=": return value <= c.value;
            case "in": return c.value.includes(value);
            default: throw new Error(`Unsupported operator ${c.operator}`);
          }
        });
        if (c.sort) docs.sort((a, b) => {
          const valueA = c.sort === "__name__" ? a.id : a.data()[c.sort];
          const valueB = c.sort === "__name__" ? b.id : b.data()[c.sort];
          const primary = valueA === valueB ? 0 : valueA < valueB ? -1 : 1;
          const tieBreak = a.id === b.id ? 0 : a.id < b.id ? -1 : 1;
          return (primary || tieBreak) * (c.direction === "desc" ? -1 : 1);
        });
        if (c.cursor) {
          const order = (ref.constraints || []).find(item => item.sort);
          if (order) {
            const cursorValue = order.sort === "__name__" ? c.cursor.id : c.cursor.data()[order.sort];
            docs = docs.filter(doc => {
              const value = order.sort === "__name__" ? doc.id : doc.data()[order.sort];
              const primary = value === cursorValue ? 0 : value < cursorValue ? -1 : 1;
              const tieBreak = doc.id === c.cursor.id ? 0 : doc.id < c.cursor.id ? -1 : 1;
              return (primary || tieBreak) * (order.direction === "desc" ? -1 : 1) > 0;
            });
          }
        }
        if (c.count) docs = docs.slice(0, c.count);
      }
      if (afterQuery) { const callback = afterQuery; afterQuery = undefined; await callback(ref); }
      return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false }, forEach: callback => docs.forEach(callback) };
    },
    setDoc: async (ref, value, options) => write(ref.path, value, options?.merge),
    updateDoc: async (ref, value) => write(ref.path, value, true),
    deleteDoc: async ref => { records.delete(ref.path); versions.set(ref.path, (versions.get(ref.path) || 0) + 1); },
    writeBatch: () => {
      const writes = [];
      return {
        set: (ref, value, options) => writes.push(() => write(ref.path, value, options?.merge)),
        update: (ref, value) => writes.push(() => write(ref.path, value, true)),
        delete: ref => writes.push(() => { records.delete(ref.path); versions.set(ref.path, (versions.get(ref.path) || 0) + 1); }),
        commit: async () => { writes.forEach(apply => apply()); },
      };
    },
    runTransaction: async (_, callback) => {
      for (let attempt = 0; attempt < 10; attempt++) {
        const reads = new Map();
        const writes = [];
        const result = await callback({
          get: async ref => {
            if (writes.length) throw new Error("Firestore transactions require reads before writes");
            reads.set(ref.path, versions.get(ref.path) || 0);
            const exists = records.has(ref.path);
            const value = clone(records.get(ref.path));
            return { id: ref.id, exists: () => exists, data: () => value };
          },
          set: (ref, value, options) => writes.push(() => write(ref.path, value, options?.merge)),
          update: (ref, value) => writes.push(() => write(ref.path, value, true)),
          delete: ref => writes.push(() => { records.delete(ref.path); versions.set(ref.path, (versions.get(ref.path) || 0) + 1); }),
        });
        if ([...reads].some(([path, version]) => version !== (versions.get(path) || 0))) continue;
        writes.forEach(apply => apply());
        return result;
      }
      throw new Error("Transaction contention");
    },
    onSnapshot: (ref, optionsOrCallback, next) => {
      const callback = typeof optionsOrCallback === "function" ? optionsOrCallback : next;
      const listener = { path: ref.path, callback };
      listeners.add(listener);
      if (ref.constraints) firestore.getDocs(ref).then(callback);
      else callback(snapshot(ref.path));
      return () => listeners.delete(listener);
    },
  };
  firestore.getDocFromServer = firestore.getDoc;
  firestore.getCountFromServer = async ref => { const snap = await firestore.getDocs(ref); return { data: () => ({ count: snap.size }) }; };
  firestore.getDocsFromServer = firestore.getDocs;
  function load(file) {
    file = resolve(file);
    if (modules.has(file)) return modules.get(file);
    const exports = {};
    modules.set(file, exports);
    const source = ts.transpileModule(readFileSync(file, "utf8").replaceAll("import.meta.env", "globalThis.testEnv"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    vm.runInNewContext(source, {
      exports, console, Date, testEnv: { VITE_ENABLE_PUBLIC_LEDGER_REPORTS: publicReportsEnabled ? "true" : "false" }, crypto: globalThis.crypto, TextEncoder, setTimeout, clearTimeout,
      require: name => {
        if (name === "firebase/firestore") return firestore;
        for (const [suffix, mod] of Object.entries(mocks)) if (name.endsWith(suffix)) return mod;
        if (name.endsWith("/lib/firebase")) return { db: {} };
        // Service membaca user lewat lib/currentUser (tanpa SDK Auth); lib/auth tetap dimock untuk importer lama.
        if (name.endsWith("/lib/currentUser")) return { getCurrentUser: () => currentUser, registerAuthInstance: () => {} };
        if (name.endsWith("/lib/auth")) return { auth: { currentUser } };
        if (name.startsWith(".")) return load(resolve(dirname(file), name + ".ts"));
        throw new Error(`Unexpected module ${name}`);
      },
    }, { filename: file });
    return exports;
  }
  return {
    ledger: load("src/services/ledgerFirebase.ts"),
    capital: load("src/services/capitalAdvanceFirebase.ts"),
    records, reads, queries, load,
    emitCached: path => { for (const listener of listeners) if (listener.path === path) listener.callback(snapshot(path, true)); },
    seed: write,
    afterNextQuery: callback => { afterQuery = callback; },
    entries: collection => [...records].filter(([path]) => path.startsWith(collection + "/")).map(([path, data]) => ({ id: path.split("/").at(-1), ...data })),
  };
}

export const entry = (jumlah = 1000000, tipe = "Keluar") => ({
  tanggal: "2026-09-17", tipe, jumlah, kategori: "Belanja", keterangan: "Modal belanja",
  metode: "Transfer", rekening: "BCA Operasional", catatan: null,
});
