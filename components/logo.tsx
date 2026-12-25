import Link from "next/link";
import { APP_NAME } from "@/lib/config";

export function Logo() {
  return (
    <Link href="/" className="inline-flex shrink-0 items-center gap-3">
      <svg aria-hidden viewBox="0 0 40 40" className="size-9">
        <rect width="40" height="40" rx="11" fill="var(--ink)" />
        <g fill="var(--on-ink)">
          <rect x="9" y="10" width="22" height="5" rx="2.5" /><rect x="9" y="17.5" width="15" height="5" rx="2.5" /><rect x="9" y="25" width="8" height="5" rx="2.5" opacity=".55" />
        </g>
      </svg>
      <span className="font-semibold">{APP_NAME}<span className="ml-1.5 hidden font-normal text-muted lg:inline">Budget</span></span>
    </Link>
  );
}
