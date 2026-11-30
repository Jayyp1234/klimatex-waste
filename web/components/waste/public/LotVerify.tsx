"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, LoaderCircle, Lock, Search, ShieldCheck } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Co2Text } from "@/components/Co2Text";
import { co2e, isSold, kilos, lotName, monthLabel, naira, verifyLot, type LotProof } from "@/lib/waste-market";

type State = { kind: "idle" } | { kind: "loading" } | { kind: "error"; message: string } | { kind: "found"; proof: LotProof; live: boolean };

/** Anyone with a lot serial can check what it contains and that the ledger behind it is intact. No sign-in. */
export function LotVerify() {
  const [serial, setSerial] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });

  const check = useCallback(async (value: string) => {
    if (!/^[A-Za-z0-9._-]+$/.test(value)) {
      setState({ kind: "error", message: "Enter a lot serial. It is printed on the traceability certificate." });
      return;
    }
    setState({ kind: "loading" });
    try {
      const result = await verifyLot(value);
      setState({ kind: "found", proof: result.data, live: result.live });
    } catch (e) {
      setState({ kind: "error", message: e instanceof ApiError && e.status === 404 ? "No lot exists with that serial. Check it and try again." : e instanceof ApiError ? e.message : "The registry can't be reached right now. Try again shortly." });
    }
  }, []);

  // Static export: the serial arrives in the query string, e.g. from the certificate's QR code.
  useEffect(() => {
    const given = new URLSearchParams(window.location.search).get("serial")?.trim();
    if (given) {
      setSerial(given);
      void check(given);
    }
  }, [check]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = serial.trim();
    window.history.replaceState(null, "", `${window.location.pathname}?serial=${encodeURIComponent(value)}`);
    void check(value);
  };

  const found = state.kind === "found" ? state : null;
  const lot = found?.proof.lot;

  return (
    <div className="mt-6">
      <form onSubmit={submit} className="flex max-w-[620px] gap-2 print:hidden">
        <label htmlFor="lot-serial" className="sr-only">Lot serial</label>
        <input id="lot-serial" value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="Lot serial" autoComplete="off" spellCheck={false} className="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-2.5 font-mono text-[13px] outline-none focus:border-leaf focus:ring-2 focus:ring-leaf/20" />
        <button type="submit" disabled={state.kind === "loading"} className="inline-flex items-center gap-2 rounded-lg bg-forest px-4 py-2.5 text-sm font-medium text-white hover:bg-forest-hover disabled:opacity-70">
          {state.kind === "loading" ? <LoaderCircle size={16} className="animate-spin" /> : <Search size={16} />} Verify
        </button>
      </form>

      {state.kind === "error" && <p role="alert" className="mt-4 text-sm text-red-700">{state.message}</p>}

      {found && lot && (
        <div className="mt-6 space-y-5" aria-live="polite">
          <section className="rounded-2xl border border-line bg-white p-6">
            <p className="flex items-center gap-2 text-sm font-medium text-leaf"><CheckCircle2 size={18} /> Lot found in the registry</p>
            <h2 className="mt-3 text-[24px] font-semibold tracking-tight">{kilos(lot.kg)} of {lotName(lot)}</h2>
            <p className="mt-1 break-all font-mono text-[13px] text-body">{lot.serial}</p>
            <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Collected", monthLabel(lot.month)],
                ["Pickups", String(lot.pickups_count || found.proof.items.length)],
                ["CO₂e avoided", `${co2e(lot.co2e_avoided_kg)} (estimate)`],
                ["Price", `${naira(lot.price_kobo)} (illustrative)`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-mint px-3.5 py-3">
                  <dt className="text-[12px] text-body"><Co2Text text={k} /></dt>
                  <dd className="mt-0.5 text-[15px] font-semibold"><Co2Text text={v} /></dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 flex items-center gap-2 text-sm">
              {isSold(lot) ? <><Lock size={15} className="text-forest" /> Sold{lot.buyer ? <> to <strong>{lot.buyer}</strong></> : ""}{lot.bought_at ? ` on ${lot.bought_at.slice(0, 10)}` : ""}. Locked: these pickups can&apos;t be sold again.</> : "Open: not yet bought by a producer."}
            </p>
          </section>

          <section className="rounded-2xl border border-line bg-white">
            <div className="border-b border-line px-5 py-4">
              <h3 className="text-[16px] font-semibold tracking-tight">What is in this lot</h3>
              <p className="mt-0.5 text-[13px] text-body">Every row is a pickup a collector weighed and photographed. The scale sets the weight.{found.proof.collectors.length > 0 && ` ${found.proof.collectors.length} collectors: ${found.proof.collectors.map((c) => c.name).join(", ")}.`}</p>
            </div>
            <div className="max-h-[420px] overflow-auto print:max-h-none">
              <table className="w-full min-w-[560px] text-left text-[13.5px]">
                <thead className="sticky top-0 bg-[#fafbf9] text-[12px] text-muted"><tr><th className="px-5 py-3 font-semibold">Pickup</th><th className="px-4 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Collector</th><th className="px-4 py-3 font-semibold">Household</th><th className="px-4 py-3 text-right font-semibold">Weighed</th><th className="px-5 py-3 font-semibold">Photo hash</th></tr></thead>
                <tbody>
                  {found.proof.items.map((i) => (
                    <tr key={i.id} className="border-t border-line">
                      <td className="px-5 py-3 font-mono text-[12px]">{i.id}</td>
                      <td className="px-4 py-3 text-body">{i.date ? i.date.slice(0, 10) : "–"}</td>
                      <td className="px-4 py-3">{i.collector ?? "–"}</td>
                      <td className="px-4 py-3 text-body">{i.area ?? "–"}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{kilos(i.kg)}</td>
                      <td className="px-5 py-3 font-mono text-[12px] text-body">{i.hash ? `${i.hash.slice(0, 12)}…` : "–"}</td>
                    </tr>
                  ))}
                  {found.proof.items.length === 0 && <tr><td colSpan={6} className="px-5 py-8 text-center text-body">No pickups listed.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5">
            <h3 className="flex items-center gap-2 text-[16px] font-semibold tracking-tight"><ShieldCheck size={18} className="text-leaf" /> Ledger proof</h3>
            <p className="mt-1 text-[13px] text-body">The ledger only ever adds rows. Each row carries the hash of the one before it, so a changed record breaks the chain.</p>
            {found.proof.valid !== null && (
              <p className={`mt-3 inline-flex rounded-md px-2.5 py-1 text-[13px] font-medium ${found.proof.valid ? "bg-[#e4f3d5] text-[#27500a]" : "bg-red-50 text-red-800"}`}>{found.proof.valid ? "Chain checked: intact" : "Chain check failed"}</p>
            )}
            {found.proof.proof.length > 0 ? (
              <dl className="mt-3">
                {found.proof.proof.map(([k, v]) => (
                  <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-line py-2.5 text-sm">
                    <dt className="text-muted">{k}</dt>
                    <dd className="break-all text-right font-mono text-[12.5px] text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-3 text-sm text-body">{found.live ? "No proof was returned for this lot." : "The registry can't be reached, so this is a sample lot with no ledger proof."}</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
