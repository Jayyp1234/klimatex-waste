import type { Metadata } from "next";
import { LotVerify } from "@/components/waste/public/LotVerify";
import { PublicFrame } from "@/components/waste/public/PublicFrame";

export const metadata: Metadata = {
  title: "Verify a recovery lot | KlimateX Waste",
  description: "Check any recovery lot: what was collected, who collected it and the ledger behind it.",
};

export default function LotsPage() {
  return (
    <PublicFrame footnote="Synthetic pilot data. Prices are illustrative. CO2e avoided is an estimate from IPCC factors, not a carbon or plastic credit.">
      <h1 className="mt-4 text-[34px] font-semibold leading-tight tracking-[-0.025em] sm:text-[42px]">Verify a recovery lot</h1>
      <p className="mt-2 max-w-[640px] text-[16px] text-body">
        A recovery lot is recycled material from weighed pickups, sold once to one producer. Enter the serial from a certificate to see what is inside and the ledger that backs it.
      </p>
      <LotVerify />
    </PublicFrame>
  );
}
