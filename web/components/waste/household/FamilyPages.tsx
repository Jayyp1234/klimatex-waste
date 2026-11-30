"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Leaf, LoaderCircle, LogOut, Phone, Scale, TriangleAlert, Wallet } from "lucide-react";
import { Co2Text } from "@/components/Co2Text";
import { Kpi, PageHeader, Panel, Pill, ViewAll } from "@/components/household/ui";
import { api, signOut } from "@/lib/api";
import { formatPhone, realEmail } from "@/lib/payout";
import { errorText, flagLabel, formatKg, formatKobo, materialLabel, wasteDate, type HouseholdPickup, type Price } from "@/lib/waste";
import { Figure, GradeLadder, Ledger, MixBar, QuietNote, WeeklyBars } from "./parts";
import { RequestForm } from "./RecyclingPage";
import { BASE, useFamily } from "./RecyclingShell";

const section = "rounded-2xl bg-white p-5 sm:p-7";
const h2 = "text-[17px] font-semibold tracking-tight";

function OpenRequests() {
  const { requests, prices } = useFamily();
  const open = requests.filter((r) => !["done", "completed", "cancelled", "closed", "collected"].includes(r.status.toLowerCase()));
  if (open.length === 0) return null;
  return (
    <ul className="mt-6 divide-y divide-line border-t border-line text-[13.5px]">
      {open.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
          <span><span className="font-medium">{r.materials.map((m) => materialLabel(m, prices)).join(", ") || "Pickup"}</span><span className="text-body"> · {wasteDate(r.preferred_date)}</span></span>
          <span className="inline-flex items-center gap-1.5 text-body"><span className={`h-1.5 w-1.5 rounded-full ${r.status.toLowerCase() === "accepted" ? "bg-[#2f8f2f]" : "bg-[#c98a00]"}`} />{r.status.toLowerCase() === "accepted" ? "Collector coming" : "Waiting for a collector"}</span>
        </li>
      ))}
    </ul>
  );
}

function useSince() {
  const { waste } = useFamily();
  const first = waste.pickups.map((p) => p.at.slice(0, 10)).filter(Boolean).sort()[0];
  return first ? new Date(`${first}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : null;
}

/* ───────────────────────── Home ───────────────────────── */

export function HomePage() {
  const { user, waste, prices, live, reload } = useFamily();
  const since = useSince();
  const improved = waste.grade_before && waste.grade_before !== waste.grade;
  const verified = waste.pickups.filter((p) => p.fraud_flags.length === 0).length;
  return (
    <>
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Welcome back, {user.name}</h1>
        <QuietNote live={live} />
      </div>

      <section className={`${section} grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12`}>
        <div>
          <p className="text-[12.5px] font-medium text-body">Waste Climate Grade</p>
          <p className="mt-1 text-[22px] font-semibold leading-tight tracking-tight">
            {improved ? <>You moved from {waste.grade_before} to {waste.grade}.</> : <>Your home is grade {waste.grade}.</>}
          </p>
          <p className="mt-1 max-w-[440px] text-[14px] text-body">
            A is best. Every sorted bag a collector weighs moves you up{waste.potential_grade && waste.potential_grade < waste.grade ? `, and grade ${waste.potential_grade} is within reach` : ""}.
          </p>
          <div className="mt-5 max-w-[460px]"><GradeLadder grade={waste.grade} before={waste.grade_before} target={waste.potential_grade} score={waste.grade_score} /></div>
          <Link href={`${BASE}certificate/`} className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-medium text-leaf hover:underline">View certificate <ArrowRight size={15} /></Link>
        </div>
        <div className="flex flex-col justify-center gap-7 border-line lg:border-l lg:pl-12">
          <Figure label="Earned" value={formatKobo(waste.earned_kobo)} note={since ? `Into your wallet since ${since}` : "Paid into your wallet after each pickup"} />
          <Figure label="Recycled" value={waste.verified_kg.toLocaleString("en-NG", { maximumFractionDigits: 1 })} unit="kg" note={`Weighed at your door over ${verified} pickup${verified === 1 ? "" : "s"}`} />
          <Figure label={<Co2Text text="CO₂e avoided" />} value={waste.co2e_avoided_kg.toLocaleString("en-NG", { maximumFractionDigits: 1 })} unit={<Co2Text text="kg CO₂e" />} note="An estimate of emissions avoided, not credits" />
        </div>
      </section>

      <section className={section}>
        <h2 className={h2}>Request a pickup</h2>
        <p className="mb-5 mt-1 text-[14px] text-body">Tell us what you&apos;ve sorted. A collector nearby accepts and comes to weigh it.</p>
        <RequestForm prices={prices} onSent={reload} live={live} />
        <OpenRequests />
      </section>

      <section className={section}>
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 className={h2}>Recent pickups</h2>
          <Link href={`${BASE}pickups/`} className="inline-flex items-center gap-1 text-[13.5px] font-medium text-leaf hover:underline">All pickups <ArrowRight size={14} /></Link>
        </div>
        <Ledger pickups={waste.pickups.slice(0, 4)} prices={prices} empty="No pickups yet. Request your first one above." />
      </section>
    </>
  );
}

/* ───────────────────────── Pickups ───────────────────────── */

export function PickupsPage() {
  const { waste, prices, live, reload } = useFamily();
  return (
    <>
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Pickups</h1>
        <QuietNote live={live} />
      </div>
      <section className={section}>
        <h2 className={h2}>Request a pickup</h2>
        <p className="mb-5 mt-1 text-[14px] text-body">Pick what you&apos;ve sorted and a day that suits you.</p>
        <RequestForm prices={prices} onSent={reload} live={live} />
        <OpenRequests />
      </section>
      <section className={section}>
        <h2 className={h2}>Pickup history</h2>
        <p className="mb-4 mt-1 text-[14px] text-body">Every bag a collector weighed at your door. Weights are in kilos.</p>
        <Ledger pickups={waste.pickups} prices={prices} empty="No pickups yet. Request your first one above." />
      </section>
    </>
  );
}

/* ───────────────────────── Earnings ───────────────────────── */

export function EarningsPage() {
  const { waste, prices, live } = useFamily();
  const since = useSince();
  const paid = waste.pickups.filter((p) => p.payout_kobo > 0);
  const held = waste.pickups.filter((p) => p.fraud_flags.length > 0).length;
  return (
    <>
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Earnings</h1>
        <QuietNote live={live} />
      </div>
      <section className={`${section} grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-12`}>
        <div className="flex flex-col gap-7">
          <Figure label="Earned so far" value={formatKobo(waste.earned_kobo)} note={<>{since ? `Since ${since}. ` : ""}<Link href={`${BASE}settings/payments/`} className="text-leaf hover:underline">Where we pay you</Link></>} />
          <Figure label="Recycled" value={waste.verified_kg.toLocaleString("en-NG", { maximumFractionDigits: 1 })} unit="kg" note={`${paid.length} paid pickup${paid.length === 1 ? "" : "s"}${held ? `, ${held} being checked` : ""}`} />
        </div>
        <div className="min-w-0 border-line lg:border-l lg:pl-12">
          <h2 className={h2}>Kilos recycled each week</h2>
          <p className="mb-3 mt-1 text-[13px] text-body">Bar colour is that week&apos;s grade.</p>
          <WeeklyBars weekly={waste.weekly} />
        </div>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className={section}>
          <h2 className={`${h2} mb-4`}>Where it came from</h2>
          <MixBar rows={waste.by_material} prices={prices} />
        </section>
        <section className={section}>
          <h2 className={h2}>What we pay per kilo</h2>
          <p className="mt-1 text-[13px] text-body">Illustrative prices, not market prices.</p>
          <ul className="mt-3 divide-y divide-line text-sm">
            {prices.map((p) => (
              <li key={p.material} className="flex items-center justify-between py-2">
                <span>{p.label}</span>
                <span className="font-semibold tabular-nums">{p.kobo_per_kg > 0 ? `${formatKobo(p.kobo_per_kg)} / kg` : <span className="font-normal text-body">Collected free</span>}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section className={section}>
        <h2 className={`${h2} mb-4`}>Payments</h2>
        <Ledger pickups={paid} prices={prices} empty="No payments yet." />
      </section>
    </>
  );
}

/* ───────────────────────── Notifications ───────────────────────── */

export function NotificationsPage() {
  const { waste, requests, prices } = useFamily();
  const notes = [
    ...waste.pickups.map((p) => ({
      id: `p${p.id}`,
      at: p.at,
      ok: p.fraud_flags.length === 0,
      title: p.fraud_flags.length ? "A pickup is being checked" : p.payout_kobo > 0 ? `${formatKobo(p.payout_kobo)} paid to you` : "Pickup recorded",
      body: p.fraud_flags.length
        ? `${p.collector_name}'s pickup needs a second look (${p.fraud_flags.map(flagLabel).join(", ").toLowerCase()}). You're paid once it's cleared.`
        : `${p.collector_name} weighed ${formatKg(p.items.reduce((s, i) => s + i.kg, 0))} at your door.`,
    })),
    ...requests.filter((r) => r.status.toLowerCase() === "accepted").map((r) => ({
      id: `r${r.id}`,
      at: r.preferred_date ?? "",
      ok: true,
      title: "A collector accepted your request",
      body: `${r.materials.map((m) => materialLabel(m, prices)).join(", ")} on ${wasteDate(r.preferred_date)}.`,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      <PageHeader title="Notifications" description="Payments, pickups and anything that needs a second look." />
      <Panel flush>
        {notes.length === 0 ? <p className="px-5 py-10 text-center text-sm text-body">All clear. Nothing to tell you yet.</p> : (
          <ul className="divide-y divide-line">
            {notes.map((n) => (
              <li key={n.id} className="flex gap-3 px-5 py-3.5">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${n.ok ? "bg-[#e4f3d5] text-[#27500a]" : "bg-[#faeeda] text-[#633806]"}`}>{n.ok ? <CheckCircle2 size={16} /> : <TriangleAlert size={16} />}</span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{n.title}</p>
                  <p className="text-[13px] text-body">{n.body}</p>
                  <p className="mt-0.5 text-xs text-muted">{wasteDate(n.at || null)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

/* ───────────────────────── Profile ───────────────────────── */

export function ProfilePage() {
  const { user, waste } = useFamily();
  const email = user.email ? realEmail(user.email) : null;
  return (
    <>
      <PageHeader title="Profile" description="Your account and where you're paid." />
      <Panel>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-body">Name</dt><dd className="mt-0.5 font-semibold">{user.name}</dd></div>
          <div><dt className="text-xs text-body">Phone</dt><dd className="mt-0.5 font-semibold">{user.phone ? formatPhone(user.phone) : "Not on file"}</dd></div>
          {email && <div><dt className="text-xs text-body">Email</dt><dd className="mt-0.5 font-semibold">{email}</dd></div>}
          <div><dt className="text-xs text-body">Waste Climate Grade</dt><dd className="mt-0.5 font-semibold">{waste.grade} · {formatKg(waste.verified_kg)} recycled</dd></div>
        </dl>
        <div className="mt-5 flex flex-wrap gap-2.5 border-t border-line pt-4">
          <Link href={`${BASE}settings/payments/`} className="inline-flex h-10 items-center gap-2 rounded-lg bg-forest px-4 text-[13.5px] font-semibold text-white hover:bg-forest-hover"><Wallet size={16} /> Payment details</Link>
          <button type="button" onClick={async () => { await signOut(); window.location.replace("/app/"); }} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-[13.5px] font-medium text-red-700 hover:bg-red-50"><LogOut size={16} /> Sign out</button>
        </div>
      </Panel>
      <p className="text-xs text-muted">We never ask for your PIN, card details or BVN by phone or SMS.</p>
    </>
  );
}

/* ───────────────────────── Help ───────────────────────── */

const FAQ = [
  ["How do I get paid for my waste?", "Sort it at home, then request a pickup. A collector weighs each material at your door and takes a photo. Once the checks pass, you're paid per kilo into your wallet, usually within minutes."],
  ["What can I recycle?", "Plastic, paper and cartons, cans and metal, glass, food scraps, garden waste and old electronics. The Earnings page shows what each one pays per kilo."],
  ["What is my Waste Climate Grade?", "A letter from A to G that shows how much of your waste is kept out of the dump. G means almost none, A means almost all. It moves up as your verified pickups add up."],
  ["What does CO₂e avoided mean?", "Waste that is recycled or composted releases less greenhouse gas than waste that is dumped or burned. We estimate the difference with published emission factors. It is an estimate of emissions avoided. It is not a carbon credit."],
  ["Why is a pickup being checked?", "Every pickup is checked before money moves: the weight, the photo and the place. If something looks unusual, our team looks at it first. Nothing is lost. You're paid as soon as it's cleared."],
  ["Why did I earn less than I expected?", "The scale sets the weight, not the app. If other waste was mixed into a sorted bag, that part is paid at a lower rate. Prices in this pilot are illustrative."],
  ["Is this real money and real data?", "This is a pilot. The pickup data you see is synthetic and labelled as such, and payments run through a bank sandbox."],
  ["Who can see my data?", "You, the collector who serves you and KlimateX Waste. Buyers of recycled material see totals and collection records, never your name or phone number."],
];

export function HelpPage() {
  return (
    <>
      <PageHeader title="Help" description="Plain answers about pickups, payments and your grade." />
      <Panel flush>
        <div className="divide-y divide-line">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group px-5 py-4">
              <summary className="cursor-pointer list-none text-[15px] font-medium marker:hidden">{q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-body">{a}</p>
            </details>
          ))}
        </div>
      </Panel>
      <Link href={`${BASE}support/`} className="inline-flex items-center gap-1.5 text-sm font-medium text-leaf hover:underline">Still stuck? Contact support <ArrowRight size={15} /></Link>
    </>
  );
}

/* ───────────────────────── Support ───────────────────────── */

type SupportRequest = { id: number; reference: string; subject: string; status: string; created_at: string };

// The server's topic codes, with the words a recycling family would use.
const TOPICS = [
  { id: "system", label: "A pickup problem" },
  { id: "payment", label: "A payment question" },
  { id: "certificate", label: "My grade looks wrong" },
  { id: "account", label: "Account and sign-in" },
  { id: "other", label: "Something else" },
];

export function SupportPage() {
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [topic, setTopic] = useState("system");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("app");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api<{ requests: SupportRequest[] }>("/api/support/requests").then((r) => setRequests(r.requests ?? [])).catch(() => undefined);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (subject.trim().length < 3 || message.trim().length < 10) {
      setNote({ ok: false, text: "Add a short title and at least a sentence about what happened." });
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const res = await api<{ request: SupportRequest }>("/api/support/requests", { method: "POST", body: { topic, subject: subject.trim(), message: message.trim(), contact, share_readings: false } });
      setRequests((r) => [res.request, ...r]);
      setSubject("");
      setMessage("");
      setNote({ ok: true, text: `Sent. Your reference is ${res.request.reference}.` });
    } catch (e) {
      setNote({ ok: false, text: errorText(e, "That didn't send. Try again.") });
    } finally {
      setBusy(false);
    }
  }

  const field = "mt-1.5 block w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-leaf";
  return (
    <>
      <PageHeader title="Contact support" description="Tell us what happened and we'll get back to you." />
      <Panel>
        <form onSubmit={submit} className="max-w-[620px] space-y-4">
          <label className="block text-[13px] font-medium text-body">What is this about?
            <select value={topic} onChange={(e) => setTopic(e.target.value)} className={`${field} h-11`}>{TOPICS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
          </label>
          <label className="block text-[13px] font-medium text-body">Short title
            <input value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} placeholder="For example: the collector didn't come" className={`${field} h-11`} />
          </label>
          <label className="block text-[13px] font-medium text-body">What happened?
            <textarea value={message} rows={5} maxLength={2000} onChange={(e) => setMessage(e.target.value)} className={`${field} py-2.5`} />
          </label>
          <label className="block text-[13px] font-medium text-body">How should we reply?
            <select value={contact} onChange={(e) => setContact(e.target.value)} className={`${field} h-11`}>
              <option value="app">Reply in the app</option>
              <option value="sms">Text me</option>
              <option value="call">Call me</option>
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-lg bg-forest px-5 text-sm font-semibold text-white hover:bg-forest-hover disabled:opacity-60">
              {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Phone size={16} />} Send to support
            </button>
            {note && <p role="status" className={`text-sm ${note.ok ? "text-leaf" : "text-red-800"}`}>{note.text}</p>}
          </div>
        </form>
      </Panel>
      {requests.length > 0 && (
        <Panel title="Your requests" flush>
          <ul className="divide-y divide-line">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <span><span className="font-medium">{r.subject}</span><span className="text-body"> · {r.reference} · {wasteDate(r.created_at)}</span></span>
                <Pill tone={r.status === "resolved" ? "green" : "amber"}>{r.status === "resolved" ? "Resolved" : r.status === "in_progress" ? "With the team" : "Received"}</Pill>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
