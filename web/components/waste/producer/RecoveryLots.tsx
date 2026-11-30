"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import { BadgeCheck, ExternalLink, Leaf, LoaderCircle, Lock, Package, Printer, Scale, X } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Co2Text } from "@/components/Co2Text";
import { buyLot, co2e, fetchLot, fetchLots, isSold, kilos, lotName, monthLabel, naira, verifyPath, type Lot, type LotDetail } from "@/lib/waste-market";

const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-forest px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-forest-hover disabled:opacity-70";
const secondary = "inline-flex items-center justify-center gap-2 rounded-lg border border-line px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-mint";
const describe = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");

export function SyntheticNote({ live, className = "" }: { live: boolean; className?: string }) {
  return (
    <p className={`rounded-lg bg-[#faeeda] px-3.5 py-2 text-[12.5px] text-[#633806] ${className}`}>
      <strong>Synthetic pilot data.</strong> Prices are illustrative.{!live && " The API can't be reached, so sample lots are shown and nothing is saved."}
    </p>
  );
}

function Status({ lot }: { lot: Lot }) {
  return isSold(lot) ? (
    <span className="inline-flex items-center gap-1 rounded-md bg-[#eef0ec] px-2 py-0.5 text-xs font-medium text-body"><Lock size={11} /> Sold · locked</span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-md bg-[#e4f3d5] px-2 py-0.5 text-xs font-medium text-[#27500a]">Open</span>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()} className="m-auto w-[calc(100%-32px)] max-w-[640px] rounded-2xl bg-white p-0 text-ink shadow-2xl">
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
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
    <div className="mt-4 rounded-xl border border-forest/25 bg-[#f6f9f5] p-5">
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-leaf"><BadgeCheck size={15} /> Traceability certificate</p>
          <p className="mt-2 text-[17px] font-semibold leading-snug">{kilos(lot.kg)} of {lotName(lot)} recovered</p>
          <p className="mt-1 text-sm text-body">Bought by <strong className="text-ink">{lot.buyer ?? buyerName}</strong>. Collected in {monthLabel(lot.month)} across {lot.pickups_count} weighed pickups.</p>
          <p className="mt-1 text-sm text-body"><Co2Text text={lot.co2e_avoided_kg > 0 ? `${co2e(lot.co2e_avoided_kg)} avoided (estimate, IPCC factors). Not a carbon or plastic credit.` : "No CO₂e estimate is claimed for this material. Not a carbon or plastic credit."} /></p>
          <p className="mt-3 break-all font-mono text-[12px] text-ink">{lot.serial}</p>
        </div>
        {qr && <div aria-label="QR code for the public verify page" className="h-[104px] w-[104px] shrink-0 rounded-lg bg-white p-2 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />}
      </div>
      <div className="mt-4 flex flex-wrap gap-2.5 print:hidden">
        <a href={url} target="_blank" rel="noreferrer" className={primary}><ExternalLink size={15} /> Open the public verify page</a>
        <button type="button" onClick={() => window.print()} className={secondary}><Printer size={15} /> Print</button>
      </div>
      <p className="mt-3 text-[12px] text-muted">Synthetic pilot record. The lot is locked: its pickups can&apos;t be sold again.</p>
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

  return (
    <Modal title={`${lotName(lot)} · ${monthLabel(lot.month)}`} onClose={onClose}>
      <p className="mt-1 break-all font-mono text-[12px] text-muted">{lot.serial}</p>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Weight", kilos(current.kg)], ["Price", naira(current.price_kobo)], ["Pickups", String(current.pickups_count)], ["CO₂e avoided", co2e(current.co2e_avoided_kg)]].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-mint px-3 py-2.5">
            <dt className="text-[12px] text-body"><Co2Text text={k} /></dt>
            <dd className="mt-0.5 text-[15px] font-semibold"><Co2Text text={v} /></dd>
          </div>
        ))}
      </dl>

      {sold && <LotCertificate lot={current} buyerName={buyerName} />}

      <h3 className="mt-5 text-sm font-semibold">Collectors behind this lot</h3>
      {!detail ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-muted"><LoaderCircle size={15} className="animate-spin" /> Loading pickups…</p>
      ) : (
        <>
          <ul className="mt-2 flex flex-wrap gap-2">
            {detail.collectors.length === 0 && <li className="text-sm text-body">Not recorded.</li>}
            {detail.collectors.map((c) => (
              <li key={c.name} className="rounded-lg border border-line px-3 py-1.5 text-[13px]"><strong>{c.name}</strong> <span className="text-body">· {kilos(c.kg)}{c.pickups ? ` · ${c.pickups} pickups` : ""}</span></li>
            ))}
          </ul>
          <h3 className="mt-5 text-sm font-semibold">Pickups</h3>
          <div className="mt-2 max-h-[220px] overflow-auto rounded-lg border border-line print:max-h-none">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 bg-[#fafbf9] text-[12px] text-muted"><tr><th className="px-3 py-2 font-semibold">Pickup</th><th className="px-3 py-2 font-semibold">Date</th><th className="px-3 py-2 font-semibold">Collector</th><th className="px-3 py-2 font-semibold">Household</th><th className="px-3 py-2 text-right font-semibold">Weighed</th></tr></thead>
              <tbody>
                {detail.items.map((i) => (
                  <tr key={i.id} className="border-t border-line">
                    <td className="px-3 py-2 font-mono text-[12px]">{i.id}</td>
                    <td className="px-3 py-2 text-body">{i.date ? i.date.slice(0, 10) : "–"}</td>
                    <td className="px-3 py-2">{i.collector ?? "–"}</td>
                    <td className="px-3 py-2 text-body">{i.area ?? "–"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{kilos(i.kg)}</td>
                  </tr>
                ))}
                {detail.items.length === 0 && <tr><td colSpan={5} className="px-3 py-5 text-center text-body">No pickups listed.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}

      {!sold && (
        <div className="mt-5 print:hidden">
          {confirming ? (
            <div className="rounded-xl bg-mint p-4">
              <p className="text-sm">Buy this lot for <strong>{naira(lot.price_kobo)}</strong>? It is locked to you and its pickups can&apos;t be sold again. No real money moves in this pilot.</p>
              <div className="mt-3 flex gap-2.5">
                <button type="button" onClick={buy} disabled={busy} className={primary}>{busy && <LoaderCircle size={15} className="animate-spin" />} Confirm purchase</button>
                <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={secondary}>Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className={primary}><Lock size={15} /> Buy and lock this lot</button>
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

  const materials = useMemo(() => [...new Set((lots ?? []).map((l) => l.material))].sort(), [lots]);
  const mine = (l: Lot) => isSold(l) && l.buyer === buyerName;
  const shown = (lots ?? []).filter((l) => (scope === "mine" ? mine(l) : true) && (material === "all" || l.material === material));
  const open = (lots ?? []).filter((l) => !isSold(l));
  const sold = (lots ?? []).filter(isSold);
  const opened = lots?.find((l) => l.id === openId) ?? null;
  const pill = (active: boolean) => `shrink-0 rounded-lg px-3.5 py-2 text-[13px] font-medium ${active ? "bg-forest text-white" : "border border-line text-ink hover:bg-mint"}`;

  if (error) return <p role="alert" className="mt-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>;
  if (!lots) return <p className="mt-8 flex items-center gap-2 text-sm text-muted"><LoaderCircle size={16} className="animate-spin" /> Loading recovery lots…</p>;

  return (
    <div className="mt-5">
      <p className="rounded-xl border border-line bg-[#fbfcfa] px-4 py-3 text-[14px] text-body">
        <strong className="text-ink">Why producers buy.</strong> NESREA&apos;s Extended Producer Responsibility rules ask producers to show they recovered their packaging. Each lot is weighed, photographed material you can trace back to the pickup.
      </p>
      <SyntheticNote live={live} className="mt-3" />

      <section aria-label="Lots summary" className="mt-4 grid gap-4 sm:grid-cols-3">
        {[
          { icon: Package, label: "Open lots", value: `${open.length}`, note: kilos(open.reduce((s, l) => s + l.kg, 0)) },
          { icon: Scale, label: "Bought and locked", value: `${sold.length}`, note: kilos(sold.reduce((s, l) => s + l.kg, 0)) },
          { icon: Leaf, label: "CO₂e avoided, all lots", value: co2e(lots.reduce((s, l) => s + l.co2e_avoided_kg, 0)), note: "Estimate, not credits" },
        ].map(({ icon: Icon, label, value, note }) => (
          <div key={label} className="flex items-center gap-3.5 rounded-xl border border-line bg-white p-4">
            <Icon size={26} className="shrink-0 text-forest" aria-hidden />
            <div className="min-w-0">
              <p className="text-[13px] text-body"><Co2Text text={label} /></p>
              <p className="mt-0.5 text-[20px] font-semibold tracking-tight"><Co2Text text={value} /> <span className="text-[13px] font-normal text-body">{note}</span></p>
            </div>
          </div>
        ))}
      </section>

      <div className="mt-5 flex gap-2 overflow-x-auto [scrollbar-width:none]">
        <button type="button" onClick={() => setMaterial("all")} className={pill(material === "all")}>All materials</button>
        {materials.map((m) => (
          <button key={m} type="button" onClick={() => setMaterial(m)} className={pill(material === m)}>{lotName(lots.find((l) => l.material === m) ?? { material: m, label: null })}</button>
        ))}
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full min-w-[720px] text-left text-[14px]">
          <thead className="bg-[#fafbf9] text-[12px] text-muted">
            <tr>
              <th className="px-5 py-3 font-semibold">Lot</th><th className="px-4 py-3 font-semibold">Month</th><th className="px-4 py-3 text-right font-semibold">Weight</th><th className="px-4 py-3 text-right font-semibold">Pickups</th><th className="px-4 py-3 text-right font-semibold">Price</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {shown.map((lot) => (
              <tr key={lot.id} className="border-t border-line">
                <td className="px-5 py-3.5"><span className="block font-medium">{lotName(lot)}</span><span className="block font-mono text-[11.5px] text-muted">{lot.serial}</span></td>
                <td className="px-4 py-3.5 text-body">{monthLabel(lot.month)}</td>
                <td className="px-4 py-3.5 text-right tabular-nums">{kilos(lot.kg)}</td>
                <td className="px-4 py-3.5 text-right tabular-nums">{lot.pickups_count}</td>
                <td className="px-4 py-3.5 text-right font-semibold tabular-nums">{naira(lot.price_kobo)}</td>
                <td className="px-4 py-3.5"><Status lot={lot} /></td>
                <td className="px-5 py-3.5 text-right">
                  <button type="button" onClick={() => setOpenId(lot.id)} className="rounded-lg border border-line px-3 py-1.5 text-[13px] font-medium text-forest hover:bg-mint">{isSold(lot) ? "Certificate" : "View and buy"}</button>
                </td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-body">{scope === "mine" ? "You haven't bought a lot yet. Open Lots to buy one." : "No lots yet. Lots are built each month from verified pickups."}</td></tr>}
          </tbody>
        </table>
      </div>

      {opened && <LotDialog lot={opened} live={live} buyerName={buyerName} onClose={() => setOpenId(null)} onBought={() => setVersion((v) => v + 1)} />}
    </div>
  );
}
