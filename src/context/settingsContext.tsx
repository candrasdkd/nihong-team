import React, { createContext, useContext, useEffect, useState } from "react";
import { subscribeSettings } from "../services/settingsFirebase";
import { useAuth } from "./authContext";
import { DEFAULT_PRICING_STANDARDS, readPricingStandards, type PricingStandards } from "../utils/orderPricing";

interface SettingsContextType {
  unitPrice: number;
  globalJastipYen: number;
  setUnitPrice: React.Dispatch<React.SetStateAction<number>>;
  setGlobalJastipYen: React.Dispatch<React.SetStateAction<number>>;
  /** Tarif bagasi standar dan kurs tetap untuk kalkulator harga pesanan. */
  pricingStandards: PricingStandards;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [unitPrice, setUnitPrice] = useState<number>(100_000);
  const [globalJastipYen, setGlobalJastipYen] = useState<number>(1000);
  const [pricingStandards, setPricingStandards] = useState<PricingStandards>(DEFAULT_PRICING_STANDARDS);

  useEffect(() => {
    if (!user) return;

    const unsub = subscribeSettings((data) => {
      if (data?.jastipYenPerKg) {
        setGlobalJastipYen(data.jastipYenPerKg);
      }
      if (data?.unitPriceIdr) {
        setUnitPrice(data.unitPriceIdr);
      }
      setPricingStandards(readPricingStandards(data as Record<string, unknown> | null));
    });

    return () => unsub();
  }, [user]);

  return (
    <SettingsContext.Provider value={{ unitPrice, globalJastipYen, setUnitPrice, setGlobalJastipYen, pricingStandards }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error("useSettings must be used within a SettingsProvider");
  }
  return context;
}
