import type { Summary } from "@/lib/budget";
import { formatMonth } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

const SERIES = [
  { key: "incomeCents", label: "Income", color: "var(--income)" },
  { key: "spendingCents", label: "Spending", color: "var(--spending)" },
] as const;

export function Trend({ trend, currency }: { trend: Summary["trend"]; currency: string }) {
  const max = Math.max(1, ...trend.flatMap((t) => [t.incomeCents, t.spendingCents]));
  return (
    <div>
      <ul className="mb-4 flex gap-5 text-sm text-muted">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2"><span className="dot" style={{ background: s.color }} />{s.label}</li>
        ))}
      </ul>
      <div className="grid grid-cols-6 border-b border-line">
        {trend.map((t) => (
          <div key={t.month} tabIndex={0} className="group relative flex h-36 items-end justify-center gap-0.5 rounded-t-lg hover:bg-subtle"
            aria-label={`${formatMonth(t.month)}: income ${formatMoney(t.incomeCents, currency)}, spending ${formatMoney(t.spendingCents, currency)}`}>
            {SERIES.map((s) => (
              <div key={s.key} className="w-1/4 max-w-6 rounded-t" style={{ height: `${(t[s.key] / max) * 100}%`, background: s.color }} />
            ))}
            <div className="pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-lg border border-line bg-surface px-2.5 py-1 text-xs whitespace-nowrap shadow-sm group-hover:block group-focus:block">
              {SERIES.map((s) => (
                <div key={s.key}><strong>{formatMoney(t[s.key], currency)}</strong> <span className="text-muted">{s.label}</span></div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-6 pt-1 text-center text-xs text-muted">
        {trend.map((t) => <span key={t.month}>{formatMonth(t.month, "short")}</span>)}
      </div>
      <details className="mt-3 text-sm">
        <summary className="text-muted hover:text-ink">Show as a table</summary>
        <table className="table mt-2">
          <thead><tr><th>Month</th><th className="num">Income</th><th className="num">Spending</th></tr></thead>
          <tbody>
            {trend.map((t) => (
              <tr key={t.month}><td>{formatMonth(t.month)}</td><td className="num">{formatMoney(t.incomeCents, currency)}</td><td className="num">{formatMoney(t.spendingCents, currency)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
