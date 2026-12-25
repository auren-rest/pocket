import { formatMoney } from "@/lib/money";
import type { Cents } from "@/lib/types";

/**
 * One bar for the whole month, measured against income. When more goes out than
 * comes in, the bar grows past an income marker, which a pie chart cannot show.
 */
export function MonthStrip(props: {
  income: Cents; needs: Cents; wants: Cents; savings: Cents; unsorted?: Cents; currency: string;
}) {
  const { income, needs, wants, savings, unsorted = 0, currency } = props;
  const out = needs + wants + savings + unsorted;
  const scale = Math.max(income, out);
  const over = out > income;
  const money = (c: Cents) => formatMoney(c, currency);
  const parts = [
    { label: "Needs", value: needs, color: "var(--needs)" },
    { label: "Wants", value: wants, color: "var(--wants)" },
    { label: "Savings", value: savings, color: "var(--savings)" },
    { label: "Unsorted", value: unsorted, color: "var(--unsorted)" },
    { label: "Left", value: Math.max(0, income - out), color: "var(--left)" },
  ].filter((p) => p.value > 0);
  const marker = scale ? (income / scale) * 100 : 0;

  return (
    <div>
      <div className={`relative ${over ? "pt-6" : ""}`}>
        <div className="flex h-7 gap-0.5" role="list" aria-label="Where the month's money went">
          {parts.length === 0 && <div className="h-full w-full rounded-md bg-subtle" />}
          {parts.map((p) => (
            <div key={p.label} role="listitem" tabIndex={0} aria-label={`${p.label}: ${money(p.value)}`}
              className="group relative h-full min-w-1.5 rounded-md hover:brightness-110" style={{ flexGrow: p.value, flexBasis: 0, background: p.color }}>
              <span className="pointer-events-none absolute top-full left-1/2 z-10 mt-2 hidden -translate-x-1/2 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs whitespace-nowrap shadow-sm group-hover:block group-focus:block">
                <strong>{money(p.value)}</strong> <span className="text-muted">{p.label}</span>
              </span>
            </div>
          ))}
        </div>
        {over && (
          <div className="pointer-events-none absolute top-0 bottom-[-4px] w-0.5 bg-ink" style={{ left: `${marker}%`, boxShadow: "0 0 0 2px var(--surface)" }}>
            <span className={`absolute top-0 text-xs font-medium whitespace-nowrap ${marker > 60 ? "right-2" : "left-2"}`}>Income {money(income)}</span>
          </div>
        )}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="dot" style={{ background: p.color }} /><span className="text-muted">{p.label}</span><span className="font-medium tabular-nums">{money(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
