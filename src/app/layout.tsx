import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import PwaRegister from "@/components/PwaRegister";
import "./globals.css";

export const metadata: Metadata = {
  title: "Don AI — Joseph Workspace",
  description:
    "A private AI workspace powered by your own provider API keys, with chat, model discovery, coding tools, project files and an installable offline application shell.",
  applicationName: "Don AI",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/joseph-logo.svg",
    apple: "/joseph-logo.svg",
  },
  appleWebApp: {
    capable: true,
    title: "Don AI",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body className="bg-white text-slate-900 antialiased">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
