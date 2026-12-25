"use client";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const dark = root.dataset.theme !== "dark";
    if (dark) root.dataset.theme = "dark";
    else delete root.dataset.theme;
    try { localStorage.theme = dark ? "dark" : "light"; } catch { /* Private browsing: the choice lasts for this page. */ }
  }
  return (
    <button type="button" className="btn-icon" onClick={toggle} aria-label="Switch between light and dark">
      <Sun size={17} className="[[data-theme=dark]_&]:hidden" /><Moon size={17} className="hidden [[data-theme=dark]_&]:block" />
    </button>
  );
}
