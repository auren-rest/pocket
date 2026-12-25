import Link from "next/link";
import { Calculator } from "@/components/calculator";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

//test
const POINTS = [
  ["Savings you can trust", "Saved is always income minus spending. Nobody types it in, so a bad month looks like one."],
  ["Big bills, spread out", "Add insurance or school fees once and see how much to put aside each month until they are due."],
  ["Made for uneven pay", "When income changes month to month, plan on your lowest recent month, not your best."],
  ["Starts from your spreadsheet", "Bring in your Excel budget. Repeat imports skip what is already there, and you can export any time."],
];

export default function Home() {
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="shell flex items-center justify-between gap-3 py-3">
          <Logo />
          <div className="flex items-center gap-2"><ThemeToggle /><Link href="/app" className="btn-quiet">Open my budget</Link></div>
        </div>
      </header>
      <main className="shell pb-20">
        <div className="py-12 sm:py-16">
          <h1 className="max-w-2xl text-4xl font-semibold sm:text-6xl">See where the month went</h1>
          <p className="mt-4 max-w-xl text-lg text-muted">Put in your own numbers. The calculator is free, needs no account, and keeps what you type in your browser.</p>
        </div>
        <Calculator />
        <div className="mt-20 mb-6 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-2xl font-semibold">Keep it going every month</h2>
          <Link href="/signup" className="btn">Create an account</Link>
        </div>
        <dl className="card grid p-0 sm:grid-cols-2">
          {POINTS.map(([title, body]) => (
            <div key={title} className="border-line p-6 not-first:border-t sm:nth-2:border-t-0 sm:even:border-l"><dt className="font-medium">{title}</dt><dd className="mt-1.5 text-sm text-muted">{body}</dd></div>
          ))}
        </dl>
      </main>
    </>
  );
}
