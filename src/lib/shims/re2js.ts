// src/lib/shims/re2js.ts
// Pengganti ringan untuk paket `re2js` (±148 kB) yang dibawa @firebase/firestore 12.
// Firestore hanya memakainya untuk mengevaluasi operator like/regex di Pipeline query
// secara offline; aplikasi ini tidak memakai Pipeline. Shim ini memakai RegExp bawaan
// dengan API yang sama yang dipanggil Firestore: compile(p).matches(s) dan .test(s).
// Pola tidak valid tetap melempar error, sama seperti re2js.
export class RE2JS {
  private constructor(private readonly pattern: string) {}

  static compile(pattern: string): RE2JS {
    new RegExp(pattern, "u"); // validasi sejak awal
    return new RE2JS(pattern);
  }

  /** Cocok jika pola ditemukan di bagian mana saja dari input. */
  test(input: string): boolean {
    return new RegExp(this.pattern, "u").test(input);
  }

  /** Cocok jika pola mencakup seluruh input. */
  matches(input: string): boolean {
    return new RegExp(`^(?:${this.pattern})$`, "u").test(input);
  }
}
