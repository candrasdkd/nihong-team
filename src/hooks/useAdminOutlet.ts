// src/hooks/useAdminOutlet.ts
// Context yang dibagikan AdminApp ke setiap halaman admin lewat <Outlet context>.
// Satu tipe untuk penyedia dan pemakai, supaya field yang hilang/salah tipe
// (mis. showToast yang tidak sampai ke halaman) tertangkap saat build.
import type { Dispatch, SetStateAction } from "react";
import { useOutletContext } from "react-router-dom";
import type { ToastType } from "../components/ui/Toast";
import type { Customer } from "../types";

/** Menampilkan toast global aplikasi admin. */
export type ShowToast = (message: string, type?: ToastType["type"]) => void;

/** Penghitung pemicu form "Buat data baru"; halaman membuka form saat nilainya > 0. */
type FormTriggerSetter = Dispatch<SetStateAction<number>>;

export interface AdminOutletContext {
  customers: Customer[];
  customersLoading: boolean;
  orderFormTrigger: number;
  setOrderFormTrigger: FormTriggerSetter;
  preorderFormTrigger: number;
  setPreorderFormTrigger: FormTriggerSetter;
  ledgerFormTrigger: number;
  setLedgerFormTrigger: FormTriggerSetter;
  scheduleFormTrigger: number;
  setScheduleFormTrigger: FormTriggerSetter;
  showToast: ShowToast;
}

export function useAdminOutlet(): AdminOutletContext {
  return useOutletContext<AdminOutletContext>();
}
