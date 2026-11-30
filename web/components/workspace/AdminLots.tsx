"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { fetchLots, isSold, kilos, lotName, monthLabel, naira, verifyPath, type Lot } from "@/lib/waste-market";

export function LotStatus({ lot }: { lot: Lot }) {
  const sold = isSold(lot);
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] ${sold ? "text-muted" : "text-ink"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${sold ? "bg-[#a9b3ad]" : "bg-[#2f8f00]"}`} /> {sold ? "Sold, locked" : "Open"}
    </span>
  );
}

export const lotTh = "px-3 py-2 text-[11.5px] font-medium uppercase tracking-[0.04em] text-muted";

/** Every recovery lot, for operations: what was built, what is sold and to whom. */
export function AdminLots() {
  const [lots, setLots] = useState<Lot[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const load = () => fetchLots().then((r) => setLots(r.data)).catch(() => setFailed(true));
    void load();
    // The build button sits in the section above; refresh when it reports new lots.
    window.addEventListener("klimatex:lots-built", load);
    return () => window.removeEventListener("klimatex:lots-built", load);
  }, []);

  return (
    <section id="lots" aria-labelledby="lots-title" className="scroll-mt-28">
      <h2 id="lots-title" className="text-[16px] font-semibold tracking-tight">Recovery lots{lots ? <span className="font-normal text-muted"> · {lots.length}</span> : null}</h2>
      <p className="mt-0.5 text-[13px] text-body">A sold lot is locked. Prices are illustrative.</p>
      {failed ? (
        <p className="mt-4 text-sm text-red-700">The lots couldn&apos;t be loaded. Refresh to try again.</p>
      ) : !lots ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted"><LoaderCircle size={16} className="animate-spin" /> Loading lots…</p>
      ) : lots.length === 0 ? (
        <p className="mt-4 text-sm text-body">No lots yet. Use the build button above.</p>
      ) : (
        <div className="mt-3 overflow-x-auto border-y border-line">
          <table className="w-full min-w-[760px] text-left text-[13.5px]">
            <thead>
              <tr><th className={`${lotTh} pl-0`}>Serial</th><th className={lotTh}>Material</th><th className={lotTh}>Month</th><th className={`${lotTh} text-right`}>Weight</th><th className={`${lotTh} text-right`}>Pickups</th><th className={`${lotTh} text-right`}>Price</th><th className={lotTh}>Status</th><th className={`${lotTh} pr-0`}>Buyer</th></tr>
            </thead>
            <tbody>
              {lots.map((lot) => (
                <tr key={lot.id} className={`border-t border-line ${isSold(lot) ? "text-muted" : ""}`}>
                  <td className="py-2 pl-0 pr-3"><Link href={verifyPath(lot.serial)} className="font-mono text-[12.5px] text-leaf hover:underline">{lot.serial}</Link></td>
                  <td className="px-3 py-2 font-medium">{lotName(lot)}</td>
                  <td className="px-3 py-2">{monthLabel(lot.month)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{kilos(lot.kg)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{lot.pickups_count}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{naira(lot.price_kobo)}</td>
                  <td className="px-3 py-2"><LotStatus lot={lot} /></td>
                  <td className="py-2 pl-3 pr-0">{lot.buyer ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
