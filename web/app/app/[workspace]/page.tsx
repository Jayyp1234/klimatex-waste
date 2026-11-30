import type { Metadata } from "next";
import { AppShell } from "@/components/app/AppShell";
import { AdminLots } from "@/components/workspace/AdminLots";
import { WasteImpactStrip } from "@/components/workspace/WasteImpactStrip";
import { CollectorWorkspace } from "@/components/waste/collector/CollectorWorkspace";
import { GreenCredit } from "@/components/waste/lender/GreenCredit";
import { roles, workspaces, type ProductRole } from "@/lib/workspaces";

export const dynamicParams = false;

export function generateStaticParams() {
  // The household has its own pages at /app/household; producers use /app/marketplace.
  return roles.filter((role) => role !== "household" && role !== "buyer").map((workspace) => ({ workspace }));
}

export async function generateMetadata({ params }: PageProps<"/app/[workspace]">): Promise<Metadata> {
  const { workspace } = await params;
  return { title: `${workspaces[workspace as ProductRole].title} | KlimateX Waste` };
}

export default async function WorkspacePage({ params }: PageProps<"/app/[workspace]">) {
  const { workspace } = await params;
  const role = workspace as ProductRole;
  return (
    <AppShell role={role}>
      {role === "admin" ? (
        <div className="space-y-10">
          <WasteImpactStrip />
          <AdminLots />
        </div>
      ) : role === "lender" ? (
        <GreenCredit />
      ) : (
        <CollectorWorkspace />
      )}
    </AppShell>
  );
}
