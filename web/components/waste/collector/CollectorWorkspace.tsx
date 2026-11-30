"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, Landmark, LoaderCircle, MapPin, Plus, Scale } from "lucide-react";
import { QuietNote } from "@/components/waste/household/parts";
import { PayoutPill } from "@/components/waste/household/RecyclingPage";
import {
  acceptLoan,
  acceptRequest,
  errorText,
  flagLabel,
  formatKg,
  formatKobo,
  loadCollectorWaste,
  loadPickupRequests,
  loadPrices,
  materialLabel,
  wasteDate,
  type CollectorWaste,
  type PickupRequest,
  type Price,
} from "@/lib/waste";
import { NewPickup } from "./NewPickup";

type Tab = "requests" | "pickup" | "score";
type State = { me: CollectorWaste; requests: PickupRequest[]; prices: Price[]; live: boolean };

const BANDS = [
  { name: "New", from: 0, to: 40, colour: "#cfd8cd" },
  { name: "Building", from: 40, to: 60, colour: "#c9d98a" },
  { name: "Good", from: 60, to: 75, colour: "#6fb23a" },
  { name: "Strong", from: 75, to: 100, colour: "#14683f" },
];
const ADVICE: Record<string, string> = {
  volume: "More verified kilos each week lift it fastest.",
  consistency: "Collect every week, even small rounds.",
  payment_reliability: "Pickups that pay out without a dispute raise it.",
  sorting_quality: "Bags with less mixed-in waste raise it.",
  climate_impact: "Food waste and plastic kept from the dump count most here.",
};

const card = "rounded-2xl bg-white p-5 sm:p-6";

/** The collector's phone screen: accept requests, record a weighed pickup, watch the score and loan. */
export function CollectorWorkspace() {
  const [tab, setTab] = useState<Tab>("requests");
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [request, setRequest] = useState<PickupRequest | null>(null);
  const [formKey, setFormKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const [me, requests, prices] = await Promise.all([loadCollectorWaste(), loadPickupRequests(), loadPrices()]);
      setState({ me: me.data, requests: requests.data, prices: prices.data, live: me.live && prices.live });
      setError("");
    } catch (e) {
      setError(errorText(e, "Your workspace couldn't be loaded. Refresh to try again."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // The app shell's menu links to #requests, #new-pickup and #score-and-loan; follow them.
  useEffect(() => {
    const follow = () => {
      const hash = window.location.hash.slice(1);
      if (hash === "requests") setTab("requests");
      else if (hash.startsWith("new")) setTab("pickup");
      else if (hash.startsWith("score") || hash === "loan") setTab("score");
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  if (!state) {
    return (
      <div className={card}>
        {error ? <p className="text-sm text-red-800">{error}</p> : <p className="flex items-center gap-2 text-sm text-body"><LoaderCircle size={16} className="animate-spin" /> Loading</p>}
      </div>
    );
  }

  const { me, requests, prices, live } = state;
  const go = (hash: string) => {
    if (window.location.hash.slice(1) !== hash) window.location.hash = hash;
  };
  const start = (r: PickupRequest | null) => {
    setRequest(r);
    setFormKey((k) => k + 1);
    setTab("pickup");
    go("new-pickup");
  };

  return (
    <div className="mx-auto max-w-[720px] space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-forest px-4 py-3.5 text-white">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold">{me.name}</p>
          <p className="text-xs text-white/70">{formatKg(me.verified_kg)} verified · {me.weeks_active} week{me.weeks_active === 1 ? "" : "s"} active</p>
        </div>
        <button type="button" onClick={() => { setTab("score"); go("score-and-loan"); }} className="shrink-0 rounded-xl bg-white/10 px-3 py-1.5 text-right hover:bg-white/15">
          <span className="block text-[11px] text-white/70">Green Credit Score</span>
          <span className="text-[20px] font-semibold leading-tight">{Math.round(me.score)}{me.band && <span className="ml-1.5 text-xs font-medium text-lime">{me.band}</span>}</span>
        </button>
      </div>

      <QuietNote live={live} />

      {tab === "requests" && <Requests requests={requests} prices={prices} onChanged={load} onStart={start} />}
      {tab === "pickup" && <NewPickup key={formKey} prices={prices} request={request} onDone={() => { setRequest(null); void load(); }} />}
      {tab === "score" && <Score me={me} onChanged={load} live={live} />}
    </div>
  );
}

function Requests({ requests, prices, onChanged, onStart }: { requests: PickupRequest[]; prices: Price[]; onChanged: () => Promise<void>; onStart: (r: PickupRequest | null) => void }) {
  const [busy, setBusy] = useState<number | string | null>(null);
  const [error, setError] = useState("");
  const shown = requests.filter((r) => ["open", "accepted", "pending"].includes(r.status.toLowerCase()));

  async function accept(r: PickupRequest) {
    setBusy(r.id);
    setError("");
    try {
      await acceptRequest(r.id);
      await onChanged();
    } catch (e) {
      setError(errorText(e, "That request couldn't be accepted. It may already be taken."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-800">{error}</p>}
      {shown.length === 0 && (
        <div className={`${card} text-center`}>
          <p className="text-[15px] font-medium">No pickup requests right now</p>
          <p className="mt-1 text-sm text-body">You can still record a pickup for any household with their phone number.</p>
        </div>
      )}
      {shown.map((r) => {
        const accepted = r.status.toLowerCase() === "accepted";
        return (
          <article key={r.id} className={card}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold">{r.household_name || "Household"}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-body">
                  {r.area && <span className="inline-flex items-center gap-1"><MapPin size={13} /> {r.area}</span>}
                  <span className="inline-flex items-center gap-1"><CalendarDays size={13} /> {wasteDate(r.preferred_date)}</span>
                </p>
              </div>
              <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${accepted ? "bg-[#e4f3d5] text-[#27500a]" : "bg-[#faeeda] text-[#633806]"}`}>{accepted ? "Yours" : "Open"}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {r.materials.map((m) => <span key={m} className="rounded-full bg-mint px-2.5 py-1 text-[12.5px] font-medium text-forest">{materialLabel(m, prices)}</span>)}
            </div>
            {r.note && <p className="mt-2.5 text-[13.5px] text-body">“{r.note}”</p>}
            <div className="mt-4">
              {accepted ? (
                <button type="button" onClick={() => onStart(r)} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-forest text-sm font-semibold text-white hover:bg-forest-hover">
                  <Scale size={16} /> Weigh this pickup
                </button>
              ) : (
                <button type="button" disabled={busy === r.id} onClick={() => void accept(r)} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-forest text-sm font-semibold text-forest hover:bg-mint disabled:opacity-60">
                  {busy === r.id ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Accept request
                </button>
              )}
            </div>
          </article>
        );
      })}
      <button type="button" onClick={() => onStart(null)} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-white text-sm font-medium hover:bg-mint">
        <Plus size={16} /> Record a pickup without a request
      </button>
    </div>
  );
}

function Score({ me, onChanged, live }: { me: CollectorWaste; onChanged: () => Promise<void>; live: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const offer = me.loan_offer;
  const loan = me.loan;

  async function take() {
    setBusy(true);
    setError("");
    try {
      await acceptLoan();
      await onChanged();
    } catch (e) {
      setError(errorText(e, "The offer couldn't be accepted. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3.5">
      <section className={card}>
        <p className="text-[13px] font-medium text-body">Green Credit Score</p>
        <p className="mt-1 flex items-baseline gap-2.5">
          <span className="text-[56px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{me.score.toFixed(1)}</span>
          <span className="text-sm text-body">out of 100{me.band ? ` · ${me.band}` : ""}</span>
        </p>
        <div className="relative mt-6">
          <div className="flex h-3 overflow-hidden rounded-full">
            {BANDS.map((b) => <span key={b.name} style={{ width: `${b.to - b.from}%`, background: b.colour }} />)}
          </div>
          <span className="absolute -top-2 h-7 w-[3px] -translate-x-1/2 rounded bg-ink" style={{ left: `${Math.max(0, Math.min(100, me.score))}%` }} aria-hidden />
          <div className="mt-1.5 flex text-[11.5px] text-muted">
            {BANDS.map((b) => <span key={b.name} style={{ width: `${b.to - b.from}%` }} className={b.name === me.band ? "font-semibold text-ink" : ""}>{b.name}<span className="hidden sm:inline"> {b.from}+</span></span>)}
          </div>
        </div>
        <p className="mt-4 text-[13.5px] text-body">Built only from verified pickups: weighed, photographed and checked. A lender can read it as your work record.</p>

        {me.parts.length > 0 && (() => {
          const weakest = [...me.parts].filter((p) => p.name !== "repayment").sort((a, b) => a.value / a.max - b.value / b.max)[0];
          return (
            <div className="mt-5 border-t border-line pt-4">
              <ul className="space-y-2.5">
                {me.parts.map((p) => (
                  <li key={p.name} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_2.25rem] items-center gap-3 text-[13.5px]">
                    <span className={p === weakest ? "font-semibold" : ""}>{flagLabel(p.name)}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-mint-strong"><span className={`block h-full rounded-full ${p === weakest ? "bg-[#c98a00]" : "bg-leaf"}`} style={{ width: `${Math.max(0, Math.min(1, p.max > 0 ? p.value / p.max : 0)) * 100}%` }} /></span>
                    <span className="text-right font-semibold tabular-nums">{Math.round(p.value)}</span>
                  </li>
                ))}
              </ul>
              {weakest && <p className="mt-4 text-[13.5px]"><strong>{flagLabel(weakest.name)} is holding you back</strong> at {Math.round(weakest.value)} out of {weakest.max}. {ADVICE[weakest.name] ?? "Raise it and the score follows."}</p>}
            </div>
          );
        })()}
      </section>

      {offer && !loan && (
        <section className="rounded-2xl border border-leaf bg-white p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><Landmark size={18} className="text-leaf" /> Loan offer</p>
            {offer.illustrative && <span className="rounded-md bg-[#faeeda] px-2 py-0.5 text-xs font-medium text-[#633806]">Illustrative</span>}
          </div>
          <p className="mt-2 text-[30px] font-semibold leading-tight tracking-tight">{formatKobo(offer.amount_kobo)}</p>
          <p className="mt-1 text-sm text-body">{offer.purpose ? `For: ${offer.purpose.toLowerCase()}. ` : ""}Repaid over {offer.term_weeks} weeks from your collection income.</p>
          <p className="mt-2 text-xs text-muted">Illustrative amount and terms. A demonstration, not a real credit offer.</p>
          {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
          <button type="button" disabled={busy} onClick={() => void take()} className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest text-[15px] font-semibold text-white hover:bg-forest-hover disabled:opacity-60">
            {busy ? <LoaderCircle size={18} className="animate-spin" /> : <CheckCircle2 size={18} />} Accept offer
          </button>
        </section>
      )}

      {loan && (
        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><Landmark size={18} className="text-leaf" /> Your loan</p>
            <span className="rounded-md bg-[#e4f3d5] px-2 py-0.5 text-xs font-medium text-[#27500a]">{flagLabel(loan.status || "active")}</span>
          </div>
          <p className="mt-2 text-[26px] font-semibold leading-tight tracking-tight">{formatKobo(loan.principal_kobo)}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-mint-strong"><div className="h-full rounded-full bg-leaf" style={{ width: `${loan.principal_kobo > 0 ? Math.min(100, (loan.repaid_kobo / loan.principal_kobo) * 100) : 0}%` }} /></div>
          <p className="mt-2 text-sm text-body">{formatKobo(loan.repaid_kobo)} repaid · {formatKobo(Math.max(0, loan.principal_kobo - loan.repaid_kobo))} left</p>
          <p className="mt-2 text-xs text-muted">Illustrative terms{live ? "" : " · sample data"}.</p>
        </section>
      )}

      {!offer && !loan && (
        <section className={card}>
          <p className="flex items-center gap-2 text-[15px] font-semibold"><Landmark size={18} className="text-muted" /> No loan offer yet</p>
          <p className="mt-1 text-sm text-body">Keep recording verified pickups. An offer appears here when your score is high enough.</p>
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-line bg-white">
        <h3 className="border-b border-line px-4 py-3.5 text-[15px] font-semibold sm:px-5">Recent pickups</h3>
        {me.pickups.length === 0 ? <p className="px-5 py-8 text-center text-sm text-body">No pickups recorded yet.</p> : (
          <ul className="divide-y divide-line">
            {me.pickups.slice(0, 8).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                <span className="min-w-0"><span className="block truncate font-medium">{p.who}</span><span className="text-xs text-body">{wasteDate(p.at)} · {formatKg(p.kg)}</span></span>
                <span className="flex shrink-0 items-center gap-2.5"><span className="font-semibold">{formatKobo(p.kobo)}</span>{p.status && <PayoutPill status={p.status} />}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {me.sales.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-line bg-white">
          <h3 className="border-b border-line px-4 py-3.5 text-[15px] font-semibold sm:px-5">Sales to aggregators</h3>
          <ul className="divide-y divide-line">
            {me.sales.slice(0, 8).map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                <span className="min-w-0"><span className="block truncate font-medium">{s.what}</span><span className="text-xs text-body">{wasteDate(s.at)} · {formatKg(s.kg)}</span></span>
                <span className="shrink-0 font-semibold">{formatKobo(s.kobo)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
