"use client";
import { useState } from "react";
import { formatMoney, parseMoney } from "@/lib/money";
import { CURRENCIES } from "@/lib/types";
import { MonthStrip } from "./month-strip";

const FIELDS = [["income", "Monthly income"], ["needs", "Needs"], ["wants", "Wants"], ["savings", "Moved to savings"]] as const;

/** The free calculator on the front page. Nothing typed here leaves the browser. */
export function Calculator() {
  const [currency, setCurrency] = useState("LKR");
  const [v, setV] = useState({ income: "150000", needs: "82000", wants: "38000", savings: "15000" });
  const c = Object.fromEntries(FIELDS.map(([k]) => [k, v[k].trim() ? parseMoney(v[k]) : 0])) as Record<keyof typeof v, number | null>;
  const bad = FIELDS.filter(([k]) => c[k] === null).map(([, label]) => label);
  const [income, needs, wants, savings] = [c.income ?? 0, c.needs ?? 0, c.wants ?? 0, c.savings ?? 0];
  const left = income - needs - wants - savings;
  const money = (n: number) => formatMoney(n, currency);

  return (
    <section className="card grid overflow-hidden p-0 lg:grid-cols-[20rem_1fr]" aria-label="Budget calculator">
      <div className="grid grid-cols-2 content-start gap-4 p-5 md:p-6 lg:grid-cols-1 lg:border-r lg:border-line">
        {FIELDS.map(([k, label]) => (
          <label key={k} className="field">{label}<input className="input" inputMode="decimal" value={v[k]} aria-invalid={c[k] === null} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>
        ))}
        <label className="field">Currency<select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((x) => <option key={x}>{x}</option>)}</select></label>
      </div>
      <div className="grid content-center gap-8 border-t border-line bg-subtle/40 p-5 md:p-8 lg:border-t-0">
        {bad.length > 0 ? <p role="alert" className="note self-start">Enter a plain amount for: {bad.join(", ")}.</p> : <>
          <div aria-live="polite">
            <p className="text-sm text-muted">{left < 0 ? "You are over by" : "You have left"}</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight sm:text-5xl">{money(Math.abs(left))}</p>
          </div>
          <MonthStrip {...{ income, needs, wants, savings, currency }} />
          {income > 0 && (
            <p className="text-sm text-muted">
              A 50/30/20 split of this income is {money(Math.round(income * 0.5))} for needs, {money(Math.round(income * 0.3))} for wants and {money(Math.round(income * 0.2))} for savings.
            </p>
          )}
        </>}
      </div>
    </section>
  );
}
