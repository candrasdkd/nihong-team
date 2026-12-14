// src/hooks/useExchangeRate.ts
import { useState, useEffect, useCallback } from "react";
import { errorMessage } from "../utils/errors";

const CACHE_KEY = "jastip_exchange_rate_jpy_idr";
const CACHE_TIME_KEY = "jastip_exchange_rate_time";
const SOURCE_TIME_KEY = "jastip_exchange_rate_source_time";
// 1 jam cache, supaya pemantauan yen murah tetap cukup segar
const CACHE_DURATION = 60 * 60 * 1000;

/**
 * Kurs JPY→IDR untuk proses di luar komponen (mis. pindah otomatis booking).
 * Memakai cache yang sama dengan hook; null jika tidak ada kurs sama sekali,
 * supaya pemanggil tidak menagih dengan kurs tebakan.
 */
export async function getJpyIdrRate(): Promise<number | null> {
  const cachedRate = Number(localStorage.getItem(CACHE_KEY));
  const cachedTime = Number(localStorage.getItem(CACHE_TIME_KEY));
  if (cachedRate > 0 && Date.now() - cachedTime <= CACHE_DURATION) return cachedRate;
  try {
    const res = await fetch("https://api.exchangerate-api.com/v4/latest/JPY");
    if (!res.ok) throw new Error("Gagal mengambil kurs");
    const data = await res.json();
    const idrRate = Number(data.rates?.IDR);
    if (!(idrRate > 0)) throw new Error("Mata uang IDR tidak ditemukan");
    const sourceMs = typeof data.time_last_updated === "number" ? data.time_last_updated * 1000 : Date.now();
    localStorage.setItem(CACHE_KEY, String(idrRate));
    localStorage.setItem(CACHE_TIME_KEY, String(Date.now()));
    localStorage.setItem(SOURCE_TIME_KEY, String(sourceMs));
    return idrRate;
  } catch {
    return cachedRate > 0 ? cachedRate : null;
  }
}

export function useExchangeRate() {
  const [rate, setRate] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Waktu kurs dipublikasikan oleh penyedia data (bukan waktu fetch). */
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const fetchRate = useCallback(async (force = false) => {
    try {
      setLoading(true);
      setError(null);
      const cachedRate = localStorage.getItem(CACHE_KEY);
      const cachedTime = localStorage.getItem(CACHE_TIME_KEY);
      const cachedSource = localStorage.getItem(SOURCE_TIME_KEY);

      if (!force && cachedRate && cachedTime) {
        const isExpired = Date.now() - Number(cachedTime) > CACHE_DURATION;
        if (!isExpired) {
          setRate(Number(cachedRate));
          setUpdatedAt(cachedSource ? new Date(Number(cachedSource)) : new Date(Number(cachedTime)));
          return;
        }
      }

      // API gratis tanpa auth untuk pasangan mata uang publik
      const res = await fetch("https://api.exchangerate-api.com/v4/latest/JPY");
      if (!res.ok) throw new Error("Gagal mengambil kurs");

      const data = await res.json();
      const idrRate = data.rates?.IDR;
      if (!idrRate) throw new Error("Mata uang IDR tidak ditemukan");

      const sourceMs = typeof data.time_last_updated === "number" ? data.time_last_updated * 1000 : Date.now();
      setRate(idrRate);
      setUpdatedAt(new Date(sourceMs));
      localStorage.setItem(CACHE_KEY, String(idrRate));
      localStorage.setItem(CACHE_TIME_KEY, String(Date.now()));
      localStorage.setItem(SOURCE_TIME_KEY, String(sourceMs));
    } catch (err) {
      console.error("Exchange rate error:", err);
      setError(errorMessage(err) || "Terjadi kesalahan");

      // Fallback ke cache walau kedaluwarsa, atau nilai default yang wajar
      const fallback = localStorage.getItem(CACHE_KEY);
      const fallbackSource = localStorage.getItem(SOURCE_TIME_KEY);
      if (fallback) {
        setRate(Number(fallback));
        if (fallbackSource) setUpdatedAt(new Date(Number(fallbackSource)));
      } else {
        setRate(105.0); // Sane default 1 JPY = Rp 105
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRate();
  }, [fetchRate]);

  return { rate, loading, error, updatedAt, refresh: () => fetchRate(true) };
}
