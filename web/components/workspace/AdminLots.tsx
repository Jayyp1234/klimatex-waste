"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { Panel, Pill } from "@/components/household/ui";
import { fetchLots, isSold, kilos, lotName, monthLabel, naira, verifyPath, type Lot } from "@/lib/waste-market";

/** Every recovery lot, for operations: what was built, what is sold and to whom. */
export function AdminLots() {
  const [lots, setLots] = useState<Lot[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const load = () => fetchLots().then((r) => setLots(r.data)).catch(() => setFailed(true));
    void load();
    // The build button sits in the strip above; refresh when it reports new lots.
    window.addEventListener("klimatex:lots-built", load);
    return () => window.removeEventListener("klimatex:lots-built", load);
  }, []);

  return (
    <div id="lots" className="scroll-mt-6">
      <Panel title="Recovery lots" description="Built each month from verified pickups. A pickup item joins one lot only; a sold lot is locked. Prices are illustrative." flush>
        {failed ? (
          <p className="px-5 py-8 text-sm text-red-700">The lots couldn&apos;t be loaded. Refresh to try again.</p>
        ) : !lots ? (
          <p className="flex items-center gap-2 px-5 py-8 text-sm text-muted"><LoaderCircle size={16} className="animate-spin" /> Loading lots…</p>
        ) : lots.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-body">No lots yet. Use the build button above.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13.5px]">
              <thead className="bg-[#fafbf9] text-[12px] text-muted">
                <tr><th className="px-5 py-3 font-semibold">Lot</th><th className="px-4 py-3 font-semibold">Month</th><th className="px-4 py-3 text-right font-semibold">Weight</th><th className="px-4 py-3 text-right font-semibold">Pickups</th><th className="px-4 py-3 text-right font-semibold">Price</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-5 py-3 font-semibold">Buyer</th></tr>
              </thead>
              <tbody>
                {lots.map((lot) => (
                  <tr key={lot.id} className="border-t border-line">
                    <td className="px-5 py-3"><span className="block font-medium">{lotName(lot)}</span><Link href={verifyPath(lot.serial)} className="font-mono text-[11.5px] text-leaf hover:underline">{lot.serial}</Link></td>
                    <td className="px-4 py-3 text-body">{monthLabel(lot.month)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{kilos(lot.kg)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{lot.pickups_count}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{naira(lot.price_kobo)}</td>
                    <td className="px-4 py-3">{isSold(lot) ? <Pill tone="grey">Sold · locked</Pill> : <Pill tone="green">Open</Pill>}</td>
                    <td className="px-5 py-3 text-body">{lot.buyer ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
