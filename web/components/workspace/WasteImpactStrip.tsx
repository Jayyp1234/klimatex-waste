"use client";

import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Co2Text } from "@/components/Co2Text";
import { buildLots, fetchImpact, type Impact } from "@/lib/waste-market";

const GRADE_COLOUR: Record<string, string> = { A: "#14683f", B: "#2f8f00", C: "#86b82b", D: "#cdb51f", E: "#e3a600", F: "#e07a1f", G: "#c2410c" };
const GRADES = ["A", "B", "C", "D", "E", "F", "G"];
const whole = (n: number) => Math.round(n).toLocaleString("en-NG");

/** Households by waste climate grade: one bar per grade, with the count and its share. */
export function GradeDistribution({ grades }: { grades: Record<string, number> }) {
  const total = Math.max(1, GRADES.reduce((s, g) => s + (grades[g] ?? 0), 0));
  const max = Math.max(1, ...GRADES.map((g) => grades[g] ?? 0));
  return (
    <ul className="space-y-1.5">
      {GRADES.map((g) => {
        const n = grades[g] ?? 0;
        return (
          <li key={g} className="grid grid-cols-[18px_minmax(0,1fr)_78px] items-center gap-3 text-[13px]">
            <span className="font-semibold">{g}</span>
            <span className="h-4 bg-[#f1f4f0]"><span className="block h-full" style={{ width: `${(n / max) * 100}%`, background: GRADE_COLOUR[g] }} /></span>
            <span className="text-right tabular-nums text-body"><strong className="text-ink">{n}</strong> · {Math.round((n / total) * 100)}%</span>
          </li>
        );
      })}
    </ul>
  );
}

function Figure({ value, unit, label, note }: { value: string; unit?: string; label: string; note: string }) {
  return (
    <div className="py-1 sm:px-6 sm:first:pl-0">
      <dt className="text-[12.5px] font-medium text-muted"><Co2Text text={label} /></dt>
      <dd className="mt-1 text-[30px] font-semibold leading-none tracking-[-0.02em] tabular-nums">{value}{unit && <span className="ml-1 text-[14px] font-medium tracking-normal text-body"><Co2Text text={unit} /></span>}</dd>
      <dd className="mt-1.5 text-[12.5px] text-body">{note}</dd>
    </div>
  );
}

/** Operations view of the recycling stream, with the monthly step that groups verified pickups into lots. */
export function WasteImpactStrip() {
  const [impact, setImpact] = useState<(Impact & { pickups?: number; lots_open?: number; params_version?: string }) | null>(null);
  const [live, setLive] = useState(true);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let stale = false;
    fetchImpact()
      .then((r) => {
        if (stale) return;
        setImpact(r.data);
        setLive(r.live);
      })
      .catch((e) => !stale && setNotice({ text: e instanceof ApiError ? e.message : "Recycling figures couldn't be loaded.", error: true }));
    return () => {
      stale = true;
    };
  }, [version]);

  const build = async () => {
    setBusy(true);
    setNotice(null);
    try {
      setNotice({ text: await buildLots(month, live) });
      window.dispatchEvent(new Event("klimatex:lots-built"));
      setVersion((v) => v + 1);
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : "The lots couldn't be built. Try again.", error: true });
    }
    setBusy(false);
  };

  const co2 = impact ? (impact.co2e_avoided_kg >= 1000 ? { value: (impact.co2e_avoided_kg / 1000).toFixed(2), unit: "tCO₂e" } : { value: whole(impact.co2e_avoided_kg), unit: "kg CO₂e" }) : null;

  return (
    <div id="recycling" className="scroll-mt-28">
      <p className="text-[12.5px] text-muted">Synthetic pilot data. Prices are illustrative.{!live && " The API can't be reached, so sample figures are shown."}{impact?.params_version ? ` Emission factors ${impact.params_version}.` : ""}</p>

      {!impact ? (
        !notice && <p className="mt-6 flex items-center gap-2 text-sm text-muted"><LoaderCircle size={16} className="animate-spin" /> Loading recycling figures…</p>
      ) : (
        <>
          <dl className="mt-5 grid grid-cols-2 gap-y-6 border-y border-line py-5 sm:grid-cols-4 sm:divide-x sm:divide-line">
            <Figure value={whole(impact.verified_kg)} unit="kg" label="Verified and weighed" note={`${impact.pickups ? `${whole(impact.pickups)} pickups · ` : ""}${impact.collectors} collectors`} />
            <Figure value={co2!.value} unit={co2!.unit} label="CO₂e avoided" note="Estimate from IPCC factors, not credits" />
            <Figure value={`₦${whole(impact.paid_kobo / 100)}`} label="Paid to households" note={`${impact.households} households`} />
            <Figure value={String(impact.lots_sold)} unit={impact.lots_open !== undefined ? `of ${impact.lots_sold + impact.lots_open}` : undefined} label="Lots sold" note={impact.lots_open !== undefined ? `${impact.lots_open} open` : "Recovery lots"} />
          </dl>

          <div className="mt-7 grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <section aria-labelledby="grades-title">
              <h2 id="grades-title" className="text-[16px] font-semibold tracking-tight">Households by waste climate grade</h2>
              <p className="mb-3 mt-0.5 text-[13px] text-body">A is the lowest emissions from a household&apos;s waste, G the highest.</p>
              <GradeDistribution grades={impact.grade_distribution} />
            </section>
            <section aria-labelledby="build-title">
              <h2 id="build-title" className="text-[16px] font-semibold tracking-tight">Build recovery lots</h2>
              <p className="mt-0.5 max-w-[460px] text-[13px] text-body">Groups a month&apos;s verified pickups into one lot per material. A pickup item joins one lot only, so running it twice adds nothing.</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" className="h-9 rounded-md border border-line bg-white px-2.5 text-[13px] outline-none focus:border-leaf" />
                <button type="button" onClick={build} disabled={busy || !month} className="inline-flex h-9 items-center gap-2 rounded-md bg-forest px-3.5 text-[13px] font-medium text-white hover:bg-forest-hover disabled:opacity-70">
                  {busy && <LoaderCircle size={14} className="animate-spin" />} Build this month&apos;s lots
                </button>
              </div>
            </section>
          </div>
        </>
      )}
      {notice && <p role={notice.error ? "alert" : "status"} className={`mt-4 text-[13.5px] font-medium ${notice.error ? "text-red-700" : "text-forest"}`}>{notice.text}</p>}
    </div>
  );
}
