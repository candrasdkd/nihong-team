import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  MessageCircle,
  Plus,
  Search,
  Send,
  User,
  Truck,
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
  const [templateQuery, setTemplateQuery] = useState("");
  // Hanya berpengaruh di ponsel; di layar lebar daftar template selalu tampil.
  const [pickerOpen, setPickerOpen] = useState(true);

  // Customers data & picker
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");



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
        // Template sudah ditentukan pengirim link, jadi daftar tidak perlu terbuka di ponsel.
        setPickerOpen(false);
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

  const visibleTemplates = useMemo(() => {
    const needle = templateQuery.trim().toLocaleLowerCase("id-ID");
    return TEMPLATES.filter((t) => {
      if (selectedCategory !== "all" && t.category !== selectedCategory) return false;
      return !needle || `${t.title} ${t.description}`.toLocaleLowerCase("id-ID").includes(needle);
    });
  }, [selectedCategory, templateQuery]);

  // Dikelompokkan per kategori agar daftar "Semua" mudah dipindai.
  const templateGroups = useMemo(
    () => CATEGORIES.filter((cat) => cat.id !== "all")
      .map((cat) => ({ id: cat.id, label: cat.label, templates: visibleTemplates.filter((t) => t.category === cat.id) }))
      .filter((group) => group.templates.length > 0),
    [visibleTemplates],
  );

  const normalizedPhone = normalizeWhatsAppPhone(phone);
  const hasInvalidPhone = phone.trim().length > 0 && normalizedPhone.length < 8;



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
    // Di ponsel/tablet (satu kolom): tutup daftar lalu gulir ke pesan agar perubahan langsung terlihat.
    if (window.innerWidth < 1024) {
      setPickerOpen(false);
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

  const recipientFirstName = selectedCustomerName.trim().split(" ")[0] || "";
  const quickInserts = [
    { label: "Sapaan pelanggan", text: recipientFirstName ? ` Kak ${recipientFirstName}` : " Kak" },
    {
      label: "Rekening BCA & Mandiri",
      text: "\n\n*Rekening Pembayaran:*\nBCA: 0800826764\nMANDIRI: 700012366782\na.n DIN MIZWAR ULYA SYEKH KHODIR",
    },
    {
      label: "Alamat Jepang",
      text: "\n\n*Alamat Jepang:*\nDIN MIZWAR (07084476483)\nOsaka-fu, Senboku-gun, Tadaoka-cho, Tadaoka-kita 2-13-4 (595-0811)",
    },
  ];
  const SelectedIcon = selectedTemplate.icon;
  const copyLabel = copyState === "copied" ? "Tersalin" : "Salin pesan";
  const statusText = copyState === "copied"
    ? "Pesan tersalin ke clipboard."
    : copyState === "error"
      ? "Gagal menyalin. Silakan coba kembali."
      : normalizedPhone && !hasInvalidPhone
        ? `Siap dikirim ke +${normalizedPhone}`
        : "Tanpa nomor: pilih kontaknya nanti di WhatsApp.";

  return (
    <div className="min-h-screen bg-transparent pb-48 font-sans md:pb-28">
      <div className="mx-auto max-w-[1240px] space-y-4 px-4 py-4 sm:py-5">
        <HeroPageHeader
          variant="gradient"
          badgeIcon={MessageCircle}
          badgeLabel="Nihong Jastip · WhatsApp"
          title="Template Chat WhatsApp"
          description="Pilih template di kiri, sesuaikan pesannya di kanan, lalu salin atau kirim ke pelanggan."
          mobileSubtitle="Pilih template, sesuaikan pesannya, lalu salin atau kirim."
        />

        <div className="space-y-4 lg:grid lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start lg:gap-4 lg:space-y-0">
          {/* ── KIRI: PILIH TEMPLATE ── */}
          <section
            aria-labelledby="template-list-title"
            className="overflow-hidden rounded-2xl border border-surface-border bg-surface-card shadow-card lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)] lg:flex-col"
          >
            <div className="space-y-3 border-b border-surface-border p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 id="template-list-title" className="text-sm font-extrabold text-brand-navyDark">
                  Template
                </h2>
                <span className="rounded-full bg-brand-navy/5 px-2 py-0.5 text-[11px] font-bold tabular-nums text-brand-navy">
                  {visibleTemplates.length} dari {TEMPLATES.length}
                </span>
              </div>

              {/* Mobile: ringkasan template terpilih, daftar bisa dibuka-tutup */}
              <button
                type="button"
                onClick={() => setPickerOpen((open) => !open)}
                aria-expanded={pickerOpen}
                aria-controls="template-picker-list"
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-brand-orange/40 bg-brand-cream/80 px-3 py-2 text-left lg:hidden"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-orange text-white">
                  <SelectedIcon size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-orange">Template terpilih</span>
                  <span className="block truncate text-sm font-extrabold text-brand-navyDark">{selectedTemplate.title}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-brand-navy">
                  {pickerOpen ? "Tutup" : "Ganti"}
                  <ChevronDown size={15} className={`transition-transform ${pickerOpen ? "rotate-180" : ""}`} />
                </span>
              </button>

              <div className={`${pickerOpen ? "block" : "hidden"} space-y-3 lg:block`}>
                <div className="relative">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={templateQuery}
                    onChange={(event) => setTemplateQuery(event.target.value)}
                    placeholder="Cari template…"
                    aria-label="Cari template"
                    className="min-h-[44px] w-full rounded-xl border border-surface-border bg-white pl-9 pr-3 text-base text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/10 lg:text-sm"
                  />
                </div>

                <div role="group" aria-label="Kategori template" className="no-scrollbar -mx-3.5 flex gap-1.5 overflow-x-auto px-3.5 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
                  {CATEGORIES.map((cat) => {
                    const isSelected = selectedCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        aria-pressed={isSelected}
                        className={`min-h-[36px] shrink-0 rounded-full px-3 text-xs font-bold transition-colors ${
                          isSelected
                            ? "bg-brand-navy text-white"
                            : "border border-surface-border bg-white text-slate-600 hover:border-brand-navy/30 hover:text-brand-navy"
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div
              id="template-picker-list"
              className={`${pickerOpen ? "block" : "hidden"} p-2 lg:block lg:min-h-0 lg:flex-1 lg:overflow-y-auto`}
            >
              {visibleTemplates.length === 0 ? (
                <p className="px-3 py-8 text-center text-xs font-medium text-slate-400">
                  Tidak ada template yang cocok. Coba kata lain atau pilih kategori “Semua”.
                </p>
              ) : (
                templateGroups.map((group) => (
                  <div key={group.id} className="mb-1 last:mb-0">
                    {templateGroups.length > 1 && (
                      <p className="px-2.5 pb-1 pt-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        {group.label}
                      </p>
                    )}
                    <div className="space-y-0.5">
                      {group.templates.map((template) => {
                        const Icon = template.icon;
                        const isSelected = selectedId === template.id;
                        return (
                          <button
                            key={template.id}
                            type="button"
                            onClick={() => handleSelectTemplate(template.id)}
                            aria-pressed={isSelected}
                            className={`flex min-h-[52px] w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
                              isSelected ? "bg-brand-cream/90 ring-1 ring-brand-orange/40" : "hover:bg-slate-50"
                            }`}
                          >
                            <span
                              className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
                                isSelected ? "bg-brand-orange text-white" : "bg-brand-mist text-brand-navy"
                              }`}
                            >
                              <Icon size={15} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5">
                                <span className="truncate text-[13px] font-bold leading-tight text-brand-navyDark">{template.title}</span>
                                {template.badge && (
                                  <span className="shrink-0 rounded-md bg-brand-orange/10 px-1.5 text-[9px] font-black text-brand-orange">
                                    {template.badge}
                                  </span>
                                )}
                              </span>
                              <span className="mt-0.5 block truncate text-[11px] text-slate-500">{template.description}</span>
                            </span>
                            {isSelected && <Check size={15} strokeWidth={3} className="shrink-0 text-brand-orange" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Ongkir domestik Jepang dihitung di halaman tersendiri. */}
            <Link
              to="/shipping-calculator"
              className={`${pickerOpen ? "flex" : "hidden"} min-h-[48px] items-center gap-2.5 border-t border-surface-border px-3.5 text-xs font-bold text-brand-navy transition-colors hover:bg-slate-50 lg:flex`}
            >
              <Truck size={15} className="shrink-0 text-brand-orange" />
              <span className="min-w-0 flex-1">Hitung ongkir Yamato / Letter Pack</span>
              <ChevronRight size={14} className="shrink-0 text-slate-300" />
            </Link>
          </section>

          {/* ── KANAN: PENERIMA, PESAN, PRATINJAU ── */}
          <div ref={editorSectionRef} className="min-w-0 scroll-mt-4 space-y-4">
            {/* Penerima */}
            <section
              aria-labelledby="recipient-section-title"
              className="rounded-2xl border border-surface-border bg-surface-card p-3.5 shadow-card"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 id="recipient-section-title" className="text-sm font-extrabold text-brand-navyDark">
                  Penerima <span className="font-semibold text-slate-400">· opsional</span>
                </h2>
                {cleanPhoneIndicator(phone, normalizedPhone, hasInvalidPhone)}
              </div>

              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                {selectedCustomerName && (
                  <div className="flex min-h-[44px] items-center gap-2 rounded-xl border border-brand-orange/30 bg-brand-cream/80 pl-3 pr-1 text-sm font-bold text-brand-navyDark sm:max-w-[45%]">
                    <User size={14} className="shrink-0 text-brand-orange" />
                    <span className="min-w-0 flex-1 truncate">{selectedCustomerName}</span>
                    <button
                      type="button"
                      onClick={handleClearCustomer}
                      aria-label="Hapus penerima"
                      title="Hapus penerima"
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-white hover:text-rose-600"
                    >
                      <X size={15} />
                    </button>
                  </div>
                )}

                <input
                  id="whatsapp-template-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="Nomor WhatsApp, mis. 0812xxxxxxxx"
                  aria-label="Nomor WhatsApp penerima"
                  className="min-h-[44px] w-full min-w-0 flex-1 rounded-xl border border-surface-border bg-white px-3.5 text-base text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/10 sm:text-sm"
                />

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCustomerModal(true)}
                  className="min-h-[44px] shrink-0 gap-2 rounded-xl px-3.5 text-xs font-bold"
                >
                  <Users size={14} className="text-brand-orange" />
                  <span>Pilih dari Data Pelanggan</span>
                </Button>
              </div>
            </section>


            {/* Pesan */}
            <section
              aria-labelledby="message-editor-title"
              className="overflow-hidden rounded-2xl border border-surface-border bg-surface-card shadow-card"
            >
              <div className="flex flex-col gap-3 border-b border-surface-border px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <motion.div
                  key={selectedId}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className="flex min-w-0 items-center gap-3"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-navy text-white">
                    <SelectedIcon size={17} />
                  </span>
                  <div className="min-w-0">
                    <h2 id="message-editor-title" className="truncate text-sm font-extrabold leading-tight text-brand-navyDark">
                      {selectedTemplate.title}
                    </h2>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{selectedTemplate.description}</p>
                  </div>
                </motion.div>

                {/* Di layar sangat lebar editor dan pratinjau tampil berdampingan, jadi tombol ini disembunyikan. */}
                <div role="group" aria-label="Tampilan pesan" className="flex shrink-0 gap-1 self-start rounded-xl bg-slate-100 p-1 sm:self-auto 2xl:hidden">
                  <button
                    type="button"
                    onClick={() => setViewMode("edit")}
                    aria-pressed={viewMode === "edit"}
                    className={`flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-all ${
                      viewMode === "edit" ? "bg-white text-brand-navyDark shadow-xs" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Edit3 size={13} />
                    <span>Editor Teks</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("preview")}
                    aria-pressed={viewMode === "preview"}
                    className={`flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-all ${
                      viewMode === "preview" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Eye size={13} />
                    <span>Preview Balon WA</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3 p-3.5">
                <div className="2xl:grid 2xl:grid-cols-2 2xl:items-start 2xl:gap-4">
                  <div className={`${viewMode === "edit" ? "block" : "hidden"} space-y-2 2xl:block`}>
                    <textarea
                      id="whatsapp-template-message"
                      aria-label="Isi pesan"
                      value={messageText}
                      onChange={(event) => {
                        setMessageText(event.target.value);
                        setCopyState("idle");
                      }}
                      rows={12}
                      className="min-h-[280px] w-full resize-y rounded-xl border border-surface-border bg-white p-3.5 font-sans text-base leading-relaxed text-slate-700 outline-none transition focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/10 sm:text-sm"
                    />
                    <div className="flex items-center justify-between gap-3 text-[11px] text-slate-400">
                      <span>Pakai *tebal* dan _miring_ seperti di WhatsApp.</span>
                      <span className="shrink-0 tabular-nums">{messageText.length} karakter</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-bold text-slate-400">Sisipkan:</span>
                      {quickInserts.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            setMessageText((prev) => `${prev}${item.text}`);
                            setCopyState("idle");
                          }}
                          className="flex min-h-[36px] items-center gap-1 rounded-full border border-surface-border bg-white px-3 text-xs font-bold text-slate-600 transition-colors hover:border-brand-navy/30 hover:text-brand-navy"
                        >
                          <Plus size={12} />
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={`${viewMode === "preview" ? "block" : "hidden"} 2xl:block`}>
                    <WhatsAppBubblePreview
                      text={messageText}
                      customerName={selectedCustomerName}
                      phone={normalizedPhone ? `+${normalizedPhone}` : undefined}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-surface-border pt-3">
                  <p
                    aria-live="polite"
                    className={`min-w-0 text-xs font-semibold ${
                      copyState === "copied" ? "text-emerald-700" : copyState === "error" || hasInvalidPhone ? "text-rose-600" : "text-slate-500"
                    }`}
                  >
                    {hasInvalidPhone && copyState === "idle" ? "Nomor WhatsApp belum valid; perbaiki dulu sebelum mengirim." : statusText}
                  </p>

                  {/* Di ponsel tombol aksi ada di bilah bawah. */}
                  <div className="hidden shrink-0 items-center gap-2 md:flex">
                    <Button type="button" variant="outline" onClick={handleCopy} className="min-h-[44px] rounded-xl px-4 text-xs font-bold">
                      {copyState === "copied" ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
                      <span>{copyLabel}</span>
                    </Button>
                    <Button
                      type="button"
                      onClick={handleOpenWhatsApp}
                      disabled={hasInvalidPhone}
                      className="min-h-[44px] rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 focus:ring-emerald-600"
                    >
                      <Send size={16} />
                      <span>Buka di WhatsApp</span>
                    </Button>
                  </div>
                </div>
              </div>
            </section>

            {/* Catatan aturan */}
            <details className="rounded-2xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-1">
              <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2.5 text-sm font-bold text-amber-950">
                <AlertTriangle size={16} className="shrink-0 text-amber-700" />
                <span>Catatan barang terlarang dan terbatas</span>
              </summary>
              <div className="pb-3 pl-[26px]">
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
        </div>
      </div>

      {/* ── MODAL PILIH PELANGGAN ── */}
      <AnimatePresence>
        {showCustomerModal && (
          <div className="fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto p-0 sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCustomerModal(false)}
              className="fixed inset-0 bg-brand-navyDark/60 backdrop-blur-sm"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="customer-picker-title"
              initial={{ opacity: 0, scale: 0.96, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 30 }}
              className="relative z-10 flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-surface-border bg-white shadow-2xl sm:rounded-2xl"
            >
              <div className="flex items-center justify-between border-b border-surface-border px-4 py-3">
                <h3 id="customer-picker-title" className="text-sm font-extrabold text-brand-navyDark">Pilih pelanggan</h3>
                <button
                  type="button"
                  onClick={() => setShowCustomerModal(false)}
                  aria-label="Tutup"
                  className="grid h-10 w-10 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="border-b border-surface-border p-3">
                <div className="relative">
                  <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={customerSearchQuery}
                    onChange={(e) => setCustomerSearchQuery(e.target.value)}
                    placeholder="Cari nama atau nomor HP…"
                    aria-label="Cari pelanggan"
                    className="min-h-[44px] w-full rounded-xl border border-surface-border bg-white pl-9 pr-3.5 text-base text-slate-700 outline-none focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/10 sm:text-sm"
                  />
                </div>
              </div>

              <div className="flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-2">
                {filteredCustomerList.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">Tidak ada pelanggan ditemukan</div>
                ) : (
                  filteredCustomerList.map((c) => (
                    <button
                      key={c.id || c.nama}
                      type="button"
                      onClick={() => handlePickCustomer(c)}
                      className="group flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-brand-cream/60"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-mist text-xs font-bold text-brand-navy transition-colors group-hover:bg-brand-orange group-hover:text-white">
                          {c.nama ? c.nama.charAt(0).toUpperCase() : "?"}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-bold text-brand-navyDark">{c.nama}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-400">{c.telpon || "Tanpa No HP"}</p>
                        </div>
                      </div>
                      <ChevronRight size={14} className="shrink-0 text-slate-300 group-hover:text-brand-orange" />
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── BILAH AKSI PONSEL ── */}
      <div
        className="fixed inset-x-0 z-40 px-3 md:hidden"
        style={{ bottom: "calc(76px + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-md items-center gap-2 rounded-2xl border border-white/80 bg-white/95 p-2 shadow-[0_12px_40px_rgba(7,27,51,0.18)] backdrop-blur-xl">
          <Button
            type="button"
            variant="outline"
            onClick={handleCopy}
            className="min-h-[46px] min-w-0 flex-1 whitespace-nowrap rounded-xl px-2 text-xs font-bold"
          >
            {copyState === "copied" ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
            <span>{copyState === "copied" ? "Tersalin!" : "Salin"}</span>
          </Button>

          <Button
            type="button"
            onClick={handleOpenWhatsApp}
            disabled={hasInvalidPhone}
            className="min-h-[46px] min-w-0 flex-[1.4] whitespace-nowrap rounded-xl bg-emerald-600 px-2 text-xs font-bold text-white hover:bg-emerald-700 focus:ring-emerald-600"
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
  if (!phone.trim()) return null;

  if (hasInvalidPhone) {
    return (
      <span className="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-600">
        Nomor tidak valid
      </span>
    );
  }

  return (
    <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold tabular-nums text-emerald-700">
      +{normalizedPhone}
    </span>
  );
}
