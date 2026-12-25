"use client";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Summary } from "@/lib/budget";
import { formatDay } from "@/lib/dates";
import { centsToInput, formatMoney, parseMoney } from "@/lib/money";
import type { Bucket, Planned } from "@/lib/types";
import { BUCKET_OPTIONS, BucketPill, ErrorNote, Modal, ModalForm, Row, Segmented } from "./ui";
import { useSave } from "./use-save";

type CategoryRow = Summary["categories"][number];

const BucketField = ({ value }: { value?: Bucket }) => (
  <div className="row"><span>Need or want</span>
    <div className="min-w-0"><Segmented label="Need or want" name="bucket" defaultValue={value ?? "needs"} options={BUCKET_OPTIONS} /></div>
  </div>
);

function CategoryForm({ initial, onSaved }: { initial?: CategoryRow; onSaved: () => void }) {
  const { save, busy, error, setError } = useSave();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const limit = String(f.get("limit")).trim();
    const monthlyLimitCents = limit ? parseMoney(limit) : null;
    if (limit && !monthlyLimitCents) return setError("Enter a limit above zero, or leave it empty for no limit.");
    const body = { name: f.get("name"), bucket: f.get("bucket"), monthlyLimitCents };
    if (await save(initial ? "PUT" : "POST", initial ? `categories/${initial.id}` : "categories", body)) onSaved();
  }
  return (
    <ModalForm onSubmit={submit} busy={busy} error={error} submit="Save category">
      <Row label="Name"><input className="input" name="name" required maxLength={60} defaultValue={initial?.name} /></Row>
      <BucketField value={initial?.bucket} />
      <Row label="Monthly limit"><input className="input" name="limit" inputMode="decimal" placeholder="Leave empty for no limit" defaultValue={initial?.limitCents ? centsToInput(initial.limitCents) : ""} /></Row>
    </ModalForm>
  );
}

function PlannedForm({ initial, onSaved }: { initial?: Planned; onSaved: () => void }) {
  const { save, busy, error, setError } = useSave();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const amountCents = parseMoney(String(f.get("amount")));
    const savedCents = parseMoney(String(f.get("saved")) || "0");
    if (!amountCents || savedCents === null) return setError("Enter amounts such as 1250.50.");
    const body = {
      name: f.get("name"), amountCents, savedCents, dueDate: f.get("due"), bucket: f.get("bucket"),
      repeatMonths: Number(f.get("repeat")) || null,
    };
    if (await save(initial ? "PUT" : "POST", initial ? `planned/${initial.id}` : "planned", body)) onSaved();
  }
  const repeats = [...new Set([0, 1, 3, 6, 12, initial?.repeatMonths ?? 0])];
  return (
    <ModalForm onSubmit={submit} busy={busy} error={error} submit="Save bill">
      <Row label="Bill"><input className="input" name="name" required maxLength={200} placeholder="Insurance, school fees" defaultValue={initial?.name} /></Row>
      <Row label="Amount due"><input className="input" name="amount" required inputMode="decimal" placeholder="0.00" defaultValue={initial && centsToInput(initial.amountCents)} /></Row>
      <Row label="Put aside so far"><input className="input" name="saved" inputMode="decimal" defaultValue={centsToInput(initial?.savedCents ?? 0)} /></Row>
      <Row label="Due date"><input className="input" name="due" type="date" required defaultValue={initial?.dueDate} /></Row>
      <Row label="Repeats">
        <select className="input" name="repeat" defaultValue={initial?.repeatMonths ?? 0}>
          {repeats.map((n) => <option key={n} value={n}>{n === 0 ? "One time" : n === 1 ? "Every month" : n === 12 ? "Every year" : `Every ${n} months`}</option>)}
        </select>
      </Row>
      <BucketField value={initial?.bucket} />
    </ModalForm>
  );
}

function PayForm({ bill, today, onSaved }: { bill: Planned; today: string; onSaved: () => void }) {
  const { save, busy, error, setError } = useSave();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const amountCents = parseMoney(String(f.get("amount")));
    if (!amountCents) return setError("Enter an amount above zero.");
    if (await save("POST", `planned/${bill.id}/pay`, { date: f.get("date"), amountCents })) onSaved();
  }
  return (
    <ModalForm onSubmit={submit} busy={busy} error={error} submit="Record payment">
      <Row label="Amount paid"><input className="input" name="amount" required inputMode="decimal" defaultValue={centsToInput(bill.amountCents)} /></Row>
      <Row label="Date paid"><input className="input" name="date" type="date" required defaultValue={today} /></Row>
    </ModalForm>
  );
}

type Open = { kind: "category"; row?: CategoryRow } | { kind: "bill"; row?: Planned } | { kind: "pay"; row: Planned };

export function Planner({ categories, planned, currency, today }: {
  categories: CategoryRow[]; planned: (Planned & { setAsideCents: number })[]; currency: string; today: string;
}) {
  const { save, busy, error } = useSave();
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const money = (c: number) => formatMoney(c, currency);
  const remove = async (path: string, message: string) => { if (confirm(message)) await save("DELETE", path); };

  return (
    <div className="grid gap-8">
      <ErrorNote>{error}</ErrorNote>
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-semibold">Bills to plan for</h2><p className="text-sm text-muted">Spread big or yearly costs so they never land on one month.</p></div>
          <button className="btn-quiet" onClick={() => setOpen({ kind: "bill" })}><Plus size={16} aria-hidden />Add bill</button>
        </div>
        <div className="card overflow-x-auto p-0">
          {planned.length === 0 ? <p className="p-5 text-muted">No bills planned. Add insurance, school fees, or anything else that isn&apos;t monthly.</p> : (
            <table className="table">
              <thead><tr><th>Bill</th><th>Due</th><th className="num">Put aside</th><th className="num">This month</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{planned.map((p) => (
                <tr key={p.id}>
                  <td className="min-w-32 font-medium">{p.name}</td>
                  <td className="whitespace-nowrap">{formatDay(p.dueDate)} {p.dueDate.slice(0, 4)}{p.dueDate < today && <span className="pill ml-2" style={{ "--c": "var(--danger)" } as React.CSSProperties}>Overdue</span>}</td>
                  <td className="num">{money(p.savedCents)} of {money(p.amountCents)}</td>
                  <td className="num font-medium">{money(p.setAsideCents)}</td>
                  <td><span className="flex items-center justify-end gap-1.5">
                    <button className="btn-row" onClick={() => setOpen({ kind: "pay", row: p })} aria-label={`Mark ${p.name} paid`}>Mark paid</button>
                    <button className="btn-row" onClick={() => setOpen({ kind: "bill", row: p })} aria-label={`Edit ${p.name}`}>Edit</button>
                    <button className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-danger" disabled={busy} onClick={() => remove(`planned/${p.id}`, `Delete the bill "${p.name}"?`)} aria-label={`Delete ${p.name}`}><Trash2 size={15} /></button>
                  </span></td>
                </tr>))}
              </tbody>
            </table>
          )}
        </div>
      </section>
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-semibold">Categories and limits</h2><p className="text-sm text-muted">A limit is optional. The overview tells you when one is passed.</p></div>
          <button className="btn-quiet" onClick={() => setOpen({ kind: "category" })}><Plus size={16} aria-hidden />Add category</button>
        </div>
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Category</th><th>Type</th><th className="num">Spent this month</th><th className="num">Limit</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{categories.map((c) => (
              <tr key={c.id}>
                <td className="font-medium">{c.name}</td><td><BucketPill bucket={c.bucket} /></td>
                <td className="num">{money(c.spentCents)}</td>
                <td className="num">{c.limitCents ? money(c.limitCents) : <span className="text-muted">None</span>}</td>
                <td><span className="flex items-center justify-end gap-1.5">
                  <button className="btn-row" onClick={() => setOpen({ kind: "category", row: c })} aria-label={`Edit ${c.name}`}>Edit</button>
                  <button className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-danger" disabled={busy} onClick={() => remove(`categories/${c.id}`, `Delete "${c.name}"? Its transactions are kept.`)} aria-label={`Delete ${c.name}`}><Trash2 size={15} /></button>
                </span></td>
              </tr>))}
            </tbody>
          </table>
        </div>
      </section>
      {open?.kind === "category" && <Modal title={open.row ? "Edit category" : "Add category"} onClose={close}><CategoryForm initial={open.row} onSaved={close} /></Modal>}
      {open?.kind === "bill" && <Modal title={open.row ? "Edit bill" : "Add bill"} detail="We work out how much to put aside each month." onClose={close}><PlannedForm initial={open.row} onSaved={close} /></Modal>}
      {open?.kind === "pay" && <Modal title={`Pay ${open.row.name}`} detail={`Records the expense and ${open.row.repeatMonths ? "moves the bill to its next due date" : "removes the bill from your plan"}.`} onClose={close}><PayForm bill={open.row} today={today} onSaved={close} /></Modal>}
    </div>
  );
}
