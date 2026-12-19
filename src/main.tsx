import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import { captureInstallPrompt } from "./utils/pwaInstall";

// Event pasang PWA datang sebelum admin selesai login; simpan sejak awal.
captureInstallPrompt();

// Registrasi service worker ditangani komponen UpdatePrompt (setelah login).
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// Lock ke light (putih)
document.documentElement.classList.remove("dark");
