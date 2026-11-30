"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Leaf, LoaderCircle, Recycle, Scale, TriangleAlert, Wallet } from "lucide-react";
import { Co2Text } from "@/components/Co2Text";
import { Kpi, PageHeader, Panel, Pill } from "@/components/household/ui";
import {
  errorText,
  flagLabel,
  formatKg,
  formatKobo,
  GRADE_COLOURS,
  loadHouseholdWaste,
  loadPickupRequests,
  loadPrices,
  materialLabel,
  requestPickup,
  wasteDate,
  type HouseholdWaste,
  type PickupRequest,
  type Price,
} from "@/lib/waste";
import { DataNote, GradeChange, GradeScale } from "./parts";

type State = { waste: HouseholdWaste; prices: Price[]; requests: PickupRequest[]; live: boolean };

export function PayoutPill({ status }: { status: string }) {
  const s = status.toLowerCase();
  if (s === "paid" || s === "success" || s === "successful") return <Pill tone="green"><CheckCircle2 size={12} /> Paid</Pill>;
  if (s === "held" || s === "blocked") return <Pill tone="amber">Held for review</Pill>;
  if (s === "failed") return <Pill tone="red">Retrying</Pill>;
  if (s === "none" || s === "") return <Pill tone="grey">No payout</Pill>;
  return <Pill tone="amber">Processing</Pill>;
}

const tomorrow = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

export function RecyclingPage() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [waste, prices, requests] = await Promise.all([loadHouseholdWaste(), loadPrices(), loadPickupRequests()]);
      setState({ waste: waste.data, prices: prices.data, requests: requests.data, live: waste.live && prices.live });
      setError("");
    } catch (e) {
      setError(errorText(e, "Your recycling couldn't be loaded. Refresh to try again."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!state) {
    return (
      <>
        <PageHeader title="Recycling" description="Sort your waste, get it weighed, get paid per kilo." />
        <Panel>
          {error ? <p className="text-sm text-red-800">{error}</p> : <p className="flex items-center gap-2 text-sm text-body"><LoaderCircle size={16} className="animate-spin" /> Loading</p>}
        </Panel>
      </>
    );
  }

  const { waste, prices, requests, live } = state;
  const improved = waste.grade_before && waste.grade_before !== waste.grade;
  const open = requests.filter((r) => !["done", "completed", "cancelled", "closed"].includes(r.status.toLowerCase()));

  return (
    <>
      <PageHeader title="Recycling" description="Sort your waste, a collector weighs it at your door, and you're paid per kilo into your wallet." />
      <DataNote live={live} />

      <section className="grid gap-5 rounded-2xl border border-line bg-white p-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] xl:items-center">
        <div>
          <p className="text-[13px] font-medium text-body">Waste Climate Grade</p>
          <div className="mt-3 flex items-center gap-4">
            <GradeChange before={waste.grade_before} after={waste.grade} size={72} />
            <p className="text-[15px] leading-snug">
              {improved ? <>You moved from <strong>{waste.grade_before}</strong> to <strong>{waste.grade}</strong>.</> : <>Your home is grade <strong>{waste.grade}</strong>.</>}
              <span className="mt-0.5 block text-[13px] text-body">A is best. The more you sort and recycle, the higher you climb.</span>
            </p>
          </div>
          <div className="mt-4 max-w-[360px]"><GradeScale grade={waste.grade} /></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Kpi icon={Wallet} label="Earned" value={formatKobo(waste.earned_kobo)} detail="Paid into your wallet" />
          <Kpi icon={Scale} label="Recycled" value={formatKg(waste.verified_kg)} detail="Weighed and checked" />
          <Kpi icon={Leaf} label="Avoided" value={<Co2Text text={`${waste.co2e_avoided_kg.toLocaleString("en-NG", { maximumFractionDigits: 1 })} kg CO₂e`} />} detail="CO₂e avoided, not credits" />
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Panel title="Request a pickup" description="Tell us what you've sorted. A collector nearby accepts and comes to weigh it.">
          <RequestForm prices={prices} onSent={load} live={live} />
          {open.length > 0 && (
            <ul className="mt-5 space-y-2 border-t border-line pt-4">
              {open.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-[#fbfcfa] px-3.5 py-2.5 text-[13.5px]">
                  <span>
                    <span className="font-medium">{r.materials.map((m) => materialLabel(m, prices)).join(", ") || "Pickup"}</span>
                    <span className="text-body"> · {wasteDate(r.preferred_date)}</span>
                  </span>
                  {r.status.toLowerCase() === "accepted" ? <Pill tone="green">Collector coming</Pill> : <Pill tone="amber">Waiting for a collector</Pill>}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="What we pay per kilo" description="Illustrative prices" flush>
          <ul className="divide-y divide-line">
            {prices.map((p) => (
              <li key={p.material} className="flex items-center justify-between px-5 py-3 text-sm">
                <span>{p.label}</span>
                <span className="font-semibold">{p.kobo_per_kg > 0 ? `${formatKobo(p.kobo_per_kg)} / kg` : <span className="font-normal text-body">Collected free</span>}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Panel title="Your weekly trend" description="Kilos recycled each week, with that week's grade">
          <WeeklyChart weekly={waste.weekly} />
        </Panel>
        <Panel title="By material" flush>
          {waste.by_material.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-body">Nothing weighed yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {waste.by_material.map((m) => (
                <li key={m.material} className="flex items-center justify-between px-5 py-3 text-sm">
                  <span>{materialLabel(m.material, prices)}</span>
                  <span className="text-right"><span className="font-semibold">{formatKg(m.kg)}</span><span className="block text-xs text-body">{formatKobo(m.kobo)}</span></span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Pickup history" description="Every bag a collector weighed at your door" flush>
        {waste.pickups.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-body">No pickups yet. Request your first one above.</p>
        ) : (
          <ul className="divide-y divide-line">
            {waste.pickups.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{wasteDate(p.at)} <span className="font-normal text-body">· collected by {p.collector_name}</span></p>
                  <p className="mt-0.5 text-[13px] text-body">
                    {p.items.map((i, n) => (
                      <span key={n}>
                        {n > 0 && ", "}
                        {materialLabel(i.material, prices)} {formatKg(i.kg)}
                        {i.missorted && <span className="text-[#8a5a00]"> (mixed in)</span>}
                      </span>
                    ))}
                  </p>
                  {p.fraud_flags.length > 0 && (
                    <p className="mt-1 flex items-center gap-1.5 text-[12.5px] text-[#8a5a00]"><TriangleAlert size={13} /> Being checked: {p.fraud_flags.map(flagLabel).join(", ")}</p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold">{formatKobo(p.payout_kobo)}</span>
                  <PayoutPill status={p.payout_status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

export function RequestForm({ prices, onSent, live }: { prices: Price[]; onSent: () => Promise<void>; live: boolean }) {
  const [materials, setMaterials] = useState<string[]>([]);
  const [date, setDate] = useState(tomorrow);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const toggle = (m: string) => setMaterials((list) => (list.includes(m) ? list.filter((x) => x !== m) : [...list, m]));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (materials.length === 0) {
      setMessage({ ok: false, text: "Pick at least one thing to collect." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await requestPickup({ materials, preferred_date: date, note: note.trim() });
      setMaterials([]);
      setNote("");
      setMessage({ ok: true, text: live ? "Request sent. You'll see it below until a collector accepts." : "Sample request added. It isn't saved." });
      await onSent();
    } catch (e) {
      setMessage({ ok: false, text: errorText(e, "Your request couldn't be sent. Try again.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset>
        <legend className="text-[13px] font-medium text-body">What have you sorted?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {prices.map((p) => {
            const on = materials.includes(p.material);
            return (
              <button key={p.material} type="button" aria-pressed={on} onClick={() => toggle(p.material)}
                className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-medium transition ${on ? "border-forest bg-forest text-white" : "border-line bg-white text-ink hover:bg-mint"}`}>
                {on && <CheckCircle2 size={14} />} {p.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
        <label className="block text-[13px] font-medium text-body">
          Preferred day
          <input type="date" required value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)}
            className="mt-1.5 block h-11 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-leaf" />
        </label>
        <label className="block text-[13px] font-medium text-body">
          Note for the collector (optional)
          <input type="text" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Gate colour, best time, landmark"
            className="mt-1.5 block h-11 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-leaf" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-lg bg-forest px-5 text-sm font-semibold text-white hover:bg-forest-hover disabled:opacity-60">
          {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Recycle size={16} />} Request pickup
        </button>
        {message && <p role="status" className={`text-sm ${message.ok ? "text-leaf" : "text-red-800"}`}>{message.text}</p>}
      </div>
    </form>
  );
}

export function WeeklyChart({ weekly }: { weekly: HouseholdWaste["weekly"] }) {
  if (weekly.length === 0) return <p className="py-8 text-center text-sm text-body">Your trend starts with your first pickup.</p>;
  const weeks = weekly.slice(-12);
  const max = Math.max(...weeks.map((w) => w.kg), 1);
  return (
    <div className="flex h-[190px] items-end gap-2 sm:gap-3" role="img" aria-label={`Kilos recycled per week: ${weeks.map((w) => `${wasteDate(w.week)} ${w.kg} kg grade ${w.grade}`).join("; ")}`}>
      {weeks.map((w) => (
        <div key={w.week} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
          <span className="text-[11px] font-medium text-body">{w.kg.toLocaleString("en-NG", { maximumFractionDigits: 1 })}</span>
          <span className="w-full max-w-[44px] rounded-t-md" style={{ height: `${Math.max(4, (w.kg / max) * 110)}px`, background: GRADE_COLOURS[w.grade] ?? "#14683f" }} />
          <span className="flex h-5 w-5 items-center justify-center rounded text-[11px] font-semibold text-white" style={{ background: GRADE_COLOURS[w.grade] ?? "#6b7872" }}>{w.grade || "–"}</span>
          <span className="truncate text-[10.5px] text-muted">{w.week.length >= 10 ? new Date(`${w.week.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : w.week}</span>
        </div>
      ))}
    </div>
  );
}
