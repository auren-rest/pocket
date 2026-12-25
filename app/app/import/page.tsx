import type { Metadata } from "next";
import { Importer } from "@/components/importer";
import { PageHead } from "@/components/page-head";
import { getPageContext } from "@/lib/context";

export const metadata: Metadata = { title: "Import and export" };

export default async function ImportPage() {
  const { currency } = await (await getPageContext()).repo.getWorkspace();
  return (
    <div className="grid gap-6">
      <PageHead title="Import and export" detail="Bring in an Excel budget, or take everything with you">
        <a className="btn-quiet" href="/api/v1/export" download>Export everything as CSV</a>
      </PageHead>
      <Importer currency={currency} />
    </div>
  );
}
