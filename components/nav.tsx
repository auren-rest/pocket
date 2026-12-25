"use client";
import { CalendarClock, ChevronLeft, ChevronRight, LayoutDashboard, Plus, ReceiptText, Settings, Upload } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { addMonths, formatMonth } from "@/lib/dates";

const LINKS = [
  ["/app", "Overview", LayoutDashboard], ["/app/transactions", "Transactions", ReceiptText], ["/app/plan", "Plan", CalendarClock],
  ["/app/import", "Import", Upload], ["/app/settings", "Settings", Settings],
] as const;

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex justify-between gap-1 md:justify-center">
      {LINKS.map(([href, label, Icon]) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
          className={`flex min-h-10 items-center gap-2 rounded-xl px-2 text-[0.8rem] whitespace-nowrap sm:px-3.5 sm:text-sm ${path === href ? "bg-subtle font-medium text-ink" : "text-muted hover:text-ink"}`}>
          <Icon size={16} aria-hidden className="hidden sm:block" />{label}
        </Link>
      ))}
    </nav>
  );
}

/** Keeps the month being viewed, so a new entry lands where the person is looking. */
export function NewTransaction() {
  const month = useSearchParams().get("month");
  return <Link className="btn" href={`/app/transactions?new=1${month ? `&month=${encodeURIComponent(month)}` : ""}`}><Plus size={16} aria-hidden /><span>New<span className="hidden sm:inline"> transaction</span></span></Link>;
}

export function MonthNav({ month }: { month: string }) {
  const path = usePathname();
  const arrow = "flex size-9 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink";
  return (
    <div className="inline-flex items-center rounded-xl border border-line bg-surface p-0.5">
      <Link className={arrow} href={`${path}?month=${addMonths(month, -1)}`} aria-label="Previous month"><ChevronLeft size={17} /></Link>
      <span className="min-w-34 text-center text-sm font-medium">{formatMonth(month)}</span>
      <Link className={arrow} href={`${path}?month=${addMonths(month, 1)}`} aria-label="Next month"><ChevronRight size={17} /></Link>
    </div>
  );
}
