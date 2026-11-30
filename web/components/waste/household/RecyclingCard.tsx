"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Recycle } from "lucide-react";
import { Co2Text } from "@/components/Co2Text";
import { formatKg, formatKobo, loadHouseholdWaste, type HouseholdWaste } from "@/lib/waste";
import { GradeChange } from "./parts";

/** The recycling summary on the household home. It stays out of the way if recycling can't be loaded. */
export function RecyclingCard() {
  const [state, setState] = useState<{ waste: HouseholdWaste; live: boolean } | null>(null);

  useEffect(() => {
    loadHouseholdWaste().then((r) => setState({ waste: r.data, live: r.live })).catch(() => undefined);
  }, []);

  if (!state) return null;
  const { waste, live } = state;
  return (
    <Link href="/app/household/recycling/" className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5 transition hover:border-leaf sm:flex-row sm:items-center">
      <div className="flex items-center gap-4">
        <GradeChange before={waste.grade_before} after={waste.grade} size={52} />
        <div>
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-body"><Recycle size={15} className="text-leaf" /> Recycling{!live && " · sample data"}</p>
          <p className="text-[16px] font-semibold tracking-tight">Waste Climate Grade {waste.grade}</p>
        </div>
      </div>
      <dl className="grid flex-1 grid-cols-3 gap-3 text-sm sm:px-4">
        <div><dt className="text-xs text-body">Earned</dt><dd className="font-semibold">{formatKobo(waste.earned_kobo)}</dd></div>
        <div><dt className="text-xs text-body">Recycled</dt><dd className="font-semibold">{formatKg(waste.verified_kg)}</dd></div>
        <div><dt className="text-xs text-body">Avoided</dt><dd className="font-semibold"><Co2Text text={`${waste.co2e_avoided_kg.toLocaleString("en-NG", { maximumFractionDigits: 1 })} kg CO₂e`} /></dd></div>
      </dl>
      <span className="inline-flex items-center gap-1 text-[13px] font-medium text-leaf">Request a pickup <ArrowRight size={14} /></span>
    </Link>
  );
}
