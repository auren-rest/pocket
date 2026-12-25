"use client";
import { Download, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatDay, monthOf } from "@/lib/dates";
import { parseWorkbook, type ParsedWorkbook, type SheetInput } from "@/lib/import-workbook";
import { formatMoney } from "@/lib/money";
import { BucketPill, ErrorNote } from "./ui";
import { useSave } from "./use-save";

const MAX_FILE = 5 * 1024 * 1024;

export function Importer({ currency }: { currency: string }) {
  const { save, busy, error, setError } = useSave();
  const [parsed, setParsed] = useState<ParsedWorkbook | null>(null);
  const [result, setResult] = useState<{ imported: number; duplicates: number; month: string } | null>(null);

  async function read(file: File | undefined) {
    setParsed(null); setResult(null); setError(null);
    if (!file) return;
    if (file.size > MAX_FILE) return setError("That file is over 5 MB. Split the workbook and import it in parts.");
    try {
      const { default: readXlsxFile } = await import("read-excel-file/browser");
      const p = parseWorkbook((await readXlsxFile(file)) as SheetInput[]);
      if (!p.transactions.length) return setError("No rows found. If this is the template, add some rows and save it first. In your own workbook, each table needs Date, Description and Value next to each other in a header row.");
      setParsed(p);
    } catch {
      setError("That file could not be read. Save it as .xlsx and try again.");
    }
  }
  async function confirmImport() {
    if (!parsed) return;
    const res = await save<{ imported: number; duplicates: number }>("POST", "import", { transactions: parsed.transactions });
    if (!res?.data) return;
    const latest = parsed.transactions.map((t) => t.date).sort().at(-1)!;
    setResult({ ...res.data, month: monthOf(latest) });
    setParsed(null);
  }

  return (
    <div className="grid gap-5">
      <section className="card flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="title">Start with the template</h2>
          <p className="mt-1 text-sm text-muted">Fill in your income and expenses in Excel, save it, then upload it below. Totals are worked out for you.</p>
        </div>
        <a className="btn" href="/pocket-budget-template.xlsx" download><Download size={16} aria-hidden />Download template</a>
      </section>
      <label className="relative flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-field px-5 py-10 text-center hover:bg-subtle/60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink">
        <span className="btn-icon"><FileSpreadsheet size={18} /></span>
        <span className="font-medium">Upload your filled-in template</span>
        <span className="text-sm text-muted">Your own .xlsx works too, up to 5 MB, if its columns are named like the template. It is read in your browser, and nothing is saved until you confirm.</span>
        <input type="file" accept=".xlsx" aria-label="Excel workbook" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => read(e.target.files?.[0])} />
      </label>
      <ErrorNote>{error}</ErrorNote>
      {result && (
        <section className="card" role="status">
          <p><strong>{result.imported} rows imported.</strong> {result.duplicates > 0 && `${result.duplicates} were already recorded and left out.`}</p>
          <Link className="btn mt-3" href={`/app?month=${result.month}`}>See that month</Link>
        </section>
      )}
      {parsed && <>
        {parsed.mismatches.length > 0 && (
          <section className="card">
            <h2 className="title">Figures in the workbook that don&apos;t add up</h2>
            <ul className="mt-2 list-disc pl-5 text-sm">{parsed.mismatches.map((m) => <li key={m}>{m}</li>)}</ul>
            <p className="mt-2 text-sm text-muted">Totals are worked out from the rows here, so these are not carried over.</p>
          </section>
        )}
        {parsed.skipped.length > 0 && (
          <section className="card">
            <h2 className="title">Rows that will be left out ({parsed.skipped.length})</h2>
            <ul className="mt-2 list-disc pl-5 text-sm">{parsed.skipped.map((m) => <li key={m}>{m}</li>)}</ul>
          </section>
        )}
        <section className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Date</th><th>Description</th><th>Type</th><th className="num">Amount</th></tr></thead>
            <tbody>{parsed.transactions.map((t, i) => (
              <tr key={i}><td className="whitespace-nowrap">{formatDay(t.date)} {t.date.slice(0, 4)}</td><td className="font-medium">{t.description}</td>
                <td>{t.type === "income" ? <span className="pill" style={{ "--c": "var(--ink)" } as React.CSSProperties}>Income</span> : <BucketPill bucket={t.bucket} />}</td><td className="num">{formatMoney(t.amountCents, currency)}</td></tr>))}
            </tbody>
          </table>
        </section>
        <div><button className="btn" disabled={busy} onClick={confirmImport}>Import {parsed.transactions.length} rows</button></div>
      </>}
    </div>
  );
}
