import type { Bucket, Cents, TransactionInput } from "./types";
import { MAX_CENTS } from "./money";

type Cell = string | number | boolean | Date | null | undefined;
export interface SheetInput { sheet: string; data: Cell[][] }
export interface ParsedWorkbook {
  transactions: TransactionInput[];
  /** Rows that could not be read and will not be imported. */
  skipped: string[];
  /** Figures in the workbook that disagree with its own rows. */
  mismatches: string[];
}

const text = (c: Cell) => (typeof c === "string" ? c.trim() : "");
const cents = (n: number): Cents => Math.round(n * 100);

function toBucket(note: string): Bucket | null {
  if (/^needs?$/i.test(note)) return "needs";
  if (/^wants?$/i.test(note)) return "wants";
  if (/^savings?$/i.test(note)) return "savings";
  return null;
}

function toDate(c: Cell): string | null {
  if (c instanceof Date && !Number.isNaN(c.getTime())) return c.toISOString().slice(0, 10);
  const s = text(c);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : null;
}

/**
 * Reads "Date | Description | Value [| Notes]" blocks wherever they sit on a sheet.
 * A block is income or expense according to the heading just above it.
 */
export function parseWorkbook(sheets: SheetInput[]): ParsedWorkbook {
  const out: ParsedWorkbook = { transactions: [], skipped: [], mismatches: [] };

  for (const { sheet, data } of sheets) {
    let income = 0;
    let expenses = 0;
    let blocks = 0;

    data.forEach((row, r) => row.forEach((cell, c) => {
      if (!/^date$/i.test(text(cell))) return;
      if (!/^(description|details|item)$/i.test(text(row[c + 1]))) return;
      if (!/^(value|amount)$/i.test(text(row[c + 2]))) return;
      blocks++;
      const hasNotes = /^(notes?|type|category)$/i.test(text(row[c + 3]));
      const type = /income/i.test(text(data[r - 1]?.[c])) ? "income" : "expense";
      let blockTotal = 0;

      for (let i = r + 1; i < data.length; i++) {
        const [d, desc, value] = [data[i][c], data[i][c + 1], data[i][c + 2]];
        const where = `${sheet}, row ${i + 1}`;
        if (/^total$/i.test(text(d))) {
          if (typeof value === "number" && cents(value) !== blockTotal) {
            out.mismatches.push(`${sheet}: the ${type} total says ${value}, but its rows add up to ${blockTotal / 100}.`);
          }
          break;
        }
        const name = typeof desc === "number" ? String(desc) : text(desc);
        if (d == null && !name && value == null) continue;
        const date = toDate(d);
        const amount = typeof value === "number" ? cents(value) : null;
        if (!date || !name || amount === null || amount <= 0 || amount > MAX_CENTS) {
          const why = !date ? "no valid date" : !name ? "no description" : "the value is not a positive number";
          out.skipped.push(`${where}: ${why}.`);
          continue;
        }
        const note = hasNotes ? text(data[i][c + 3]) : "";
        const bucket = type === "expense" ? toBucket(note) : null;
        blockTotal += amount;
        out.transactions.push({
          type, date, description: name.slice(0, 200), amountCents: amount, bucket,
          categoryId: null, notes: note && !bucket ? note.slice(0, 500) : null,
        });
      }
      if (type === "income") income += blockTotal;
      else expenses += blockTotal;
    }));

    if (!blocks) continue;
    data.forEach((row) => row.forEach((cell, c) => {
      const value = row[c + 1];
      if (/^(saved|savings|balance)$/i.test(text(cell)) && typeof value === "number" && cents(value) !== income - expenses) {
        out.mismatches.push(
          `${sheet}: "${text(cell)}" says ${value}, but income minus expenses is ${(income - expenses) / 100}.`,
        );
      }
    }));
  }
  return out;
}

const key = (t: TransactionInput) =>
  [t.type, t.date, t.amountCents, t.description.trim().toLowerCase()].join("|");

/** Drops rows already recorded. Counts copies, so two genuine identical purchases both survive. */
export function withoutDuplicates(incoming: TransactionInput[], existing: TransactionInput[]) {
  const seen = new Map<string, number>();
  for (const t of existing) seen.set(key(t), (seen.get(key(t)) ?? 0) + 1);
  const fresh = incoming.filter((t) => {
    const n = seen.get(key(t)) ?? 0;
    if (n > 0) seen.set(key(t), n - 1);
    return n === 0;
  });
  return { fresh, duplicates: incoming.length - fresh.length };
}
