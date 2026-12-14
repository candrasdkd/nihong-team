import React, { useMemo, useRef, useState, useEffect } from "react";
import { Customer, ExtendedOrder } from "../../types";
import { invoiceSelectionError, summarizeInvoice } from "../../utils/orders";
import { formatLedgerDate } from "../../utils/ledger";
import { formatCurrency } from "../../utils/format";
import { ceilKg } from "../../utils/orderPricing";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Download, Loader2, Mail, MapPin, Phone, Plane, User } from "lucide-react";
import { FlagID, FlagJP, FlagSG, FlagMY } from "../ui/Flags";

// --- ASSETS ---
import stampImage from "../../assets/cap.png";
import logoImage from "../../assets/nihong.png";
import { ADMIN_PHONE } from "../../utils/constants";

// --- DATA ---
const BANK_ACCOUNTS = [
  { bank: "BCA", number: "0800826764", name: "DIN MIZWAR ULYA SYEKH KHODIR" },
  { bank: "MANDIRI", number: "700012366782", name: "DIN MIZWAR ULYA SYEKH KHODIR" },
];

// --- HELPER FUNCTIONS ---
/**
 * Satu baris tagihan di invoice pelanggan. Hanya berisi angka yang ditagih;
 * modal dan keuntungan sengaja tidak dihitung di sini.
 */
function invoiceLine(o: ExtendedOrder) {
  // Pesanan dari kalkulator menampilkan berat yang benar-benar ditagih.
  const kg = o.pricing ? o.pricing.beratDitagih : ceilKg(o.jumlahKg);
  const lineTotal = Number(o.hargaJastipMarkup ?? 0) + Number(o.hargaOngkirMarkup ?? 0);
  return { kg, lineTotal, currency: o.tipeNominal || "IDR" };
}

const getStatusBadge = (remaining: number, total: number) => total > 0 && remaining === 0
  ? { text: "LUNAS", bgColor: "#059669", textColor: "#fff" }
  : { text: "TAGIHAN", bgColor: "#f59e0b", textColor: "#fff" };

function getFlagComponent(flagEmoji?: string, size = "4.2mm") {
  const style = { width: size, height: size };
  if (flagEmoji === "🇮🇩") return <FlagID style={style} />;
  if (flagEmoji === "🇯🇵") return <FlagJP style={style} />;
  if (flagEmoji === "🇸🇬") return <FlagSG style={style} />;
  if (flagEmoji === "🇲🇾") return <FlagMY style={style} />;
  return <span style={{ fontSize: "3mm", lineHeight: 1 }}>📍</span>;
}

// --- ROUTE PARSER HELPERS ---
function parseRoute(routeStr?: string) {
  if (!routeStr) return null;
  const parts = routeStr.split(/\s*(?:-|->|>|TO|—|→)\s*/i);

  const getCountryInfo = (name: string) => {
    const norm = name.trim().toUpperCase();
    if (norm.includes("INDO") || norm === "ID") return { label: "Indonesia", code: "IDN", flag: "🇮🇩" };
    if (norm.includes("JEPANG") || norm.includes("JAPAN") || norm === "JP") return { label: "Jepang", code: "JPN", flag: "🇯🇵" };
    if (norm.includes("SINGAPUR") || norm === "SG" || norm === "SGP") return { label: "Singapura", code: "SGP", flag: "🇸🇬" };
    if (norm.includes("MALAYSIA") || norm === "MY" || norm === "MYS") return { label: "Malaysia", code: "MYS", flag: "🇲🇾" };
    return { label: name.trim(), code: name.trim().slice(0, 3).toUpperCase(), flag: "📍" };
  };

  if (parts.length >= 2) {
    return {
      from: getCountryInfo(parts[0]),
      to: getCountryInfo(parts[1]),
      isSplit: true
    };
  }
  return {
    single: getCountryInfo(routeStr),
    isSplit: false
  };
}

// --- TEXT SANITIZER ---
// Strips control characters (e.g. vertical tab \u000b from pasted WhatsApp/Word text)
// that are invalid in XML and break html-to-image's SVG serialization,
// causing the exported <img> to silently fail to decode.
const invYen = (n: number) => `¥${Math.round(n).toLocaleString("id-ID")}`;
const invIdr = (n: number) => formatCurrency(Math.round(n), "IDR");

/** Rincian hitungan harga dari kalkulator, ditampilkan di bawah nama barang (tanpa kurs). */
function PricingBreakdown({ pricing }: { pricing: NonNullable<ExtendedOrder["pricing"]> }) {
  const kgText = `${pricing.beratDitagih.toLocaleString("id-ID")} kg`;
  const rows: [string, string][] = [];
  let yenRowCount = 0;
  // Tarif custom rupiah: bagasi ditulis dalam rupiah dan tidak ikut total yen.
  const tarifRupiah = pricing.tarifJualRupiah ?? 0;
  if (pricing.beratDitagih > 0 && tarifRupiah > 0) {
    rows.push([`Bagasi ${kgText} × ${invIdr(tarifRupiah)}`, invIdr(pricing.beratDitagih * tarifRupiah)]);
  } else if (pricing.beratDitagih > 0) {
    rows.push([`Bagasi ${kgText} × ${invYen(pricing.tarifJualYen)}`, invYen(pricing.beratDitagih * pricing.tarifJualYen)]);
    yenRowCount += 1;
  }
  for (const b of pricing.barang) {
    if (b.harga > 0) {
      if (b.mataUang === "JPY") yenRowCount += 1;
      rows.push([b.nama, b.mataUang === "JPY" ? invYen(b.harga) : invIdr(b.harga)]);
    }
  }
  const hasMixedCurrency = pricing.totalYen > 0 && (pricing.totalRupiahBarang > 0 || tarifRupiah > 0);
  if (hasMixedCurrency) {
    rows.push([`Total yen ${invYen(pricing.totalYen)}`, invIdr(pricing.totalYen * pricing.kursTagih)]);
    if (pricing.totalRupiahBarang > 0) rows.push(["Barang dalam rupiah", invIdr(pricing.totalRupiahBarang)]);
  } else if (pricing.totalYen > 0 && yenRowCount > 1) {
    rows.push(["Total yen", invYen(pricing.totalYen)]);
  }
  if (!rows.length) return null;
  return (
    <div style={{ marginTop: "2mm", paddingTop: "1.8mm", borderTop: "1px dashed #cbd5e1" }}>
      <div style={{ fontSize: "2.4mm", color: GOLD, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: "1mm" }}>
        Rincian
      </div>
      {rows.map(([label, value], i) => (
        <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: "3mm", fontSize: "2.6mm", color: "#475569", lineHeight: 1.5 }}>
          <span style={{ minWidth: 0, wordBreak: "break-word" }}>{sanitizeText(label)}</span>
          <span style={{ flexShrink: 0, fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{value}</span>
        </div>
      ))}
    </div>
  );
}

function sanitizeText(value?: string | null): string {
  if (!value) return "";
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ");
}

// --- BRAND COLORS ---
const NAVY = "#0c2a4a";
const GOLD = "#f59e0b";

function parseInvoiceItems(rawText?: string | null): string[] {
  if (!rawText) return [];
  const clean = sanitizeText(rawText).trim();
  let lines = clean.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (lines.length === 1 && (clean.match(/\(x\d+\)/g) || []).length > 1) {
    const splitByQty = clean
      .split(/(?<=\))\s+(?=[A-Z0-9])/g)
      .map((s) => s.trim())
      .filter(Boolean);
    if (splitByQty.length > 1) {
      lines = splitByQty;
    }
  }
  return lines;
}

type InvoiceTotals = ReturnType<typeof summarizeInvoice> & { dpMetode: string; pelunasanMetode: string };

interface InvoicePaperProps {
  order: ExtendedOrder;
  items: ExtendedOrder[];
  customer?: Customer;
  totals: InvoiceTotals;
  grandTotal: number;
  badge: ReturnType<typeof getStatusBadge>;
}

// --- SUB-COMPONENT: Invoice Paper (Pure UI) ---
const InvoicePaper = React.forwardRef<HTMLDivElement, InvoicePaperProps>(
  ({ order, items, customer, totals, grandTotal, badge }, ref) => {
    const invoiceNo = `INV/${order.no || "NEW"}/${new Date().getFullYear()}`;
    const invoiceDate = order.tanggal
      ? formatLedgerDate(order.tanggal)
      : new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

    return (
      <div
        ref={ref}
        className="bg-white text-slate-900 relative"
        style={{
          width: "210mm",
          minHeight: "297mm",
          boxSizing: "border-box",
          fontFamily: "'Segoe UI', system-ui, sans-serif",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* ===== HEADER AREA (NAVY) ===== */}
        <div
          style={{
            background: "linear-gradient(135deg, #071B33 0%, #0B2545 55%, #123660 100%)",
            padding: "8.5mm 15mm 7.5mm 15mm",
            borderBottom: `0.9mm solid ${GOLD}`,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8mm" }}>
            {/* Left: Logo + Brand + Contact */}
            <div style={{ display: "flex", alignItems: "center", gap: "4.5mm", minWidth: 0 }}>
              <div style={{
                width: "13.5mm", height: "13.5mm",
                borderRadius: "2.8mm",
                overflow: "hidden",
                background: "rgba(255,255,255,0.08)",
                border: "1px solid rgba(255,255,255,0.16)",
                display: "flex", alignItems: "center", justifyContent: "center",
                flexShrink: 0,
              }}>
                <img
                  src={logoImage}
                  alt="Logo"
                  crossOrigin="anonymous"
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: "5.4mm", fontWeight: 800, color: "#fff", letterSpacing: "-0.2px", lineHeight: 1.1 }}>
                  Nihong Jastip
                </div>
                <div style={{ fontSize: "2.5mm", color: "rgba(255,255,255,0.68)", marginTop: "1mm", letterSpacing: "0.2px" }}>
                  Pengiriman Internasional Indonesia — Jepang
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "3.5mm", marginTop: "2.5mm", flexWrap: "wrap" }}>
                  {[
                    { Icon: Phone, text: ADMIN_PHONE },
                    { Icon: Mail, text: "jastipnihong@gmail.com" },
                    { Icon: MapPin, text: "Depok, Jawa Barat" },
                  ].map(({ Icon, text }, i) => (
                    <span key={i} style={{ fontSize: "2.35mm", color: "rgba(255,255,255,0.82)", display: "inline-flex", alignItems: "center", gap: "1.2mm" }}>
                      <Icon style={{ width: "2.7mm", height: "2.7mm", color: GOLD, flexShrink: 0 }} strokeWidth={2.2} />
                      <span>{text}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Invoice Title + Clean Meta */}
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{
                fontSize: "6.4mm", fontWeight: 900, color: "#fff",
                letterSpacing: "2px", lineHeight: 1, textTransform: "uppercase",
              }}>
                INVOICE
              </div>
              <div style={{
                marginTop: "2.2mm",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: "0.8mm",
                fontSize: "2.45mm",
                fontVariantNumeric: "tabular-nums",
              }}>
                <div style={{ color: "rgba(255,255,255,0.62)" }}>
                  No. <span style={{ color: GOLD, fontWeight: 700, letterSpacing: "0.2px" }}>{invoiceNo}</span>
                </div>
                <div style={{ color: "rgba(255,255,255,0.62)" }}>
                  Tanggal <span style={{ color: "#fff", fontWeight: 600 }}>{invoiceDate}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ===== BODY ===== */}
        <div style={{ padding: "6mm 15mm 12mm 15mm", flex: 1, display: "flex", flexDirection: "column" }}>

          {/* Bill To & Shipment Row */}
          <div style={{ marginBottom: "6mm" }}>
            <div style={{
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "2.5mm",
              padding: "4.5mm 5.5mm",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "stretch",
              gap: "5mm",
            }}>
              {/* Left Column: Customer Info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: "2.2mm", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "1.5mm" }}>
                  Ditagihkan Kepada
                </div>
                <div style={{ fontSize: "4.2mm", fontWeight: 800, color: NAVY, lineHeight: 1.2 }}>
                  {sanitizeText(order.namaPelanggan)}
                </div>
                {customer?.alamat && (
                  <div style={{ fontSize: "2.65mm", color: "#64748b", marginTop: "1.2mm", lineHeight: 1.35 }}>
                    {sanitizeText(customer.alamat)}
                  </div>
                )}
                {customer?.telpon && (
                  <div style={{ fontSize: "2.65mm", color: "#475569", marginTop: "1.2mm", display: "inline-flex", alignItems: "center", gap: "1.5mm", fontVariantNumeric: "tabular-nums" }}>
                    <Phone style={{ width: "2.8mm", height: "2.8mm", color: GOLD, flexShrink: 0 }} strokeWidth={2.2} />
                    <span>{sanitizeText(customer.telpon)}</span>
                  </div>
                )}
              </div>

              {/* Vertical Divider */}
              <div style={{ width: "1px", background: "#e2e8f0", flexShrink: 0 }} />

              {/* Right Column: Shipment Details */}
              <div style={{ width: "74mm", flexShrink: 0, display: "flex", flexDirection: "column", justifyContent: "center" }}>
                <div style={{ fontSize: "2.2mm", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "1.8mm" }}>
                  Rute & Pengiriman
                </div>
                {(() => {
                  const parsedRoute = parseRoute(order.pengiriman);
                  return parsedRoute ? (
                    parsedRoute.isSplit ? (
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "2.5mm" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "1.8mm", minWidth: 0 }}>
                          {getFlagComponent(parsedRoute.from?.flag, "4.2mm")}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: "3mm", fontWeight: 800, color: NAVY, lineHeight: 1.15 }}>{parsedRoute.from?.label}</div>
                            <div style={{ fontSize: "1.9mm", color: "#94a3b8", fontWeight: 700, letterSpacing: "0.4px" }}>{parsedRoute.from?.code}</div>
                          </div>
                        </div>

                        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "0.8mm" }}>
                          <div style={{ width: "100%", display: "flex", alignItems: "center", gap: "1mm" }}>
                            <div style={{ flex: 1, height: "1px", background: "#cbd5e1" }} />
                            <Plane style={{ width: "3mm", height: "3mm", color: GOLD, flexShrink: 0 }} strokeWidth={2.2} />
                            <div style={{ flex: 1, height: "1px", background: "#cbd5e1" }} />
                          </div>
                          <span style={{ fontSize: "1.7mm", color: "#94a3b8", fontWeight: 700, letterSpacing: "0.5px" }}>KARGO UDARA</span>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "1.8mm", minWidth: 0, textAlign: "right" }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: "3mm", fontWeight: 800, color: NAVY, lineHeight: 1.15 }}>{parsedRoute.to?.label}</div>
                            <div style={{ fontSize: "1.9mm", color: "#94a3b8", fontWeight: 700, letterSpacing: "0.4px" }}>{parsedRoute.to?.code}</div>
                          </div>
                          {getFlagComponent(parsedRoute.to?.flag, "4.2mm")}
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: "flex", alignItems: "center", gap: "2mm" }}>
                        {getFlagComponent(parsedRoute.single?.flag, "4.2mm")}
                        <span style={{ fontSize: "3mm", fontWeight: 800, color: NAVY }}>
                          {parsedRoute.single?.label}
                        </span>
                      </div>
                    )
                  ) : (
                    <div style={{ fontSize: "2.65mm", color: "#94a3b8", fontStyle: "italic" }}>
                      Tidak ada informasi rute
                    </div>
                  );
                })()}
                {order.namaJastiper && (
                  <div style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "1.5mm",
                    marginTop: "2.2mm",
                    fontSize: "2.5mm",
                    color: "#64748b",
                  }}>
                    <User style={{ width: "2.7mm", height: "2.7mm", color: GOLD, flexShrink: 0 }} strokeWidth={2.2} />
                    <span>Jastiper: <strong style={{ color: NAVY, fontWeight: 700 }}>{sanitizeText(order.namaJastiper)}</strong></span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ===== ITEMS TABLE ===== */}
          <div style={{ marginBottom: "8mm" }}>
            {/* Table Header */}
            <div style={{
              display: "flex",
              background: NAVY,
              borderRadius: "2mm 2mm 0 0",
              padding: "3mm 5mm",
              gap: "2mm",
            }}>
              <div style={{ flex: "1", fontSize: "2.6mm", fontWeight: 700, color: "#fff", textTransform: "uppercase", letterSpacing: "0.8px" }}>
                Deskripsi Barang
              </div>
              <div style={{ width: "25mm", fontSize: "2.6mm", fontWeight: 700, color: "#fff", textAlign: "right", textTransform: "uppercase", letterSpacing: "0.8px", whiteSpace: "nowrap" }}>
                Berat (Kg)
              </div>
              <div style={{ width: "35mm", fontSize: "2.6mm", fontWeight: 700, color: GOLD, textAlign: "right", textTransform: "uppercase", letterSpacing: "0.8px" }}>
                Total ({totals.currency})
              </div>
            </div>

            {/* Table Rows */}
            <div style={{ border: "1px solid #e2e8f0", borderTop: "none", borderRadius: "0 0 2mm 2mm", overflow: "hidden" }}>
              {items.map((item, idx) => {
                const d = invoiceLine(item);
                const isEven = idx % 2 === 1;
                return (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      padding: "4mm 5mm",
                      gap: "2mm",
                      background: isEven ? "#f8fafc" : "#fff",
                      borderBottom: idx < items.length - 1 ? "1px solid #e2e8f0" : "none",
                      alignItems: "stretch",
                    }}
                  >
                    <div style={{ flex: "1", minWidth: 0 }}>
                      {(() => {
                        const subItems = parseInvoiceItems(item.namaBarang);
                        if (subItems.length > 1) {
                          return (
                            <div style={{
                              display: "flex",
                              flexDirection: "column",
                              borderLeft: "0.7mm solid #dbeafe",
                              paddingLeft: "3mm",
                            }}>
                              {subItems.map((sub, sIdx) => {
                                const qtyMatch = sub.match(/\(x(\d+)\)/i);
                                const qty = qtyMatch ? qtyMatch[1] : null;
                                return (
                                  <div
                                    key={sIdx}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "2mm",
                                      minHeight: "7mm",
                                      padding: "1.1mm 0",
                                      borderBottom: sIdx < subItems.length - 1
                                        ? "1px solid #e2e8f0"
                                        : "none",
                                    }}
                                  >
                                    <span
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        width: "4.8mm",
                                        height: "4.8mm",
                                        borderRadius: "50%",
                                        background: "#eff6ff",
                                        border: "1px solid #bfdbfe",
                                        color: NAVY,
                                        fontSize: "2.2mm",
                                        fontWeight: 800,
                                        flexShrink: 0,
                                      }}
                                    >
                                      {sIdx + 1}
                                    </span>
                                    <div style={{ flex: 1, minWidth: 0, fontSize: "3.1mm", fontWeight: 700, color: "#1e293b", lineHeight: 1.35 }}>
                                      {sanitizeText(sub)}
                                    </div>
                                    {qty && (
                                      <span
                                        style={{
                                          fontSize: "2.3mm",
                                          fontWeight: 800,
                                          color: "#b45309",
                                          background: "#fffbeb",
                                          border: "1px solid #fde68a",
                                          padding: "0.5mm 1.5mm",
                                          borderRadius: "999px",
                                          flexShrink: 0,
                                        }}
                                      >
                                        {qty} pcs
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        }
                        return (
                          <div style={{ fontSize: "3.2mm", fontWeight: 700, color: "#1e293b", wordBreak: "break-word", whiteSpace: "pre-line", lineHeight: 1.35 }}>
                            {sanitizeText(item.namaBarang)}
                          </div>
                        );
                      })()}
                      {item.pricing && <PricingBreakdown pricing={item.pricing} />}
                      {item.catatan && (
                        <div style={{
                          display: "flex",
                          gap: "1.5mm",
                          alignItems: "flex-start",
                          fontSize: "2.5mm",
                          color: "#64748b",
                          marginTop: "2mm",
                          paddingTop: "1.8mm",
                          borderTop: "1px dashed #cbd5e1",
                          whiteSpace: "pre-wrap",
                          wordBreak: "break-word",
                        }}>
                          <span style={{ color: GOLD, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.4px" }}>
                            Catatan
                          </span>
                          <span>{sanitizeText(item.catatan)}</span>
                        </div>
                      )}
                    </div>
                    <div style={{
                      width: "25mm",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      fontSize: "3mm",
                      color: "#64748b",
                      fontVariantNumeric: "tabular-nums",
                      textAlign: "right",
                    }}>
                      {d.kg} Kg
                    </div>
                    <div style={{
                      width: "35mm",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      fontSize: "3.4mm",
                      fontWeight: 800,
                      color: NAVY,
                      fontVariantNumeric: "tabular-nums",
                      textAlign: "right",
                    }}>
                      {formatCurrency(d.lineTotal, d.currency)}
                    </div>
                  </div>
                );
              })}

              {items.length === 0 && (
                <div style={{ padding: "10mm", textAlign: "center", color: "#94a3b8", fontSize: "3mm" }}>
                  Tidak ada item
                </div>
              )}
            </div>
          </div>

          {/* ===== FOOTER SECTION ===== */}
          <div style={{ display: "flex", gap: "10mm", alignItems: "flex-start", marginTop: "auto", paddingTop: "4mm" }}>

            {/* Left: Bank Info */}
            <div style={{ flex: "1" }}>
              <div style={{
                fontSize: "2.8mm", fontWeight: 700, color: NAVY,
                textTransform: "uppercase", letterSpacing: "1px",
                marginBottom: "3mm",
                display: "flex", alignItems: "center", gap: "2mm",
              }}>
                <span style={{ display: "inline-block", width: "4mm", height: "0.6mm", background: GOLD, borderRadius: "1mm" }} />
                Metode Pembayaran
              </div>
              <div style={{ fontSize: "2.6mm", color: "#64748b", marginBottom: "3mm" }}>
                Mohon transfer ke salah satu rekening berikut:
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "2.5mm" }}>
                {BANK_ACCOUNTS.map((acc, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      borderRadius: "2.2mm",
                      padding: "3mm 4mm",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div style={{ display: "inline-block", fontSize: "2.6mm", fontWeight: 800, color: NAVY, letterSpacing: "0.4px" }}>{acc.bank}</div>
                      <div style={{ fontSize: "2.3mm", color: "#64748b", marginTop: "0.4mm" }}>a/n {acc.name}</div>
                    </div>
                    <div style={{ fontSize: "3.1mm", fontWeight: 700, color: NAVY, fontVariantNumeric: "tabular-nums", letterSpacing: "0.5px" }}>
                      {acc.number}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Totals + Stamp */}
            <div style={{ width: "66mm", flexShrink: 0 }}>
              {/* Summary Box */}
              <div style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "2mm",
                overflow: "hidden",
                boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
              }}>
                {totals.dp + totals.settlement > 0 ? (
                  <>
                    <div style={{ padding: "2.8mm 4mm", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: "2.7mm", color: "#64748b", fontWeight: 600 }}>Total Pesanan</span>
                      <span style={{ fontSize: "3.2mm", fontFamily: "monospace", color: NAVY, fontWeight: 700 }}>
                        {formatCurrency(grandTotal, totals.currency)}
                      </span>
                    </div>
                    <div style={{ padding: "2.5mm 4mm", borderBottom: "1px solid #e2e8f0", background: "#f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        <span style={{ fontSize: "2.6mm", color: "#334155", fontWeight: 700 }}>DP Terbayar</span>
                        {totals.dpMetode && (
                          <span style={{ fontSize: "2.1mm", color: "#64748b" }}>{totals.dpMetode}</span>
                        )}
                      </div>
                      <span style={{ fontSize: "2.9mm", fontFamily: "monospace", color: "#059669", fontWeight: 700 }}>
                        ✓ {formatCurrency(totals.dp, totals.currency)}
                      </span>
                    </div>
                    {totals.settlement > 0 && (
                      <div style={{ padding: "2.5mm 4mm", borderBottom: "1px solid #e2e8f0", background: "#f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <span style={{ fontSize: "2.6mm", color: "#334155", fontWeight: 700 }}>Pelunasan Terbayar</span>
                          {totals.pelunasanMetode && (
                            <span style={{ fontSize: "2.1mm", color: "#64748b" }}>{totals.pelunasanMetode}</span>
                          )}
                        </div>
                        <span style={{ fontSize: "2.9mm", fontFamily: "monospace", color: "#059669", fontWeight: 700 }}>
                          ✓ {formatCurrency(totals.settlement, totals.currency)}
                        </span>
                      </div>
                    )}
                    {(() => {
                      const remaining = totals.remaining;
                      const isLunas = remaining === 0 && grandTotal > 0;

                      return (
                        <div style={{
                          padding: "3.5mm 4mm",
                          background: isLunas ? "#065f46" : NAVY,
                          display: "flex", justifyContent: "space-between", alignItems: "center",
                        }}>
                          <div style={{ display: "flex", flexDirection: "column" }}>
                            <span style={{ fontSize: "3mm", fontWeight: 800, color: "#fff", letterSpacing: "0.5px" }}>
                              {isLunas ? "TOTAL LUNAS" : "SISA PELUNASAN"}
                            </span>
                            {!isLunas && (
                              <span style={{ fontSize: "1.9mm", color: "rgba(255,255,255,0.7)", marginTop: "0.2mm" }}>
                                Menunggu Pembayaran
                              </span>
                            )}
                          </div>
                          <span style={{ fontSize: "4.2mm", fontWeight: 900, color: isLunas ? "#a7f3d0" : GOLD, fontFamily: "monospace" }}>
                            {formatCurrency(isLunas ? 0 : remaining, totals.currency)}
                          </span>
                        </div>
                      );
                    })()}
                  </>
                ) : (
                  <div style={{
                    padding: "4mm",
                    background: badge.text === "LUNAS" ? "#065f46" : NAVY,
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                  }}>
                    <span style={{ fontSize: "3.5mm", fontWeight: 800, color: "#fff", letterSpacing: "1px" }}>
                      {badge.text === "LUNAS" ? "TOTAL (LUNAS)" : "TOTAL"}
                    </span>
                    <span style={{ fontSize: "4.5mm", fontWeight: 900, color: badge.text === "LUNAS" ? "#a7f3d0" : GOLD, fontFamily: "monospace" }}>
                      {formatCurrency(grandTotal, totals.currency)}
                    </span>
                  </div>
                )}
              </div>

              {/* Signature + Stamp Area */}
              <div style={{ marginTop: "20mm", textAlign: "center", position: "relative" }}>
                {/* Cap Nihong */}
                <div style={{
                  position: "absolute",
                  top: "-10mm",
                  left: "50%",
                  transform: "translateX(-50%)",
                  opacity: 0.72,
                  mixBlendMode: "multiply",
                  zIndex: 2,
                }}>
                  {stampImage && (
                    <img
                      src={stampImage}
                      alt="Stamp"
                      crossOrigin="anonymous"
                      style={{ width: "32mm", height: "32mm", objectFit: "contain", transform: "rotate(10deg)" }}
                    />
                  )}
                </div>

                {/* Status ghost text — below the cap, like ink impression */}
                <div style={{
                  position: "absolute",
                  top: "10mm",
                  left: "50%",
                  transform: "translateX(-50%) rotate(-5deg)",
                  opacity: 0.18,
                  mixBlendMode: "multiply",
                  whiteSpace: "nowrap",
                  zIndex: 1,
                  pointerEvents: "none",
                }}>
                  <div style={{
                    fontSize: "13mm",
                    fontWeight: 900,
                    color: badge.bgColor,
                    letterSpacing: "4px",
                    textTransform: "uppercase",
                    fontFamily: "'Arial Black', 'Impact', sans-serif",
                  }}>
                    {badge.text}
                  </div>
                </div>

                <div style={{ height: "24mm" }} />
                <div style={{
                  borderTop: "1px solid #94a3b8",
                  paddingTop: "2mm",
                  width: "70%",
                  margin: "0 auto",
                }}>
                  <div style={{ fontSize: "2.4mm", fontWeight: 700, color: NAVY, textTransform: "uppercase", letterSpacing: "1px" }}>
                    Nihong Jastip Admin
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ===== FOOTER BAR ===== */}
        <div style={{
          background: `linear-gradient(135deg, ${NAVY}, #1a3f6f)`,
          padding: "4mm 15mm",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}>
          <div style={{ fontSize: "2.6mm", color: "rgba(255,255,255,0.6)", letterSpacing: "0.5px" }}>
            🌸 Terima kasih telah menggunakan layanan Nihong Jastip
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "2mm" }}>
            <div style={{ width: "3mm", height: "3mm", borderRadius: "50%", background: GOLD, opacity: 0.8 }} />
            <div style={{ fontSize: "2.4mm", color: "rgba(255,255,255,0.5)" }}>nihongjastip.com</div>
          </div>
        </div>
      </div>
    );
  },
);

const INVOICE_JPEG_QUALITY = 0.85;
const INVOICE_IMAGE_ALIAS = "invoice-page";
const PAGE_OVERFLOW_TOLERANCE_MM = 1;

// --- IMAGE-READY HELPER (fixes intermittent capture "error" events) ---
async function waitForImages(container: HTMLElement, timeoutMs = 3000) {
  const imgs = Array.from(container.querySelectorAll("img"));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth !== 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const done = () => resolve();
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true }); // don't hang the whole export on one broken img
        setTimeout(done, timeoutMs); // safety net
      });
    }),
  );
}

// --- MAIN COMPONENT ---
export function InvoiceModal({
  order,
  orders,
  customer,
  onClose,
  unitPrice,
  itemIds,
  customers = [],
}: {
  order: ExtendedOrder;
  orders: ExtendedOrder[];
  customer?: Customer;
  onClose: () => void;
  unitPrice: number;
  itemIds?: string[];
  customers?: Customer[];
}) {
  const hiddenPrintRef = useRef<HTMLDivElement>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewScale, setPreviewScale] = useState(1);

  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      if (w < 820) {
        const scale = (w - 32) / 794;
        setPreviewScale(Math.max(scale, 0.35));
      } else {
        setPreviewScale(1);
      }
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const items = useMemo(() => {
    const pool = orders || [];
    if (itemIds && itemIds.length) {
      const set = new Set(itemIds);
      return pool.filter((o) => set.has(o.id || ""));
    }
    return pool.filter((o) => o.id === order.id);
  }, [orders, itemIds, order.id]);

  const selectionError = (itemIds?.length && items.length !== new Set(itemIds).size)
    ? "Beberapa pesanan tidak tersedia. Tutup lalu pilih ulang invoice."
    : invoiceSelectionError(items, customers);
  const totals = useMemo(() => ({
    ...summarizeInvoice(selectionError ? [] : items, unitPrice),
    dpMetode: [...new Set(items.filter(item => Number(item.dpNominal) > 0).map(item => item.dpMetode).filter(Boolean))].join(", "),
    pelunasanMetode: [...new Set(items.filter(item => Number(item.pelunasanNominal) > 0).map(item => item.pelunasanMetode).filter(Boolean))].join(", "),
  }), [items, unitPrice, selectionError]);
  const grandTotal = totals.subtotal;
  const displayCurrency = totals.currency;
  const badge = getStatusBadge(totals.remaining, grandTotal);

  async function downloadPDF() {
    if (!hiddenPrintRef.current) return;
    setIsGenerating(true);
    try {
      const elementToCapture = hiddenPrintRef.current;

      // Wait for the layout to settle, then make sure every <img>
      // inside the capture target has actually finished loading
      // (this is what was throwing the sporadic "error" Event on <img>).
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      await waitForImages(elementToCapture);

      // JPEG (bukan PNG) supaya PDF tetap kecil: PNG lossless 2x bisa belasan MB,
      // JPEG kualitas 0.85 pada 2x tetap tajam untuk teks dengan ukuran ~200 KB.
      // Library PDF (~700 KB) baru dimuat saat invoice diunduh, bukan saat halaman dibuka.
      const [{ default: jsPDF }, { toJpeg }] = await Promise.all([import("jspdf"), import("html-to-image")]);
      const imgData = await toJpeg(elementToCapture, {
        backgroundColor: "#ffffff",
        pixelRatio: 2,
        quality: INVOICE_JPEG_QUALITY,
        cacheBust: true,
      });
      const pdf = new jsPDF({ orientation: "p", unit: "mm", format: "a4", compress: true });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const imgProps = pdf.getImageProperties(imgData);
      const imgHeight = (imgProps.height * pdfWidth) / imgProps.width;

      let heightLeft = imgHeight;
      let position = 0;

      // Alias yang sama membuat jsPDF menyimpan gambar sekali saja walau dipakai di beberapa halaman.
      pdf.addImage(imgData, "JPEG", 0, position, pdfWidth, imgHeight, INVOICE_IMAGE_ALIAS, "FAST");
      heightLeft -= pdfHeight;

      // Toleransi 1 mm: sisa sepersekian milimeter karena pembulatan tidak boleh memicu halaman kosong.
      while (heightLeft > PAGE_OVERFLOW_TOLERANCE_MM) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, "JPEG", 0, position, pdfWidth, imgHeight, INVOICE_IMAGE_ALIAS, "FAST");
        heightLeft -= pdfHeight;
      }

      const fileName = `Invoice_${order.no || "NJ"}_${(order.namaPelanggan || "Pelanggan").replace(/\s+/g, "_")}.pdf`;
      pdf.save(fileName);
    } catch (err) {
      console.error("PDF Error", err);
      alert("Gagal membuat PDF. Silakan coba lagi.");
    } finally {
      setIsGenerating(false);
    }
  }

  const paperProps = {
    order,
    items,
    customer,
    totals: { ...totals, currency: displayCurrency },
    grandTotal,
    badge,
  };

  if (selectionError) return <Modal title="Invoice tidak dapat dibuat" onClose={onClose}><p role="alert" className="text-sm text-rose-700">{selectionError}</p></Modal>;

  return (
    <Modal
      onClose={onClose}
      title="Preview Invoice"
      size="full"
      contentClassName="p-0 bg-slate-100 flex flex-col h-full overflow-hidden"
    >
      {/* 1. PREVIEW AREA */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden flex justify-center bg-slate-300/60 relative py-8">
        <div
          className="origin-top shadow-2xl transition-transform duration-200"
          style={{ transform: `scale(${previewScale})` }}
        >
          <InvoicePaper {...paperProps} />
        </div>
      </div>

      {/* 2. GHOST ELEMENT (FOR PDF) */}
      <div style={{ position: "fixed", top: 0, left: "-9999px", zIndex: -1 }}>
        <div ref={hiddenPrintRef}>
          <InvoicePaper {...paperProps} />
        </div>
      </div>

      {/* BOTTOM ACTION BAR */}
      <div className="bg-white border-t border-slate-200 p-4 z-20 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] safe-area-bottom">
        <div className="max-w-2xl mx-auto flex gap-3">
          <Button
            variant="ghost"
            onClick={onClose}
            disabled={isGenerating}
            className="flex-1 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Tutup
          </Button>
          <Button
            onClick={downloadPDF}
            disabled={isGenerating}
            className="flex-[2] text-white flex items-center justify-center gap-2 shadow-lg disabled:opacity-70 disabled:cursor-not-allowed"
            style={{ background: NAVY }}
          >
            {isGenerating ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Memproses...</span>
              </>
            ) : (
              <>
                <Download size={18} /> <span>Download PDF</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
