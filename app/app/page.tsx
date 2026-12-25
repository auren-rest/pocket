import type { Metadata } from "next";
import Link from "next/link";
import { MonthStrip } from "@/components/month-strip";
import { MonthNav } from "@/components/nav";
import { PageHead } from "@/components/page-head";
import { Trend } from "@/components/trend";
import { getPageContext } from "@/lib/context";
import { formatDay, formatMonth, monthOf } from "@/lib/dates";
import { loadSummary } from "@/lib/load";
import { formatMoney } from "@/lib/money";
import { BUCKET_LABEL } from "@/lib/types";
import { monthSchema } from "@/lib/validation";

export const metadata: Metadata = { title: "Overview" };

const percent = (n: number) => `${Math.round(n * 100)}%`;

export default async function Overview({ searchParams }: PageProps<"/app">) {
  const { repo } = await getPageContext();
  const { workspace, summary: s, planned, today } = await loadSummary(repo, monthSchema.safeParse((await searchParams).month).data);
  const money = (c: number) => formatMoney(c, workspace.currency);
  const query = `?month=${s.month}`;
  const empty = s.incomeCents === 0 && s.spendingCents === 0 && s.movedToSavingsCents === 0;

  const alerts: { text: string; href: string; action: string }[] = [];
  if (s.unsortedCount) alerts.push({ text: `${s.unsortedCount} expenses (${money(s.unsortedCents)}) are not marked as a need or a want.`, href: `/app/transactions${query}`, action: "Sort them" });
  for (const c of s.categories) {
    if (c.limitCents && c.spentCents > c.limitCents) alerts.push({ text: `${c.name} is ${money(c.spentCents - c.limitCents)} over its ${money(c.limitCents)} limit.`, href: `/app/plan${query}`, action: "Review limit" });
  }
  for (const p of planned) {
    if (p.dueDate < today) alerts.push({ text: `${p.name} was due ${formatDay(p.dueDate)}.`, href: "/app/plan", action: "Mark paid" });
    else if (monthOf(p.dueDate) === s.month) alerts.push({ text: `${p.name} (${money(p.amountCents)}) is due ${formatDay(p.dueDate)}.`, href: "/app/plan", action: "See bill" });
  }

  const tiles = [
    { label: s.savedCents < 0 ? "Overspent" : "Saved", value: money(Math.abs(s.savedCents)), detail: "Income minus spending", bad: s.savedCents < 0 },
    { label: "Income", value: money(s.incomeCents), detail: s.baselineIncomeCents === null ? "Money in this month" : `Lowest recent month ${money(s.baselineIncomeCents)}` },
    { label: "Spending", value: money(s.spendingCents), detail: "Needs, wants and unsorted" },
    { label: "You can still spend", value: money(Math.max(0, s.safeToSpendCents)), detail: s.safePerDayCents === null ? "After savings and planned bills" : `About ${money(s.safePerDayCents)} a day` },
  ];

  return (
    <div className="grid gap-5">
      <PageHead title="Overview" detail={`Where your money went in ${formatMonth(s.month)}`}><MonthNav month={s.month} /></PageHead>

      {empty ? (
        <section className="card py-14 text-center">
          <h2 className="text-lg font-semibold">Nothing recorded this month</h2>
          <p className="mt-1 mb-5 text-sm text-muted">Add your first income or expense, or bring in an Excel budget.</p>
          <Link className="btn-quiet" href="/app/import">Import a workbook</Link>
        </section>
      ) : (
        <section className="card p-0">
          <dl className="grid grid-cols-2 lg:grid-cols-4">
            {tiles.map((t) => (
              <div key={t.label} className="border-line p-5 even:border-l nth-[n+3]:border-t lg:not-first:border-l lg:nth-[n+3]:border-t-0">
                <dt className="flex items-center gap-2 text-sm text-muted">{t.bad && <span className="dot" style={{ background: "var(--danger)" }} />}{t.label}</dt>
                <dd className="mt-1 text-xl font-semibold tracking-tight wrap-anywhere sm:text-2xl">{t.value}</dd>
                <dd className="mt-1 text-xs text-muted">{t.detail}</dd>
              </div>
            ))}
          </dl>
          <div className="border-t border-line p-5">
            <MonthStrip income={s.incomeCents} needs={s.buckets[0].actualCents} wants={s.buckets[1].actualCents} savings={s.movedToSavingsCents} unsorted={s.unsortedCents} currency={workspace.currency} />
          </div>
        </section>
      )}

      {alerts.length > 0 && (
        <section className="card p-0">
          <h2 className="title border-b border-line px-5 py-3.5">Needs your attention</h2>
          <ul className="divide-y divide-line text-sm">
            {alerts.map((a) => (
              <li key={a.text} className="flex items-center justify-between gap-3 px-5 py-3">
                <span className="flex items-center gap-3"><span className="dot" style={{ background: "var(--danger)" }} />{a.text}</span>
                <Link className="btn-row shrink-0" href={a.href}>{a.action}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card">
          <h2 className="title">Against your targets</h2>
          <ul className="mt-5 grid gap-5 text-sm">
            {s.buckets.map((b) => {
              const scale = Math.max(b.actualCents, b.targetCents, 1);
              // Needs and wants are ceilings; savings is a goal, so passing it is good.
              const over = b.bucket !== "savings" && b.targetCents > 0 && b.actualCents > b.targetCents;
              return (
                <li key={b.bucket}>
                  <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <span className="flex items-center gap-2 font-medium">{BUCKET_LABEL[b.bucket]}{over && <span className="pill" style={{ "--c": "var(--danger)" } as React.CSSProperties}>Over</span>}</span>
                    <span className="tabular-nums"><span className="font-medium">{money(b.actualCents)}</span> <span className="text-muted">of {money(b.targetCents)}</span></span>
                  </div>
                  <div className="relative mt-2.5 h-2 rounded-full bg-subtle">
                    <div className="h-full rounded-full" style={{ width: `${(b.actualCents / scale) * 100}%`, background: `var(--${b.bucket})` }} />
                    {over && <div aria-hidden className="absolute -top-1 -bottom-1 w-0.5 bg-ink" style={{ left: `${(b.targetCents / scale) * 100}%`, boxShadow: "0 0 0 2px var(--surface)" }} />}
                  </div>
                  <p className="mt-1.5 text-xs text-muted">{b.shareOfIncome === null ? "No income recorded yet" : `${percent(b.shareOfIncome)} of income`}</p>
                </li>
              );
            })}
          </ul>
          {s.plannedSetAsideCents > 0 && <p className="mt-5 border-t border-line pt-4 text-sm text-muted">Put aside {money(s.plannedSetAsideCents)} this month for <Link className="text-ink underline underline-offset-4" href="/app/plan">planned bills</Link>.</p>}
        </section>
        <section className="card"><h2 className="title mb-4">Last six months</h2><Trend trend={s.trend} currency={workspace.currency} /></section>
      </div>
    </div>
  );
}
