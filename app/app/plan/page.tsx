import type { Metadata } from "next";
import { MonthNav } from "@/components/nav";
import { PageHead } from "@/components/page-head";
import { Planner } from "@/components/planner";
import { monthlySetAside } from "@/lib/budget";
import { getPageContext } from "@/lib/context";
import { loadSummary } from "@/lib/load";
import { monthSchema } from "@/lib/validation";

export const metadata: Metadata = { title: "Plan" };

export default async function PlanPage({ searchParams }: PageProps<"/app/plan">) {
  const { repo } = await getPageContext();
  const { summary, planned, workspace, today } = await loadSummary(repo, monthSchema.safeParse((await searchParams).month).data);
  return (
    <div className="grid gap-6">
      <PageHead title="Plan" detail="Bills ahead and limits for each category"><MonthNav month={summary.month} /></PageHead>
      <Planner categories={summary.categories} currency={workspace.currency} today={today}
        planned={planned.map((p) => ({ ...p, setAsideCents: monthlySetAside(p, summary.month) }))} />
    </div>
  );
}
