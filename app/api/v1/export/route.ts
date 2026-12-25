import { route } from "@/lib/api";

/** Quotes a CSV cell and stops spreadsheets from running text such as "=1+1" as a formula. */
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;

export const GET = route(async ({ repo }) => {
  const [rows, categories] = await Promise.all([
    repo.listTransactions({ from: "0001-01-01", to: "9999-12-31" }), repo.listCategories(),
  ]);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const lines = rows.map((t) => [
    t.date, t.type, cell(t.description), (t.amountCents / 100).toFixed(2), t.bucket ?? "",
    cell(names.get(t.categoryId ?? "") ?? ""), cell(t.notes ?? ""),
  ].join(","));
  return new Response("\uFEFF" + ["Date,Type,Description,Amount,Bucket,Category,Notes", ...lines].join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="transactions.csv"',
      "Cache-Control": "private, no-store",
    },
  });
});
