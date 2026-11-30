"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Camera, LineChart, Package, Wallet } from "lucide-react";
import { Co2Text } from "@/components/Co2Text";
import { co2e, fetchImpact, kilos, naira, type Impact } from "@/lib/waste-market";

const steps = [
  { icon: Camera, title: "Sort, weigh, photograph", text: "A household sorts into seven classes. The collector weighs each bag and takes a photo. The scale sets the weight; AI only checks the sorting." },
  { icon: Wallet, title: "Paid per kilo", text: "Once fraud checks pass, the household is paid into an Access Bank wallet and gets a waste climate grade from A to G." },
  { icon: LineChart, title: "A credit history", text: "Every verified pickup adds to a Green Credit Score. Lenders see collectors who recycle reliably but have no bank record." },
  { icon: Package, title: "Traceable lots for producers", text: "Verified material is grouped into recovery lots. Producers buy them to show recovery under NESREA's producer responsibility rules." },
];

/** The recycling stream on the landing page, with live pilot totals when the API is reachable. */
export function RecyclingSection() {
  const [impact, setImpact] = useState<Impact | null>(null);
  useEffect(() => {
    fetchImpact().then((r) => setImpact(r.data)).catch(() => undefined);
  }, []);

  const figures = impact
    ? [
        { value: kilos(impact.verified_kg), label: "Verified and weighed" },
        { value: co2e(impact.co2e_avoided_kg), label: "CO₂e avoided (estimate)" },
        { value: naira(impact.paid_kobo), label: "Paid to households" },
        { value: String(impact.lots_sold), label: "Recovery lots sold" },
      ]
    : [];

  return (
    <section id="recycling" aria-labelledby="recycling-title" className="scroll-mt-20 bg-gradient-to-b from-[#f6f9f5] to-white py-12 lg:py-16">
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-leaf">How it works</p>
        <h2 id="recycling-title" className="mt-3 max-w-[820px] text-[30px] font-semibold leading-tight tracking-[-0.03em] sm:text-[36px]">
          One bag, weighed once, does <span className="text-forest">four jobs</span>
        </h2>
        <p className="mt-3 max-w-[680px] text-[16px] leading-[1.55] text-body">
          The household gets paid. The collector builds a record. The bank sees someone it could not see before. The producer gets proof of recovery.
        </p>

        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-xl bg-mint p-5">
              <Icon size={28} strokeWidth={1.9} className="text-forest" aria-hidden />
              <h3 className="mt-3 text-[17px] font-semibold tracking-tight">{title}</h3>
              <p className="mt-1.5 text-[14px] leading-[1.45] text-body">{text}</p>
            </li>
          ))}
        </ol>

        {figures.length > 0 && (
          <div className="mt-6 rounded-xl border border-line p-5">
            <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
              {figures.map((f) => (
                <div key={f.label}>
                  <p className="text-[26px] font-semibold tracking-tight text-forest"><Co2Text text={f.value} /></p>
                  <p className="mt-0.5 text-sm text-body"><Co2Text text={f.label} /></p>
                </div>
              ))}
            </div>
            <p className="mt-4 inline-block rounded-md bg-[#faeeda] px-2.5 py-1 text-[12.5px] font-medium text-[#633806]">Synthetic pilot data. Prices and loan terms are illustrative.</p>
          </div>
        )}
        {figures.length === 0 && <p className="mt-6 inline-block rounded-md bg-[#faeeda] px-2.5 py-1 text-[12.5px] font-medium text-[#633806]">Synthetic pilot data. Prices and loan terms are illustrative.</p>}

        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-[15px] font-medium">
          <Link href="/insights/" className="inline-flex items-center gap-1.5 text-forest hover:underline">Who gets formal credit? See the Findex 2025 model <ArrowRight size={16} /></Link>
          <Link href="/lots/" className="inline-flex items-center gap-1.5 text-forest hover:underline">Verify a recovery lot <ArrowRight size={16} /></Link>
        </div>
        <p className="mt-4 max-w-[680px] text-[12.5px] text-muted">
          <Co2Text text="A waste grade reports CO₂e avoided, worked out from IPCC factors. It is not a carbon or plastic credit; those need registration and an audit first." />
        </p>
      </div>
    </section>
  );
}
