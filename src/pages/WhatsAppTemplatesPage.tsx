import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  MessageCircle,
  Plus,
  Search,
  Send,
  User,
  Users,
  X,
  Edit3,
} from "lucide-react";
import { HeroPageHeader } from "../components/ui/HeroPageHeader";
import { Button } from "../components/ui/Button";
import { normalizeWhatsAppPhone } from "../utils/whatsapp";
import {
  CATEGORIES,
  TEMPLATES,
  type TemplateCategory,
  type TemplateId,
} from "../components/WhatsAppTemplate/templates";
import { WhatsAppBubblePreview } from "../components/WhatsAppTemplate/WhatsAppBubblePreview";
import {
  LetterPackCalculator,
  useLetterPackCalculatorState,
  useYamatoCalculatorState,
  YamatoCalculator,
} from "../components/WhatsAppTemplate/ShippingCalculators";
import { Customer } from "../types";
import { listenCustomers } from "../services/customersFirebase";




export function WhatsAppTemplatesPage() {
  const [searchParams] = useSearchParams();
  const [selectedCategory, setSelectedCategory] = useState<TemplateCategory>("all");
  const [selectedId, setSelectedId] = useState<TemplateId>("bank-account");
  const [messageText, setMessageText] = useState(TEMPLATES[0].text);
  const [phone, setPhone] = useState("");
  const [selectedCustomerName, setSelectedCustomerName] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");

  // Customers data & picker
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");


  // State kalkulator disimpan di halaman agar isian tetap ada saat berpindah template.
  const yamato = useYamatoCalculatorState();
  const letterPack = useLetterPackCalculatorState();

  const editorSectionRef = useRef<HTMLDivElement>(null);

  // 🔊 Real-time customers loader
  useEffect(() => {
    const unsub = listenCustomers((data) => {
      setCustomers(data);
    });
    return () => unsub();
  }, []);

  // 🔗 Pre-fill from URL params (e.g. from OrderCard or BookingCard)
  useEffect(() => {
    const paramPhone = searchParams.get("phone");
    const paramName = searchParams.get("name");
    const paramTemplate = searchParams.get("template");

    if (paramPhone) {
      setPhone(paramPhone);
    }
    if (paramName) {
      setSelectedCustomerName(paramName);
    }
    if (paramTemplate) {
      const match = TEMPLATES.find((t) => t.id === paramTemplate);
      if (match) {
        setSelectedId(match.id);
        setSelectedCategory(match.category);
      }
    }
  }, [searchParams]);

  const selectedTemplate = useMemo(
    () => TEMPLATES.find((template) => template.id === selectedId) ?? TEMPLATES[0],
    [selectedId],
  );

  // Sync text when template changes, replacing [Nama] with customer name if available
  useEffect(() => {
    let t = selectedTemplate.text;
    if (selectedCustomerName) {
      const firstName = selectedCustomerName.split(" ")[0];
      t = t.replace(/\[Nama\]/g, firstName);
    }
    setMessageText(t);
    setCopyState("idle");
  }, [selectedTemplate, selectedCustomerName]);

  const filteredTemplates = useMemo(() => {
    if (selectedCategory === "all") return TEMPLATES;
    return TEMPLATES.filter((t) => t.category === selectedCategory);
  }, [selectedCategory]);

  const normalizedPhone = normalizeWhatsAppPhone(phone);
  const hasInvalidPhone = phone.trim().length > 0 && normalizedPhone.length < 8;


  const handleInsertEstimate = (text: string) => {
    setMessageText(text);
    setCopyState("idle");
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 2500);
    } catch {
      setCopyState("error");
    }
  };

  const handleOpenWhatsApp = () => {
    const recipientUrl = normalizedPhone ? `/${normalizedPhone}` : "/";
    const url = `https://wa.me${recipientUrl}?text=${encodeURIComponent(messageText)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleSelectTemplate = (id: TemplateId) => {
    setSelectedId(id);
    // Smooth scroll down to editor on mobile so user immediately sees the change
    if (window.innerWidth < 768) {
      setTimeout(() => {
        editorSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    }
  };

  const handlePickCustomer = (c: Customer) => {
    if (c.telpon) setPhone(c.telpon);
    setSelectedCustomerName(c.nama);
    setShowCustomerModal(false);
  };

  const handleClearCustomer = () => {
    setSelectedCustomerName("");
    setPhone("");
  };

  const filteredCustomerList = useMemo(() => {
    if (!customerSearchQuery.trim()) return customers.slice(0, 20);
    const q = customerSearchQuery.toLowerCase();
    return customers.filter(
      (c) =>
        c.nama.toLowerCase().includes(q) ||
        (c.telpon && c.telpon.includes(q)),
    ).slice(0, 30);
  }, [customers, customerSearchQuery]);

  return (
    <div className="min-h-screen bg-transparent pb-48 font-sans md:pb-28">
      <div className="mx-auto max-w-[1100px] space-y-4 px-4 py-4 sm:px-4 sm:py-5">
        <HeroPageHeader
          variant="gradient"
          badgeIcon={MessageCircle}
          badgeLabel="Nihong Jastip · WhatsApp"
          title="Template Chat WhatsApp"
          description="Pilih template pesan, pilih pelanggan, sesuaikan teks atau preview balon chat, lalu salin atau kirim."
          mobileSubtitle="Pilih template, tentukan penerima, lalu salin atau kirim via WhatsApp."
        />

        {/* ── 0. SECTION: PENERIMA PESAN & DATABASE PELANGGAN ── */}
        <section
          aria-labelledby="recipient-section-title"
          className="rounded-2xl border border-white bg-surface-card p-4 shadow-card ring-1 ring-brand-navy/5 sm:p-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 id="recipient-section-title" className="text-xs font-black uppercase tracking-wider text-slate-500">
                Penerima WhatsApp (Opsional)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih kontak dari data pelanggan atau ketik nomor WhatsApp secara langsung.
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCustomerModal(true)}
              className="min-h-[42px] px-3.5 text-xs font-bold rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-brand-navy flex items-center justify-center gap-2 self-start sm:self-auto"
            >
              <Users size={14} className="text-brand-orange" />
              <span>Pilih dari Data Pelanggan</span>
            </Button>
          </div>

          <div className="mt-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {selectedCustomerName ? (
              <div className="flex items-center justify-between gap-2 bg-brand-cream/80 border border-brand-orange/30 px-3 py-2 rounded-xl text-xs font-bold text-brand-navyDark">
                <span className="flex items-center gap-1.5 truncate">
                  <User size={14} className="text-brand-orange shrink-0" />
                  <span className="truncate">{selectedCustomerName}</span>
                  <span className="text-slate-400 font-normal">·</span>
                  <span className="font-mono text-brand-orange">{phone || "Tanpa No HP"}</span>
                </span>
                <button
                  type="button"
                  onClick={handleClearCustomer}
                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white transition-colors"
                  title="Ganti / Hapus Pelanggan"
                >
                  <X size={14} />
                </button>
              </div>
            ) : null}

            <div className="flex-1 relative">
              <input
                id="whatsapp-template-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="08xxxxxxxxxx atau 62xxxxxxxxxx"
                className="min-h-[44px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-brand-orange/60 focus:ring-2 focus:ring-brand-orange/15"
              />
            </div>

            {cleanPhoneIndicator(phone, normalizedPhone, hasInvalidPhone)}
          </div>
        </section>

        {/* ── 1. SECTION: PILIH TEMPLATE ── */}
        <section aria-labelledby="template-list-title" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
            <div>
              <h2 id="template-list-title" className="text-sm font-extrabold text-brand-navyDark">
                1. Pilih Kategori & Template Pesan
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Tersedia {TEMPLATES.length} template siap pakai untuk berbagai tahapan jastip.
              </p>
            </div>
            <span className="text-[11px] font-bold text-slate-400 self-start sm:self-auto">
              Aktif: <strong className="text-brand-navy">{selectedTemplate.title}</strong>
            </span>
          </div>

          {/* Horizontal Category Scroll Tabs (Mobile-Friendly) */}
          <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0">
            {CATEGORIES.map((cat) => {
              const count =
                cat.id === "all"
                  ? TEMPLATES.length
                  : TEMPLATES.filter((t) => t.category === cat.id).length;
              const isSelected = selectedCategory === cat.id;
              const Icon = cat.icon;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all active:scale-95 ${
                    isSelected
                      ? "bg-brand-navy text-white shadow-sm ring-2 ring-brand-navy/20"
                      : "bg-surface-card border border-surface-border text-slate-600 hover:bg-white hover:text-slate-900"
                  }`}
                >
                  <Icon size={13} className={isSelected ? "text-brand-orange" : "text-slate-400"} />
                  <span>{cat.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-extrabold ${
                      isSelected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Mobile-Optimized Template Selector: Compact horizontal/vertical list */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
            {filteredTemplates.map((template, index) => {
              const Icon = template.icon;
              const isSelected = selectedId === template.id;

              return (
                <motion.button
                  key={template.id}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.03 }}
                  onClick={() => handleSelectTemplate(template.id)}
                  aria-pressed={isSelected}
                  className={`group relative flex min-h-[56px] sm:min-h-[72px] items-center sm:items-start gap-2.5 rounded-2xl border p-2.5 text-left transition-all active:scale-[0.99] sm:p-3.5 ${
                    isSelected
                      ? "border-brand-orange/70 bg-brand-cream/90 shadow-sm ring-2 ring-brand-orange/15"
                      : "border-surface-border bg-surface-card hover:border-slate-300 hover:bg-white"
                  }`}
                >
                  {/* Icon */}
                  <span
                    className={`grid h-8 w-8 sm:h-9 sm:w-9 shrink-0 place-items-center rounded-xl transition-transform ${
                      isSelected
                        ? "bg-brand-orange text-white shadow-xs"
                        : "bg-brand-mist text-brand-navy group-hover:scale-105"
                    }`}
                  >
                    <Icon size={16} />
                  </span>

                  {/* Info */}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="block text-xs sm:text-sm font-extrabold leading-tight text-brand-navyDark truncate">
                        {template.title}
                      </span>
                      {template.badge && (
                        <span className="rounded-md bg-brand-orange/10 px-1.5 py-0.2 text-[9px] font-black text-brand-orange shrink-0">
                          {template.badge}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 line-clamp-1 text-[11px] leading-snug text-slate-500 sm:line-clamp-2">
                      {template.description}
                    </span>
                  </span>

                  {/* Indicator */}
                  <div className="shrink-0">
                    {isSelected ? (
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-orange text-white">
                        <Check size={13} strokeWidth={3} />
                      </span>
                    ) : (
                      <span className="text-slate-300 group-hover:text-slate-500 sm:hidden">
                        <ChevronRight size={16} />
                      </span>
                    )}
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* ── KALKULATOR KHUSUS JIKA DIPILIH ── */}
        {selectedId === "yamato-estimate" && <YamatoCalculator state={yamato} onInsert={handleInsertEstimate} />}
        {selectedId === "letterpack-estimate" && (
          <LetterPackCalculator state={letterPack} onInsert={handleInsertEstimate} />
        )}

        {/* ── 2. SECTION: EDIT PESAN & PREVIEW WA BUBBLE ── */}
        <div ref={editorSectionRef} className="scroll-mt-4">
          <section
            aria-labelledby="message-editor-title"
            className="overflow-hidden rounded-card border border-white bg-surface-card shadow-card ring-1 ring-brand-navy/5"
          >
            {/* Header: Judul & Toggle Mode Edit vs Balon WA */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-surface-border px-4 py-3.5 sm:px-4">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                  <MessageCircle size={19} />
                </div>
                <div className="min-w-0">
                  <h2 id="message-editor-title" className="text-sm font-extrabold text-brand-navyDark leading-tight truncate">
                    2. Sesuaikan Pesan ({selectedTemplate.title})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 truncate">
                    Bisa diedit atau langsung dikirimkan ke WhatsApp pelanggan.
                  </p>
                </div>
              </div>

              {/* View Mode Toggle: [✏️ Edit Teks] & [💬 Preview Balon WA] */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setViewMode("edit")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    viewMode === "edit"
                      ? "bg-white text-brand-navyDark shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Edit3 size={13} />
                  <span>Editor Teks</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("preview")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    viewMode === "preview"
                      ? "bg-white text-emerald-700 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Eye size={13} />
                  <span>Preview Balon WA</span>
                </button>
              </div>
            </div>

            <div className="space-y-4 p-4 sm:p-4">
              {/* Variable Quick-Insert Chips (Sangat Ramah Mobile) */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
                  Sisipkan Pintas ke Pesan (1-Klik)
                </label>
                <div className="no-scrollbar -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 py-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      const name = selectedCustomerName ? selectedCustomerName.split(" ")[0] : "Kak";
                      setMessageText((prev) => `${prev} Kak ${name}`);
                    }}
                    className="shrink-0 flex items-center gap-1 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-lg transition-colors"
                  >
                    <Plus size={11} />
                    <span>Nama Pelanggan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMessageText(
                        (prev) => `${prev}\n\n*Rekening Pembayaran:*\nBCA: 0800826764\nMANDIRI: 700012366782\na.n DIN MIZWAR ULYA SYEKH KHODIR`,
                      );
                    }}
                    className="shrink-0 flex items-center gap-1 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-lg transition-colors"
                  >
                    <Plus size={11} />
                    <span>Rekening BCA & Mandiri</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMessageText(
                        (prev) => `${prev}\n\n*Alamat Jepang:*\nDIN MIZWAR (07084476483)\nOsaka-fu, Senboku-gun, Tadaoka-cho, Tadaoka-kita 2-13-4 (595-0811)`,
                      );
                    }}
                    className="shrink-0 flex items-center gap-1 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-lg transition-colors"
                  >
                    <Plus size={11} />
                    <span>Alamat Jepang</span>
                  </button>
                </div>
              </div>

              {/* Tampilan View Mode: Editor vs Preview Balon */}
              {viewMode === "edit" ? (
                <div>
                  <textarea
                    id="whatsapp-template-message"
                    value={messageText}
                    onChange={(event) => {
                      setMessageText(event.target.value);
                      setCopyState("idle");
                    }}
                    rows={10}
                    className="min-h-[240px] w-full resize-y rounded-2xl border border-surface-border bg-white p-3.5 text-sm sm:text-base leading-relaxed text-slate-700 outline-none transition focus:border-brand-orange/60 focus:ring-2 focus:ring-brand-orange/15 font-sans"
                  />
                  <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
                    <span>* Format *tebal* dan _miring_ didukung otomatis.</span>
                    <span>{messageText.length} karakter</span>
                  </div>
                </div>
              ) : (
                <div>
                  <WhatsAppBubblePreview
                    text={messageText}
                    customerName={selectedCustomerName}
                    phone={normalizedPhone ? `+${normalizedPhone}` : undefined}
                  />
                </div>
              )}

              {/* Action Buttons (Inline di Bawah Editor untuk Tablet/Desktop & Mobile) */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-surface-border pt-4">
                <p
                  aria-live="polite"
                  className={`text-xs font-semibold ${
                    copyState === "copied"
                      ? "text-emerald-700"
                      : copyState === "error"
                      ? "text-rose-600"
                      : "text-slate-400"
                  }`}
                >
                  {copyState === "copied"
                    ? "✓ Pesan berhasil disalin ke clipboard!"
                    : copyState === "error"
                    ? "Gagal menyalin. Silakan coba kembali."
                    : `${messageText.length} karakter siap dikirim.`}
                </p>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCopy}
                    className="min-h-[46px] flex-1 sm:flex-none px-4 text-xs font-bold rounded-xl"
                  >
                    {copyState === "copied" ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
                    <span>{copyState === "copied" ? "Tersalin ke Clipboard" : "Salin Pesan"}</span>
                  </Button>

                  <Button
                    type="button"
                    onClick={handleOpenWhatsApp}
                    disabled={hasInvalidPhone}
                    className="min-h-[46px] flex-1 sm:flex-none bg-emerald-600 px-4 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 focus:ring-emerald-600 rounded-xl"
                  >
                    <Send size={16} />
                    <span>Buka di WhatsApp</span>
                  </Button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* ── 3. SECTION: CATATAN ATURAN & LARANGAN ── */}
        <details className="rounded-2xl border border-amber-200/80 bg-amber-50/80 p-4 sm:p-4">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-3 text-sm font-extrabold text-amber-950">
            <AlertTriangle size={18} className="shrink-0 text-amber-700" />
            <span>Lihat catatan barang terlarang dan terbatas</span>
          </summary>
          <div className="pt-2 pl-[30px]">
            <p className="text-xs leading-relaxed text-amber-900/80">
              Aturan berbeda menurut negara tujuan dan jenis barang. Pastikan ketentuan resminya sebelum menerima
              produk yang memerlukan izin atau pemeriksaan.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href="https://www.beacukai.go.id/barang-penumpang"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300/80 bg-white/80 px-3 text-xs font-bold text-amber-950 hover:bg-white"
              >
                Bea Cukai Indonesia <ExternalLink size={13} />
              </a>
              <a
                href="https://www.customs.go.jp/english/summary/passenger.htm"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300/80 bg-white/80 px-3 text-xs font-bold text-amber-950 hover:bg-white"
              >
                Japan Customs <ExternalLink size={13} />
              </a>
            </div>
          </div>
        </details>
      </div>

      {/* ── MODAL PILIH PELANGGAN DARI DATABASE ── */}
      <AnimatePresence>
        {showCustomerModal && (
          <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCustomerModal(false)}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 30 }}
              className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-2xl shadow-2xl border border-slate-100 overflow-hidden z-10 max-h-[85vh] flex flex-col"
            >
              <div className="flex items-center justify-between px-4 py-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-brand-orange/10 text-brand-orange flex items-center justify-center font-bold">
                    <Users size={16} />
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-800">Pilih Kontak Pelanggan</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCustomerModal(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Search */}
              <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                <div className="relative">
                  <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={customerSearchQuery}
                    onChange={(e) => setCustomerSearchQuery(e.target.value)}
                    placeholder="Cari nama atau nomor HP pelanggan..."
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-9 pr-3.5 text-sm text-slate-700 outline-none focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/15"
                  />
                </div>
              </div>

              {/* Customer List */}
              <div className="flex-1 overflow-y-auto p-3 space-y-1 overscroll-contain">
                {filteredCustomerList.length === 0 ? (
                  <div className="py-5 text-center text-xs text-slate-400">
                    Tidak ada pelanggan ditemukan
                  </div>
                ) : (
                  filteredCustomerList.map((c) => (
                    <button
                      key={c.id || c.nama}
                      type="button"
                      onClick={() => handlePickCustomer(c)}
                      className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-brand-cream/60 transition-colors text-left group"
                    >
                      <div className="min-w-0 flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-xs shrink-0 group-hover:bg-brand-orange group-hover:text-white transition-colors">
                          {c.nama ? c.nama.charAt(0).toUpperCase() : "?"}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 truncate">{c.nama}</p>
                          <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                            {c.telpon || "Tanpa No HP"}
                          </p>
                        </div>
                      </div>
                      <ChevronRight size={14} className="text-slate-300 group-hover:text-brand-orange shrink-0" />
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── FLOATING QUICK BAR MOBILE (Tetap Bersih, Nyaman & Tidak Menutupi Layar) ── */}
      <div
        className="fixed inset-x-0 z-40 px-3 md:hidden"
        style={{ bottom: "calc(76px + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-md items-center gap-2 rounded-2xl border border-white/80 bg-white/95 p-2 shadow-[0_12px_40px_rgba(7,27,51,0.18)] backdrop-blur-xl">
          <Button
            type="button"
            variant="outline"
            onClick={handleCopy}
            className="min-h-[46px] min-w-0 flex-1 whitespace-nowrap px-2 text-xs font-bold rounded-xl"
          >
            {copyState === "copied" ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
            <span>{copyState === "copied" ? "Tersalin!" : "Salin"}</span>
          </Button>

          <Button
            type="button"
            onClick={handleOpenWhatsApp}
            disabled={hasInvalidPhone}
            className="min-h-[46px] min-w-0 flex-1 whitespace-nowrap bg-emerald-600 px-2 text-xs font-bold text-white hover:bg-emerald-700 focus:ring-emerald-600 rounded-xl"
          >
            <Send size={15} />
            <span>Kirim WhatsApp</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

function cleanPhoneIndicator(phone: string, normalizedPhone: string, hasInvalidPhone: boolean) {
  if (!phone.trim()) {
    return (
      <span className="shrink-0 text-[11px] text-slate-400 hidden sm:inline">
        (Bisa dikosongkan untuk pilih kontak di WA)
      </span>
    );
  }

  if (hasInvalidPhone) {
    return (
      <span className="shrink-0 text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 px-2.5 py-2 rounded-xl">
        Nomor tidak valid
      </span>
    );
  }

  return (
    <span className="shrink-0 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-2 rounded-xl">
      ✓ Valid (+{normalizedPhone})
    </span>
  );
}
