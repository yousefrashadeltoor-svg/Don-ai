"use client";

import { useEffect } from "react";

export default function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    const storageManager = navigator.storage;
    if (storageManager?.persist) void storageManager.persist().catch(() => false);
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
