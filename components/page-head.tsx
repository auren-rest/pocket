export function PageHead({ title, detail, children }: { title: string; detail?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold">{title}</h1>{detail && <p className="mt-1 text-sm text-muted">{detail}</p>}</div>
      {children}
    </div>
  );
}
