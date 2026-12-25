import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { APP_NAME } from "@/lib/config";
import "./globals.css";

const font = Geist({ variable: "--font-app", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: `${APP_NAME}: see where the month went`, template: `%s | ${APP_NAME}` },
  description: "A monthly budget that works out your real savings, splits needs from wants, and plans ahead for big bills.",
};

// Runs before first paint so a saved dark theme never flashes white.
const THEME = `try{if(localStorage.theme==="dark"||(!localStorage.theme&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.dataset.theme="dark"}catch{}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  // The theme script and browser extensions change <html> before React loads. This covers this one tag only.
  return (
    <html lang="en" suppressHydrationWarning className={`${font.variable} h-full antialiased`}>
      <head><script dangerouslySetInnerHTML={{ __html: THEME }} /></head>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
