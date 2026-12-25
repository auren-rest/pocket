"use client";
import { X } from "lucide-react";
import { createContext, useContext, useEffect, useRef } from "react";
import { BUCKET_LABEL, type Bucket } from "@/lib/types";

export const ErrorNote = ({ children }: { children: React.ReactNode }) =>
  children ? <p role="alert" className="note">{children}</p> : null;

export const tint = (name: string) => ({ "--c": `var(--${name})` }) as React.CSSProperties;

export const BucketPill = ({ bucket }: { bucket: Bucket | null }) =>
  <span className="pill" style={tint(bucket ?? "unsorted")}>{bucket ? BUCKET_LABEL[bucket] : "Unsorted"}</span>;

const CloseContext = createContext<() => void>(() => {});

export function Modal({ title, detail, onClose, children }: { title: string; detail?: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    ref.current?.querySelector<HTMLInputElement>("form input:not([type=radio])")?.focus();
  }, []);
  const close = () => ref.current?.close();
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}>
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
        <div><h2 className="title">{title}</h2>{detail && <p className="mt-1 text-sm text-muted">{detail}</p>}</div>
        <button type="button" className="-mr-2 flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-subtle" onClick={close} aria-label="Close"><X size={17} /></button>
      </div>
      <CloseContext value={close}>{children}</CloseContext>
    </dialog>
  );
}

/** Body and footer of a pop-up form: fields above, a hint and the two buttons below. */
export function ModalForm({ onSubmit, submit, hint, busy, error, children }: {
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void; submit: string; hint?: string; busy: boolean; error: string | null; children: React.ReactNode;
}) {
  const close = useContext(CloseContext);
  return (
    <form onSubmit={onSubmit}>
      <div className="grid gap-5 px-5 py-5 sm:px-6">{children}<ErrorNote>{error}</ErrorNote></div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-subtle/50 px-5 py-4 sm:px-6">
        <span className="text-sm text-muted">{hint}</span>
        <span className="ml-auto flex gap-2">
          <button type="button" className="btn-text px-3 text-ink" onClick={close}>Cancel</button>
          <button className="btn" disabled={busy}>{submit}</button>
        </span>
      </div>
    </form>
  );
}

export const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="row"><span>{label}</span>{children}</label>;

export interface Option { value: string; label: string; dot?: string }

/** Radio buttons drawn as tabs. Use value + onChange, or defaultValue inside a form. */
export function Segmented({ label, name, options, value, defaultValue, onChange }: {
  label: string; name: string; options: Option[]; value?: string; defaultValue?: string; onChange?: (value: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="segmented">
      {options.map((o) => (
        <label key={o.value} className="relative cursor-pointer">
          <input type="radio" name={name} value={o.value} className="absolute inset-0 cursor-pointer opacity-0"
            {...(onChange ? { checked: value === o.value, onChange: () => onChange(o.value) } : { defaultChecked: defaultValue === o.value })} />
          {o.dot && <span className="dot" style={tint(o.dot)} />}{o.label}
        </label>
      ))}
    </div>
  );
}

export const BUCKET_OPTIONS: Option[] = (["needs", "wants", "savings"] as const).map((b) => ({ value: b, label: BUCKET_LABEL[b], dot: b }));
