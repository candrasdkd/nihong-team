import React, { useEffect, useState } from "react";
import { Customer } from "../../types";
import { AnimatePresence, motion } from "framer-motion";
import { X, ChevronLeft, ChevronRight, MessageCircle } from "lucide-react";

// ===== IMAGE PREVIEW MODAL =====
export function ImagePreview({
  src,
  onClose,
  phone,
  customerName,
}: {
  src: string | string[] | null;
  onClose: () => void;
  phone?: string;
  customerName?: string;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [src]);

  // Close on ESC key
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  if (!src) return null;
  const images = Array.isArray(src) ? src : [src];
  if (images.length === 0) return null;

  const currentSrc = images[index];

  const handleShareWA = (e: React.MouseEvent) => {
    e.stopPropagation();

    // Validate & clean phone number
    const cleanPhone = phone ? phone.replace(/\D/g, "").replace(/^0/, "62") : "";
    const isValidPhone = cleanPhone.length >= 9;

    if (phone && !isValidPhone) {
      alert(`Nomor telepon "${phone}" tidak valid. Pastikan nomor HP customer sudah benar di data pelanggan.`);
      return;
    }

    // Build friendly message
    const firstName = customerName?.split(" ")[0] || "Kak";
    let text = `Halo ${firstName} 👋\n\n`;

    if (images.length > 1) {
      text += `Berikut foto produk pesanan kamu dari *Nihong Jastip* 📦\n\n`;
      images.forEach((url, i) => {
        text += `Foto ${i + 1}: ${url}\n`;
      });
    } else {
      text += `Berikut foto produk pesanan kamu dari *Nihong Jastip* 📦\n\n${currentSrc}\n`;
    }

    text += `\nTerima kasih sudah order ya! Kalau ada pertanyaan, feel free tanya kami 😊🙏`;

    const wa = isValidPhone
      ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;

    window.open(wa, "_blank", "noopener,noreferrer");
  };

  return (
    <AnimatePresence>
      {/* Overlay backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md"
      />

      {/* Content wrapper */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-[101] flex flex-col items-center justify-center p-4 sm:p-4 pointer-events-none"
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="pointer-events-auto absolute top-3 right-3 sm:top-4 sm:right-4 bg-white/10 hover:bg-white/20 text-white p-2 sm:p-2.5 rounded-full transition-colors z-20 backdrop-blur-sm"
        >
          <X size={18} />
        </button>

        {/* Image */}
        <img
          src={currentSrc}
          alt="Preview"
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto max-w-full max-h-[75vh] sm:max-h-[80vh] w-auto h-auto object-contain rounded-xl sm:rounded-2xl shadow-2xl"
        />

        {/* Navigation */}
        {images.length > 1 && (
          <div className="pointer-events-auto flex items-center gap-4 mt-4">
            <button
              onClick={(e) => { e.stopPropagation(); setIndex((i) => (i - 1 + images.length) % images.length); }}
              className="bg-white/10 hover:bg-white/20 text-white p-2.5 rounded-full transition-all backdrop-blur-sm"
            >
              <ChevronLeft size={20} />
            </button>
            <span className="text-white/80 text-sm font-semibold bg-white/10 px-3 py-1 rounded-full backdrop-blur-sm">
              {index + 1} / {images.length}
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); setIndex((i) => (i + 1) % images.length); }}
              className="bg-white/10 hover:bg-white/20 text-white p-2.5 rounded-full transition-all backdrop-blur-sm"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        )}

        {/* Bottom action bar */}
        <div className="pointer-events-auto flex flex-col items-center gap-2 mt-4">
          <button
            onClick={handleShareWA}
            className="flex items-center gap-2 bg-[#25D366] hover:bg-[#128C7E] text-white px-4 py-2.5 rounded-full text-sm font-bold transition-colors shadow-lg"
          >
            <MessageCircle size={16} />
            {images.length > 1 ? `Kirim ${images.length} Foto ke ${customerName?.split(" ")[0] || "Customer"}` : `Kirim ke ${customerName?.split(" ")[0] || "Customer"}`}
          </button>
          {phone && (
            <span className="text-white/40 text-[10px]">
              {phone}
            </span>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
