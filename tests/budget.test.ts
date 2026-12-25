import { readFileSync } from "node:fs";
import readXlsxFile from "read-excel-file/node";
import { describe, expect, it } from "vitest";
import { monthlySetAside, summarize } from "@/lib/budget";
import { addMonthsToDate, todayIn } from "@/lib/dates";
import { demoRepository, seed } from "@/lib/data/demo";
import { parseWorkbook, withoutDuplicates, type SheetInput } from "@/lib/import-workbook";
import { parseMoney } from "@/lib/money";
import type { Planned, Transaction } from "@/lib/types";

const workspace = seed().workspace;
const tx = (t: Partial<Transaction>): Transaction => ({
  id: "x", type: "expense", date: "2026-11-01", description: "x", amountCents: 1000, bucket: "needs", categoryId: null, notes: null, ...t,
});
const planned = (p: Partial<Planned> = {}): Planned => ({
  id: "p", name: "Insurance", amountCents: 12000, savedCents: 0, dueDate: "2027-02-10", bucket: "needs", repeatMonths: 12, ...p,
});
const run = (transactions: Transaction[], p: Planned[] = [], today = "2026-12-25") =>
  summarize({ month: "2026-11", today, workspace, transactions, categories: [], planned: p });

describe("a hand-made workbook", async () => {
  const sheets = (await readXlsxFile(readFileSync("tests/fixtures/budget-sample.xlsx"))) as SheetInput[];
  const parsed = parseWorkbook(sheets);

  it("reads every row and matches the sheet's own totals", () => {
    expect(parsed.skipped).toEqual([]);
    expect(parsed.transactions).toHaveLength(16);
    const s = run(parsed.transactions.map((t, i) => ({ ...t, id: String(i) })));
    expect(s.incomeCents).toBe(4000);
    expect(s.spendingCents).toBe(28000);
    expect(s.buckets.map((b) => b.actualCents)).toEqual([20000, 8000, 0]);
    expect(s.savedCents).toBe(-24000);
    expect(parsed.transactions[0].date).toBe("2026-11-01");
  });
  it("reports the typed-in Saved figure", () => {
    expect(parsed.mismatches).toEqual(['November: "Saved" says 20, but income minus expenses is -240.']);
  });
  it("adds nothing the second time", () => {
    expect(withoutDuplicates(parsed.transactions, parsed.transactions)).toEqual({ fresh: [], duplicates: 16 });
  });
});

describe("the downloadable template", async () => {
  const [sheet] = (await readXlsxFile(readFileSync("public/pocket-budget-template.xlsx"))) as SheetInput[];
  it("is empty until someone fills it in", () => {
    expect(parseWorkbook([sheet])).toEqual({ transactions: [], skipped: [], mismatches: [] });
  });
  it("imports once filled in", () => {
    const header = sheet.data.findIndex((r) => r[0] === "Date");
    const row = [new Date("2026-11-01"), "Salary", 100, null, new Date("2026-11-02"), "Rent", 40.5, "Needs"];
    const { transactions, skipped } = parseWorkbook([{ sheet: sheet.sheet, data: [...sheet.data.slice(0, header + 1), row] }]);
    expect(skipped).toEqual([]);
    expect(transactions).toMatchObject([
      { type: "income", description: "Salary", amountCents: 10000, bucket: null },
      { type: "expense", description: "Rent", amountCents: 4050, bucket: "needs" },
    ]);
  });
});

describe("workbook problems", () => {
  const head = [["EXPENSE", null, null, null], ["Date", "Description", "Value", "Notes"]];
  it("reports unreadable rows and stale totals", () => {
    const r = parseWorkbook([{ sheet: "S", data: [...head,
      [new Date("2026-11-01"), "Tea", 1.15, "Work"], [null, "No date", 5, null], [new Date("2026-11-02"), "Refund", -5, null],
      ["Total", null, 99, null]] }]);
    expect(r.transactions).toHaveLength(1);
    expect(r.transactions[0]).toMatchObject({ amountCents: 115, bucket: null, notes: "Work" });
    expect(r.skipped).toHaveLength(2);
    expect(r.mismatches[0]).toContain("total says 99");
  });
  it("keeps a second identical purchase", () => {
    const t = tx({});
    expect(withoutDuplicates([t, t], [t]).fresh).toHaveLength(1);
  });
});

describe("summary", () => {
  it("does not count moved savings as spending", () => {
    const s = run([tx({ type: "income", bucket: null, amountCents: 10000 }), tx({ amountCents: 4000 }), tx({ bucket: "savings", amountCents: 1000 })]);
    expect(s).toMatchObject({ spendingCents: 4000, savedCents: 6000, movedToSavingsCents: 1000, leftCents: 5000 });
  });
  it("reserves for planned bills once", () => {
    const base = [tx({ type: "income", bucket: null, amountCents: 10000 })];
    expect(run(base, [planned()]).safeToSpendCents).toBe(7000);
    expect(run([...base, tx({ bucket: "savings", amountCents: 3000 })], [planned()]).safeToSpendCents).toBe(7000);
  });
  it("counts unsorted spending and handles no income", () => {
    const s = run([tx({ bucket: null })]);
    expect(s).toMatchObject({ unsortedCents: 1000, unsortedCount: 1, spendingCents: 1000 });
    expect(s.buckets[0].shareOfIncome).toBeNull();
  });
  it("uses the lowest earlier income as the baseline", () => {
    const inc = (date: string, amountCents: number) => tx({ type: "income", bucket: null, date, amountCents });
    expect(run([inc("2026-11-01", 100)]).baselineIncomeCents).toBeNull();
    expect(run([inc("2026-08-01", 700), inc("2026-09-01", 500), inc("2026-11-01", 100)]).baselineIncomeCents).toBe(500);
  });
  it("gives a daily figure only for the current month", () => {
    const t = [tx({ type: "income", bucket: null, amountCents: 10000 })];
    expect(run(t).safePerDayCents).toBeNull();
    expect(run(t, [], "2026-11-21").safePerDayCents).toBe(1000);
  });
});

describe("dates, money and set-asides", () => {
  it("spreads a bill, and asks for all of it when overdue", () => {
    expect(monthlySetAside(planned(), "2026-11")).toBe(3000);
    expect(monthlySetAside(planned({ dueDate: "2026-01-01", savedCents: 2000 }), "2026-11")).toBe(10000);
    expect(monthlySetAside(planned({ savedCents: 99999 }), "2026-11")).toBe(0);
  });
  it("clamps month ends", () => expect(addMonthsToDate("2027-01-31", 1)).toBe("2027-02-28"));
  it("uses the workspace's own day", () =>
    expect(todayIn("Asia/Colombo", new Date("2026-11-30T20:00:00Z"))).toBe("2026-12-01"));
  it("parses typed money without rounding surprises", () => {
    expect(parseMoney("1,250.5")).toBe(125050);
    expect(parseMoney("0.29")).toBe(29);
    for (const bad of ["", "-5", "1.234", "abc", "1,2"]) expect(parseMoney(bad)).toBeNull();
  });
});

it("demo data can pay a planned bill", async () => {
  const repo = demoRepository(seed());
  const [bill] = await repo.listPlanned();
  expect(await repo.payPlanned(bill.id, { date: "2027-05-14", amountCents: 24000 })).toBe(true);
  expect((await repo.listPlanned())[0]).toMatchObject({ dueDate: "2028-05-15", savedCents: 0 });
});
