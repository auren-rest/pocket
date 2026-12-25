import type { Metadata } from "next";
import { MonthNav } from "@/components/nav";
import { PageHead } from "@/components/page-head";
import { Transactions, type Memory } from "@/components/transactions";
import { getPageContext } from "@/lib/context";
import { addMonths, monthEnd, monthOf, monthStart, todayIn, formatMonth } from "@/lib/dates";
import { monthSchema } from "@/lib/validation";

export const metadata: Metadata = { title: "Transactions" };

export default async function TransactionsPage({ searchParams }: PageProps<"/app/transactions">) {
  const { repo } = await getPageContext();
  const workspace = await repo.getWorkspace();
  const today = todayIn(workspace.timezone);
  const params = await searchParams;
  const month = monthSchema.safeParse(params.month).data ?? monthOf(today);
  const [recent, categories] = await Promise.all([
    repo.listTransactions({ from: monthStart(addMonths(month, -5)), to: monthEnd(month) }), repo.listCategories(),
  ]);
  const memory: Memory = {};
  for (const t of recent) {
    if (t.type === "expense" && (t.bucket || t.categoryId)) memory[t.description.toLowerCase()] ??= { bucket: t.bucket, categoryId: t.categoryId };
  }
  const rows = recent.filter((t) => monthOf(t.date) === month);
  return (
    <div className="grid gap-6">
      <PageHead title="Transactions" detail={`${rows.length} in ${formatMonth(month)}`}><MonthNav month={month} /></PageHead>
      <Transactions rows={rows} categories={categories} memory={memory} month={month} isNew={params.new === "1"}
        defaultDate={monthOf(today) === month ? today : monthStart(month)} currency={workspace.currency} />
    </div>
  );
}
