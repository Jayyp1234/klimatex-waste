"use client";

import { useEffect, useState } from "react";
import { Co2Text } from "@/components/Co2Text";
import { fetchImpact, type Impact } from "@/lib/waste-market";

const whole = (n: number) => Math.round(n).toLocaleString("en-NG");

/** Pilot totals from the API. Synthetic, and labelled so. */
export function ProofStrip() {
  const [state, setState] = useState<{ impact: Impact; live: boolean } | null>(null);
  useEffect(() => {
    fetchImpact().then((r) => setState({ impact: r.data, live: r.live })).catch(() => undefined);
  }, []);
  const i = state?.impact;
  const figures: [string, string, string][] = [
    [i ? whole(i.verified_kg) : "–", "kg", "weighed and verified"],
    [i ? (i.co2e_avoided_kg >= 1000 ? (i.co2e_avoided_kg / 1000).toFixed(2) : whole(i.co2e_avoided_kg)) : "–", i && i.co2e_avoided_kg >= 1000 ? "tCO₂e" : "kg CO₂e", "CO₂e avoided (estimate)"],
    [i ? `₦${whole(i.paid_kobo / 100)}` : "–", "", "paid to households"],
    [i ? String(i.households) : "–", "", "households sorting"],
  ];
  return (
    <section aria-label="Pilot figures" className="border-y border-line">
      <div className="mx-auto max-w-[1200px] px-4 py-7 sm:px-6">
        <dl className="grid grid-cols-2 gap-y-6 lg:grid-cols-4 lg:divide-x lg:divide-line">
          {figures.map(([value, unit, label]) => (
            <div key={label} className="lg:px-8 lg:first:pl-0">
              <dd className="text-[32px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-ink">{value}{unit && <span className="ml-1 text-[14px] font-medium tracking-normal text-body"><Co2Text text={unit} /></span>}</dd>
              <dt className="mt-2 text-[13.5px] text-body"><Co2Text text={label} /></dt>
            </div>
          ))}
        </dl>
        <p className="mt-5 text-[12.5px] text-muted">Synthetic pilot data{state && !state.live ? " (sample figures; the API can't be reached)" : ""}. Prices and loan terms are illustrative. CO₂e avoided is an estimate from IPCC factors, not a carbon or plastic credit.</p>
      </div>
    </section>
  );
}
