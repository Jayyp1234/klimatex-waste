"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import { LoaderCircle, X } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Co2Text } from "@/components/Co2Text";
import { LotStatus, lotTh } from "@/components/workspace/AdminLots";
import { buyLot, co2e, fetchLot, fetchLots, isSold, kilos, lotName, monthLabel, naira, verifyPath, type Lot, type LotDetail } from "@/lib/waste-market";

const primary = "inline-flex items-center justify-center gap-2 rounded-md bg-forest px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-forest-hover disabled:opacity-70";
const secondary = "inline-flex items-center justify-center gap-2 rounded-md border border-line px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-mint";
const describe = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()} className="m-auto w-[calc(100%-24px)] max-w-[720px] rounded-xl bg-white p-0 text-ink shadow-2xl">
      <div className="p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-muted">Recovery lot · chain of custody</p>
            <h2 className="mt-1 text-[20px] font-semibold tracking-tight">{title}</h2>
          </div>
          <button type="button" aria-label="Close" onClick={() => ref.current?.close()} className="-mr-1.5 -mt-1 rounded-md p-1.5 text-muted hover:bg-mint hover:text-ink print:hidden"><X size={20} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Proof a producer can file: what was recovered, from whom, and where anyone can check it. */
export function LotCertificate({ lot, buyerName }: { lot: Lot; buyerName: string }) {
  const [qr, setQr] = useState("");
  const [url, setUrl] = useState(verifyPath(lot.serial));
  useEffect(() => {
    const full = `${window.location.origin}${verifyPath(lot.serial)}`;
    setUrl(full);
    QRCode.toString(full, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0b3f2a", light: "#ffffff" } }).then(setQr).catch(() => setQr(""));
  }, [lot.serial]);
  return (
    <div className="flex items-start justify-between gap-5 border-b border-line py-4">
      <div className="min-w-0">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-leaf">Traceability certificate</p>
        <p className="mt-1.5 text-[15px]">Bought by <strong>{lot.buyer ?? buyerName}</strong>{lot.bought_at ? ` on ${lot.bought_at.slice(0, 10)}` : ""}. Locked: these pickups can&apos;t be sold again.</p>
        <p className="mt-1 text-[13px] text-body"><Co2Text text={lot.co2e_avoided_kg > 0 ? `${co2e(lot.co2e_avoided_kg)} avoided (estimate, IPCC factors). Not a carbon or plastic credit.` : "No CO₂e estimate is claimed for this material. Not a carbon or plastic credit."} /></p>
        <div className="mt-3 flex flex-wrap gap-2 print:hidden">
          <a href={url} target="_blank" rel="noreferrer" className={primary}>Open the public verify page</a>
          <button type="button" onClick={() => window.print()} className={secondary}>Print</button>
        </div>
      </div>
      {qr && <div aria-label="QR code for the public verify page" className="h-[96px] w-[96px] shrink-0 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />}
    </div>
  );
}

function LotDialog({ lot, live, buyerName, onClose, onBought }: { lot: Lot; live: boolean; buyerName: string; onClose: () => void; onBought: () => void }) {
  const [detail, setDetail] = useState<LotDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let stale = false;
    fetchLot(lot.id)
      .then((r) => !stale && setDetail(r.data))
      .catch((e) => !stale && setError(describe(e)));
    return () => {
      stale = true;
    };
  }, [lot.id, version]);

  const current = detail ?? lot;
  const sold = isSold(current);

  const buy = async () => {
    setBusy(true);
    setError("");
    try {
      await buyLot(lot, live, buyerName);
      setConfirming(false);
      setVersion((v) => v + 1);
      onBought();
    } catch (e) {
      setError(describe(e));
    }
    setBusy(false);
  };

  const th = "px-3 py-2 text-[11.5px] font-medium uppercase tracking-[0.04em] text-muted";

  return (
    <Modal title={`${lotName(lot)}, ${monthLabel(lot.month)}`} onClose={onClose}>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
        <span className="break-all font-mono text-ink">{lot.serial}</span>
        <a href={verifyPath(lot.serial)} target="_blank" rel="noreferrer" className="text-leaf hover:underline print:hidden">Public record and ledger proof</a>
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-y-4 border-y border-line py-4 sm:grid-cols-4 sm:divide-x sm:divide-line">
        {[["Weight", kilos(current.kg)], ["Price", naira(current.price_kobo)], ["Pickups", String(current.pickups_count)], ["CO₂e avoided", current.co2e_avoided_kg > 0 ? co2e(current.co2e_avoided_kg) : "Not claimed"]].map(([k, v]) => (
          <div key={k} className="sm:px-4 sm:first:pl-0">
            <dt className="text-[12.5px] font-medium text-muted"><Co2Text text={k} /></dt>
            <dd className="mt-0.5 text-[17px] font-semibold tabular-nums"><Co2Text text={v} /></dd>
          </div>
        ))}
      </dl>

      {sold && <LotCertificate lot={current} buyerName={buyerName} />}

      {!detail ? (
        <p className="mt-5 flex items-center gap-2 text-sm text-muted"><LoaderCircle size={15} className="animate-spin" /> Loading pickups…</p>
      ) : (
        <>
          <h3 className="mt-5 text-[14px] font-semibold">Collectors <span className="font-normal text-muted">· {detail.collectors.length}</span></h3>
          <p className="mt-1 text-[13px] text-body">{detail.collectors.length === 0 ? "Not recorded." : detail.collectors.map((c) => `${c.name} ${kilos(c.kg)}`).join(" · ")}</p>

          <h3 className="mt-5 text-[14px] font-semibold">Pickups <span className="font-normal text-muted">· {detail.items.length}</span></h3>
          <p className="mt-1 text-[12.5px] text-muted">Each row was weighed on a scale and photographed. The photo hash ties the row to its image.</p>
          <div className="mt-2 max-h-[230px] overflow-auto border-y border-line print:max-h-none">
            <table className="w-full min-w-[560px] text-left text-[13px]">
              <thead className="sticky top-0 bg-white shadow-[0_1px_0_#e1e7e0]"><tr><th className={`${th} pl-0`}>Pickup</th><th className={th}>Date</th><th className={th}>Collector</th><th className={th}>Household</th><th className={`${th} text-right`}>Weighed</th><th className={`${th} pr-0`}>Photo hash</th></tr></thead>
              <tbody>
                {detail.items.map((i) => (
                  <tr key={i.id} className="border-t border-line">
                    <td className="py-1.5 pl-0 pr-3 font-mono text-[12px]">{i.id}</td>
                    <td className="px-3 py-1.5 tabular-nums text-body">{i.date ? i.date.slice(0, 10) : "–"}</td>
                    <td className="px-3 py-1.5">{i.collector ?? "–"}</td>
                    <td className="px-3 py-1.5 text-body">{i.area ?? "–"}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{kilos(i.kg)}</td>
                    <td className="py-1.5 pl-3 pr-0 font-mono text-[12px] text-body">{i.hash ? `${i.hash.slice(0, 10)}…` : "–"}</td>
                  </tr>
                ))}
                {detail.items.length === 0 && <tr><td colSpan={6} className="py-5 text-center text-body">No pickups listed.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}

      {!sold && (
        <div className="mt-5 print:hidden">
          {confirming ? (
            <div>
              <p className="text-sm">Buy this lot for <strong>{naira(lot.price_kobo)}</strong>? It is locked to you and its pickups can&apos;t be sold again. No real money moves in this pilot.</p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={buy} disabled={busy} className={primary}>{busy && <LoaderCircle size={15} className="animate-spin" />} Confirm purchase</button>
                <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={secondary}>Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className={primary}>Buy and lock this lot</button>
          )}
        </div>
      )}
    </Modal>
  );
}

/** The producer's side of recycling: verified, weighed material grouped into lots that can be bought once. */
export function RecoveryLots({ buyerName, scope = "all" }: { buyerName: string; scope?: "all" | "mine" }) {
  const [lots, setLots] = useState<Lot[] | null>(null);
  const [live, setLive] = useState(true);
  const [error, setError] = useState("");
  const [material, setMaterial] = useState("all");
  const [openId, setOpenId] = useState<number | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let stale = false;
    fetchLots()
      .then((r) => {
        if (stale) return;
        setLots(r.data);
        setLive(r.live);
        setError("");
      })
      .catch((e) => !stale && setError(describe(e)));
    return () => {
      stale = true;
    };
  }, [version]);

  const mine = (l: Lot) => isSold(l) && l.buyer === buyerName;
  const inScope = useMemo(() => (lots ?? []).filter((l) => (scope === "mine" ? mine(l) : true)), [lots, scope, buyerName]); // eslint-disable-line react-hooks/exhaustive-deps
  const materials = useMemo(() => [...new Set(inScope.map((l) => l.material))].sort(), [inScope]);
  const shown = inScope.filter((l) => material === "all" || l.material === material);
  const open = inScope.filter((l) => !isSold(l));
  const opened = lots?.find((l) => l.id === openId) ?? null;
  const tab = (active: boolean) => `shrink-0 border-b-2 pb-2 text-[13.5px] font-medium ${active ? "border-forest text-forest" : "border-transparent text-body hover:text-ink"}`;

  if (error) return <p role="alert" className="mt-5 text-sm text-red-700">{error}</p>;
  if (!lots) return <p className="mt-8 flex items-center gap-2 text-sm text-muted"><LoaderCircle size={16} className="animate-spin" /> Loading recovery lots…</p>;

  const kg = (list: Lot[]) => kilos(list.reduce((s, l) => s + l.kg, 0));

  return (
    <div className="mt-2">
      <p className="max-w-[760px] text-[13.5px] text-body">NESREA&apos;s producer responsibility rules ask producers to show they recovered their packaging. Each lot is weighed, photographed material traced to the pickup.</p>
      <p className="mt-1 text-[12.5px] text-muted">Synthetic pilot data. Prices are illustrative.{!live && " The API can't be reached, so sample lots are shown and nothing is saved."}</p>

      <p className="mt-5 text-[14px] tabular-nums">
        {scope === "mine" ? (
          <><strong>{inScope.length}</strong> lots bought · <strong>{kg(inScope)}</strong> recovered · <Co2Text text={`${co2e(inScope.reduce((s, l) => s + l.co2e_avoided_kg, 0))} avoided (estimate)`} /></>
        ) : (
          <><strong>{open.length}</strong> open lots, <strong>{kg(open)}</strong> · {inScope.length - open.length} sold · <Co2Text text={`${co2e(inScope.reduce((s, l) => s + l.co2e_avoided_kg, 0))} avoided across all lots (estimate, not credits)`} /></>
        )}
      </p>

      <div className="mt-5 flex gap-5 overflow-x-auto border-b border-line [scrollbar-width:none]">
        <button type="button" onClick={() => setMaterial("all")} className={tab(material === "all")}>All materials</button>
        {materials.map((m) => (
          <button key={m} type="button" onClick={() => setMaterial(m)} className={tab(material === m)}>{lotName(inScope.find((l) => l.material === m) ?? { material: m, label: null })}</button>
        ))}
      </div>

      <div className="overflow-x-auto border-b border-line">
        <table className="w-full min-w-[760px] text-left text-[13.5px]">
          <thead>
            <tr><th className={`${lotTh} pl-0`}>Material</th><th className={lotTh}>Serial</th><th className={lotTh}>Month</th><th className={`${lotTh} text-right`}>Weight</th><th className={`${lotTh} text-right`}>Pickups</th><th className={`${lotTh} text-right`}>Price</th><th className={lotTh}>Status</th><th className={`${lotTh} pr-0`} /></tr>
          </thead>
          <tbody>
            {shown.map((lot) => {
              const receded = scope === "all" && isSold(lot);
              return (
                <tr key={lot.id} className={`border-t border-line ${receded ? "text-muted" : ""}`}>
                  <td className="py-2.5 pl-0 pr-3 font-medium">{lotName(lot)}</td>
                  <td className="px-3 py-2.5 font-mono text-[12.5px]">{lot.serial}</td>
                  <td className="px-3 py-2.5">{monthLabel(lot.month)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{kilos(lot.kg)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{lot.pickups_count}</td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums">{naira(lot.price_kobo)}</td>
                  <td className="px-3 py-2.5"><LotStatus lot={lot} /></td>
                  <td className="py-1.5 pl-3 pr-0 text-right">
                    <button type="button" onClick={() => setOpenId(lot.id)} className={`h-8 whitespace-nowrap rounded-md px-3 text-[12.5px] font-medium ${isSold(lot) ? "text-leaf hover:underline" : "bg-forest text-white hover:bg-forest-hover"}`}>{isSold(lot) ? "View record" : "View and buy"}</button>
                  </td>
                </tr>
              );
            })}
            {shown.length === 0 && <tr><td colSpan={8} className="py-12 text-center text-sm text-body">{scope === "mine" ? "You haven't bought a lot yet. Open Lots to buy one." : "No lots yet. Lots are built each month from verified pickups."}</td></tr>}
          </tbody>
        </table>
      </div>

      {opened && <LotDialog lot={opened} live={live} buyerName={buyerName} onClose={() => setOpenId(null)} onBought={() => setVersion((v) => v + 1)} />}
    </div>
  );
}
