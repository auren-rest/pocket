"use client";
import { Search, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDay } from "@/lib/dates";
import { centsToInput, formatMoney, parseMoney } from "@/lib/money";
import { BUCKET_LABEL, BUCKETS, type Bucket, type Category, type Transaction, type TransactionInput, type TransactionType } from "@/lib/types";
import { BUCKET_OPTIONS, BucketPill, ErrorNote, Modal, ModalForm, Row, Segmented, tint } from "./ui";
import { useSave } from "./use-save";

/** How each description was sorted last time, keyed by lower-case description. */
export type Memory = Record<string, { bucket: Bucket | null; categoryId: string | null }>;

function TransactionForm({ initial, defaultDate, categories, memory, onSaved }: {
  initial?: Transaction; defaultDate: string; categories: Category[]; memory: Memory; onSaved: (date: string) => void;
}) {
  const { save, busy, error, setError } = useSave();
  const [type, setType] = useState<TransactionType>(initial?.type ?? "expense");
  const [date, setDate] = useState(initial?.date ?? defaultDate);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [amount, setAmount] = useState(initial ? centsToInput(initial.amountCents) : "");
  const [bucket, setBucket] = useState<Bucket | "">(initial?.bucket ?? "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const [recalled, setRecalled] = useState(false);
  const expense = type === "expense";

  function recall() {
    const known = memory[description.trim().toLowerCase()];
    if (!known || bucket || categoryId) return;
    setBucket(known.bucket ?? "");
    setCategoryId(known.categoryId ?? "");
    setRecalled(true);
  }
  function chooseCategory(id: string) {
    setCategoryId(id);
    const c = categories.find((x) => x.id === id);
    if (c && !bucket) setBucket(c.bucket);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const amountCents = parseMoney(amount);
    if (!amountCents) return setError("Enter an amount above zero, such as 1250.50.");
    const body: TransactionInput = {
      type, date, description, amountCents, notes: initial?.notes ?? null,
      bucket: expense && bucket ? bucket : null, categoryId: expense && categoryId ? categoryId : null,
    };
    if (await save(initial ? "PUT" : "POST", initial ? `transactions/${initial.id}` : "transactions", body)) onSaved(date);
  }

  return (
    <ModalForm onSubmit={submit} busy={busy} error={error} submit={initial ? "Save changes" : `Add ${type}`}
      hint={recalled && expense ? "Sorted the same way as last time" : undefined}>
      <div className="row"><span>Type</span>
        <div><Segmented label="Type" name="type" value={type} onChange={(v) => setType(v as TransactionType)} options={[{ value: "expense", label: "Expense" }, { value: "income", label: "Income" }]} /></div>
      </div>
      <Row label="Description"><input className="input" required maxLength={200} list="known-descriptions" placeholder={expense ? "What did you pay for?" : "Where did it come from?"} value={description} onChange={(e) => setDescription(e.target.value)} onBlur={recall} /></Row>
      <Row label="Amount"><input className="input" required inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} /></Row>
      <Row label="Date"><input className="input" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Row>
      {expense && <>
        <Row label="Category">
          <select className="input" value={categoryId} onChange={(e) => chooseCategory(e.target.value)}>
            <option value="">No category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Row>
        <div className="row"><span>Need or want</span>
          <div className="min-w-0"><Segmented label="Need or want" name="bucket" value={bucket} onChange={(v) => setBucket(v as Bucket | "")} options={[...BUCKET_OPTIONS, { value: "", label: "Later" }]} /></div>
        </div>
      </>}
      <datalist id="known-descriptions">{Object.keys(memory).map((d) => <option key={d} value={d} />)}</datalist>
    </ModalForm>
  );
}

const FILTERS = [
  { value: "all", label: "All" }, { value: "income", label: "Income" },
  ...BUCKETS.map((b) => ({ value: b as string, label: BUCKET_LABEL[b] })), { value: "unsorted", label: "Unsorted" },
];

export function Transactions({ rows, categories, memory, defaultDate, currency, month, isNew }: {
  rows: Transaction[]; categories: Category[]; memory: Memory; defaultDate: string; currency: string; month: string; isNew: boolean;
}) {
  const router = useRouter();
  const { save, busy, error } = useSave();
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const shown = rows.filter((t) =>
    (filter === "all" || (filter === "income" ? t.type === "income" : t.type === "expense" && (t.bucket ?? "unsorted") === filter)) &&
    t.description.toLowerCase().includes(query.trim().toLowerCase()));
  const form = { defaultDate, categories, memory };
  const show = (m: string) => router.replace(`/app/transactions?month=${m}`);

  async function remove(t: Transaction) {
    if (confirm(`Delete "${t.description}" (${formatMoney(t.amountCents, currency)})? This cannot be undone.`)) {
      await save("DELETE", `transactions/${t.id}`);
    }
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Show" name="filter" options={FILTERS} value={filter} onChange={setFilter} />
        <label className="relative w-full sm:w-72">
          <Search size={16} aria-hidden className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
          <input className="input pl-10" type="search" aria-label="Search descriptions" placeholder="Search descriptions" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <section className="card overflow-x-auto p-0">
        {shown.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted">{rows.length ? "Nothing matches that filter." : "No transactions this month yet. Add one with New transaction, or import your workbook."}</p>
        ) : (
          <table className="table">
            <thead><tr><th>Description</th><th>Type</th><th>Date</th><th className="num">Amount</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {shown.map((t) => (
                <tr key={t.id}>
                  <td className="min-w-44">
                    <span className="font-medium">{t.description}</span>
                    <span className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                      {t.type === "expense" && <span className="dot size-1.5" style={tint(t.bucket ?? "unsorted")} />}
                      {t.type === "income" ? "Money in" : t.categoryId ? names.get(t.categoryId) : "No category"}{t.notes && ` · ${t.notes}`}
                    </span>
                  </td>
                  <td>{t.type === "income" ? <span className="pill" style={{ "--c": "var(--ink)" } as React.CSSProperties}>Income</span> : <BucketPill bucket={t.bucket} />}</td>
                  <td className="whitespace-nowrap text-muted">{formatDay(t.date)}</td>
                  <td className="num font-medium">{t.type === "income" ? "+" : ""}{formatMoney(t.amountCents, currency)}</td>
                  <td>
                    <span className="flex items-center justify-end gap-1.5">
                      <button className="btn-row" onClick={() => setEditing(t)} aria-label={`Edit ${t.description}`}>Edit</button>
                      <button className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-danger" disabled={busy} onClick={() => remove(t)} aria-label={`Delete ${t.description}`}><Trash2 size={15} /></button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {isNew && (
        <Modal title="New transaction" detail="Say what it was and how much. The rest can wait." onClose={() => show(month)}>
          <TransactionForm {...form} onSaved={(date) => show(date.slice(0, 7))} />
        </Modal>
      )}
      {editing && (
        <Modal title="Edit transaction" onClose={() => setEditing(null)}>
          <TransactionForm initial={editing} {...form} onSaved={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
