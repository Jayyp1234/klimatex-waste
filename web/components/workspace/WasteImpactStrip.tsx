"use client";

import { useEffect, useState } from "react";
import { Leaf, LoaderCircle, Package, Scale, Wallet } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Co2Text } from "@/components/Co2Text";
import { Kpi, Panel, Pill } from "@/components/household/ui";
import { buildLots, co2e, fetchImpact, kilos, naira, type Impact } from "@/lib/waste-market";

const GRADE_COLOUR: Record<string, string> = { A: "#14683f", B: "#2f8f00", C: "#86b82b", D: "#cdb51f", E: "#e3a600", F: "#e07a1f", G: "#c2410c" };
const GRADES = ["A", "B", "C", "D", "E", "F", "G"];

export function GradeDistribution({ grades }: { grades: Record<string, number> }) {
  const max = Math.max(1, ...GRADES.map((g) => grades[g] ?? 0));
  return (
    <div className="flex h-[92px] items-end gap-2">
      {GRADES.map((g) => (
        <div key={g} className="flex flex-1 flex-col items-center gap-1">
          <span className="text-[11.5px] tabular-nums text-body">{grades[g] ?? 0}</span>
          <span className="w-full rounded-t-md" style={{ height: `${Math.max(3, ((grades[g] ?? 0) / max) * 52)}px`, background: GRADE_COLOUR[g] }} />
          <span className="text-[12px] font-semibold">{g}</span>
        </div>
      ))}
    </div>
  );
}

/** Operations view of the recycling stream, with the monthly step that groups verified pickups into lots. */
export function WasteImpactStrip() {
  const [impact, setImpact] = useState<Impact | null>(null);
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

  return (
    <div id="recycling" className="scroll-mt-6 space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="text-[17px] font-semibold tracking-tight">Recycling</h2>
        <Pill tone="amber">Synthetic pilot data{live ? "" : " · API not reachable, sample figures"}</Pill>
        <div className="ml-auto flex items-center gap-2">
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" className="h-9 rounded-lg border border-line bg-white px-2.5 text-[13px] outline-none focus:border-leaf" />
          <button type="button" onClick={build} disabled={busy || !month} className="inline-flex h-9 items-center gap-2 rounded-lg bg-forest px-3.5 text-[13px] font-medium text-white hover:bg-forest-hover disabled:opacity-70">
            {busy ? <LoaderCircle size={15} className="animate-spin" /> : <Package size={15} />} Build this month&apos;s lots
          </button>
        </div>
      </div>
      {notice && <p role={notice.error ? "alert" : "status"} className={`rounded-lg px-4 py-2.5 text-sm font-medium ${notice.error ? "bg-red-50 text-red-800" : "bg-mint text-forest"}`}>{notice.text}</p>}
      {!impact ? (
        !notice && <div className="flex items-center gap-2 py-6 text-sm text-muted"><LoaderCircle size={18} className="animate-spin" /> Loading recycling figures…</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.3fr)]">
          <Kpi icon={Scale} label="Verified and weighed" value={kilos(impact.verified_kg)} detail={`${impact.households} households · ${impact.collectors} collectors`} />
          <Kpi icon={Leaf} label="Carbon avoided" value={<Co2Text text={co2e(impact.co2e_avoided_kg)} />} detail="IPCC-based estimate, not credits" />
          <Kpi icon={Wallet} label="Paid to households" value={naira(impact.paid_kobo)} detail={`${impact.lots_sold} recovery lot${impact.lots_sold === 1 ? "" : "s"} sold`} />
          <Panel className="!rounded-2xl">
            <p className="mb-2 text-[13px] font-medium text-body">Households by waste climate grade</p>
            <GradeDistribution grades={impact.grade_distribution} />
          </Panel>
        </div>
      )}
    </div>
  );
}
