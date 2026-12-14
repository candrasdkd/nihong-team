import { ElementType, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calendar,
  ClipboardList,
  Coins,
  Home,
  Inbox,
  MessageCircle,
  Plus,
  ShoppingBag,
  ShoppingBasket,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { TabId } from "../../types";
import { PricingSettingsModal } from "../Order/PricingSettingsModal";

const LEFT_TABS: { id: TabId; label: string; Icon: ElementType }[] = [
  { id: "home", label: "Beranda", Icon: Home },
  { id: "orders", label: "Pesanan", Icon: ClipboardList },
];

const RIGHT_TABS: { id: TabId; label: string; Icon: ElementType }[] = [
  { id: "preorders", label: "Booking", Icon: ShoppingBag },
  { id: "cash", label: "Kas", Icon: Wallet },
];

interface BottomTabBarProps {
  onAddOrder?: () => void;
  onAddBooking?: () => void;
  onAddTransaction?: () => void;
  onAddSchedule?: () => void;
}

function TabButton({
  id,
  label,
  Icon,
  current,
  setTab,
}: {
  id: TabId;
  label: string;
  Icon: ElementType;
  current: TabId;
  setTab: (tab: TabId) => void;
}) {
  const active = current === id;

  return (
    <button
      onClick={() => setTab(id)}
      aria-current={active ? "page" : undefined}
      aria-label={label}
      className={`relative flex min-h-[46px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[14px] transition-all active:scale-95 ${
        active ? "text-brand-navyDark" : "text-slate-400"
      }`}
    >
      {active && (
        <motion.span
          layoutId="mobile-active-tab"
          className="absolute inset-1 rounded-xl bg-brand-mist"
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
        />
      )}
      <Icon
        className="relative z-10 h-[19px] w-[19px]"
        strokeWidth={active ? 2.5 : 1.9}
      />
      <span className="relative z-10 text-[9px] font-extrabold tracking-tight">{label}</span>
    </button>
  );
}

export function BottomTabBar({
  onAddOrder,
  onAddBooking,
  onAddTransaction,
  onAddSchedule,
}: BottomTabBarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [fabOpen, setFabOpen] = useState(false);
  const [showPricingSettings, setShowPricingSettings] = useState(false);
  const fabRef = useRef<HTMLDivElement>(null);

  const current =
    location.pathname === "/"
      ? "home"
      : (location.pathname.substring(1).split("/")[0] as TabId);

  const setTab = (tab: TabId) => {
    setFabOpen(false);
    navigate(tab === "home" ? "/" : `/${tab}`);
  };

  const actions = [
    {
      id: "booking",
      label: "Booking",
      Icon: ShoppingBag,
      tone: "bg-rose-500",
      onClick: () => {
        setFabOpen(false);
        navigate("/preorders");
        onAddBooking?.();
      },
    },
    {
      id: "schedule",
      label: "Jadwal",
      Icon: Calendar,
      tone: "bg-amber-500",
      onClick: () => {
        setFabOpen(false);
        navigate("/schedules");
        onAddSchedule?.();
      },
    },
    {
      id: "order",
      label: "Pesanan",
      Icon: ClipboardList,
      tone: "bg-brand-navyLight",
      onClick: () => {
        setFabOpen(false);
        navigate("/orders");
        onAddOrder?.();
      },
    },
    {
      id: "cash",
      label: "Kas",
      Icon: Wallet,
      tone: "bg-emerald-600",
      onClick: () => {
        setFabOpen(false);
        navigate("/cash");
        onAddTransaction?.();
      },
    },
  ];

  const menuLinks = [
    { id: "inbox", label: "Inbox", Icon: Inbox, tone: "bg-orange-50 text-brand-orange", onClick: () => setTab("inbox") },
    { id: "shopping-notes", label: "Belanja", Icon: ShoppingBasket, tone: "bg-amber-50 text-amber-600", onClick: () => setTab("shopping-notes") },
    { id: "schedules", label: "Jadwal", Icon: Calendar, tone: "bg-sky-50 text-sky-600", onClick: () => setTab("schedules") },
    { id: "customers", label: "Pelanggan", Icon: Users, tone: "bg-brand-mist text-brand-navy", onClick: () => setTab("customers") },
    { id: "jastipers", label: "Jastiper", Icon: UserRound, tone: "bg-violet-50 text-violet-600", onClick: () => setTab("jastipers") },
    { id: "whatsapp-templates", label: "Chat WA", Icon: MessageCircle, tone: "bg-emerald-50 text-emerald-600", onClick: () => setTab("whatsapp-templates") },
    {
      id: "pricing-settings",
      label: "Tarif & Kurs",
      Icon: Coins,
      tone: "bg-slate-100 text-slate-700",
      onClick: () => {
        setFabOpen(false);
        setShowPricingSettings(true);
      },
    },
  ];

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (fabRef.current && !fabRef.current.contains(event.target as Node)) {
        setFabOpen(false);
      }
    };
    if (fabOpen) document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [fabOpen]);

  return (
    <>
      <AnimatePresence>
        {fabOpen && (
          <motion.button
            type="button"
            aria-label="Tutup menu aksi"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-brand-navyDark/35 backdrop-blur-[3px] md:hidden"
            onClick={() => setFabOpen(false)}
          />
        )}
      </AnimatePresence>

      <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(8px,env(safe-area-inset-bottom))] md:hidden">
        <nav className="pointer-events-auto relative mx-auto flex h-[56px] max-w-md items-center rounded-[18px] border border-white/80 bg-white/95 px-2 shadow-[0_18px_55px_rgba(7,27,51,0.2)] backdrop-blur-xl">
          <div className="flex h-full w-[41%] items-center">
            {LEFT_TABS.map((tab) => (
              <TabButton key={tab.id} {...tab} current={current} setTab={setTab} />
            ))}
          </div>

          <div className="h-full w-[18%]" />

          <div className="flex h-full w-[41%] items-center">
            {RIGHT_TABS.map((tab) => (
              <TabButton key={tab.id} {...tab} current={current} setTab={setTab} />
            ))}
          </div>

          <div ref={fabRef} className="absolute left-1/2 top-0 -translate-x-1/2">
            <AnimatePresence>
              {fabOpen && (
                <div className="absolute bottom-[64px] left-1/2 -translate-x-1/2">
                  <motion.div
                    initial={{ opacity: 0, y: 12, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 12, scale: 0.94 }}
                    transition={{ duration: 0.18 }}
                    className="w-[296px] max-w-[calc(100vw-24px)] rounded-2xl border border-white/70 bg-white/95 p-3 shadow-[0_24px_60px_rgba(7,27,51,0.25)] backdrop-blur-xl space-y-3"
                  >
                    <div>
                      <p className="px-1 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Buat Baru
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {actions.map((action) => (
                          <button
                            key={action.id}
                            onClick={action.onClick}
                            className="flex min-h-[46px] items-center gap-2 rounded-xl px-2 text-left text-xs font-bold text-brand-navyDark transition-colors hover:bg-slate-50 active:scale-[0.98]"
                          >
                            <span
                              className={`grid h-8 w-8 shrink-0 place-items-center rounded-[10px] text-white shadow-sm ${action.tone}`}
                            >
                              <action.Icon size={15} />
                            </span>
                            {action.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-2.5">
                      <p className="px-1 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Menu Lainnya
                      </p>
                      <div className="grid grid-cols-4 gap-1">
                        {menuLinks.map((item) => (
                          <button
                            key={item.id}
                            onClick={item.onClick}
                            className="flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center transition-colors hover:bg-slate-50 active:scale-[0.97]"
                          >
                            <span className={`grid h-8 w-8 place-items-center rounded-[10px] ${item.tone}`}>
                              <item.Icon size={15} />
                            </span>
                            <span className="text-[10px] font-bold leading-tight text-slate-700 truncate max-w-full">
                              {item.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>

            <motion.button
              type="button"
              aria-label={fabOpen ? "Tutup menu aksi" : "Buat data baru"}
              aria-expanded={fabOpen}
              onClick={() => setFabOpen((open) => !open)}
              whileTap={{ scale: 0.9 }}
              className="grid h-[52px] w-[52px] -translate-y-[16px] place-items-center rounded-[16px] border-[4px] border-surface-base bg-brand-orange text-white shadow-[0_14px_28px_rgba(242,101,34,0.36)]"
            >
              <motion.span
                animate={{ rotate: fabOpen ? 45 : 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 28 }}
              >
                <Plus size={25} strokeWidth={2.6} />
              </motion.span>
            </motion.button>
          </div>
        </nav>
      </footer>

      {showPricingSettings && <PricingSettingsModal onClose={() => setShowPricingSettings(false)} />}
    </>
  );
}
