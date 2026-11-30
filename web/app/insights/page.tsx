import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { PublicFrame } from "@/components/waste/public/PublicFrame";

export const metadata: Metadata = {
  title: "Who gets formal credit? | KlimateX Waste",
  description: "What Global Findex 2025 says about formal borrowing in Sub-Saharan Africa, and how KlimateX Waste uses it.",
};

/* The files in public/data/access_model are the trained model's own reports, read when the site is built. */
const dir = join(process.cwd(), "public", "data", "access_model");
const read = (name: string) => readFileSync(join(dir, name), "utf8");

function csv(name: string): Record<string, string>[] {
  const split = (line: string) => (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).slice(0, -1).map((cell) => cell.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'));
  const [head, ...rows] = read(name).trim().split(/\r?\n/);
  const keys = split(head);
  return rows.map((row) => Object.fromEntries(split(row).map((cell, i) => [keys[i], cell])));
}

type Scores = { auc: number; auc_ci95?: [number, number] };
type Outcome = {
  base_rate: number;
  validation: Record<string, { random_split: Scores; grouped_cv: Scores }>;
  nigeria_held_out?: { auc: number; n: number };
  top_drivers: { feature: string; label: string }[];
};

const OUTCOMES: [string, string, string][] = [
  ["borrowed_formal", "Borrowed formally", "From a bank, similar institution or mobile money provider, past 12 months. Used for the lender 2x2."],
  ["account", "Has an account", "At a bank, similar institution or mobile money provider."],
  ["saved_formal", "Saved formally", "At a financial institution or with mobile money, past 12 months."],
  ["digital_payment", "Made or received a digital payment", "Past 12 months."],
];

type Summary = {
  source: { name: string; ref: string; url: string; doi: string; fieldwork_year: number };
  scope: string;
  rows_modelled: number;
  economies_modelled: number;
  rows_test: number;
  target: string;
  target_rate_weighted: number;
  shipped_model?: string;
  outcomes?: Record<string, Outcome>;
  // The report has had two layouts; both are read so a retrain doesn't break the page.
  metrics: {
    random_split?: { auc: number; calibration_gap: number };
    grouped_cv_by_country?: { auc: number };
    within_country_auc_median?: number;
    without_digital_pay?: { random_split: { auc: number } };
    gradient_boosting_calibrated?: { auc: number };
    logistic_without_digital_pay?: { auc: number };
    nigeria_held_out_country: { auc: number; n: number };
    within_country_auc?: { median: number };
    calibration_mean_abs_gap?: number;
  };
  notes: string[];
};

/** Each driver worded as an association, never a cause. */
const DRIVER_TEXT: Record<string, string> = {
  digital_pay: "People who made or received a digital payment are far more likely to have borrowed formally. Part of this is built in: a mobile money loan needs a mobile money account.",
  country: "Where someone lives is associated with large differences, even between people with similar profiles.",
  internet: "Internet use is associated with more formal borrowing.",
  emp_in: "Being in the workforce is associated with more formal borrowing.",
  mobile: "Owning a mobile phone is associated with more formal borrowing.",
  age: "Formal borrowing varies with age.",
  inc_q: "Higher household income is associated with more formal borrowing.",
  educ: "More schooling is associated with more formal borrowing.",
  urban: "Living in a town or city shows a small association.",
  female: "Sex adds little once the other factors are known, though women borrow formally less often in most countries.",
};

const two = (v: number) => (Math.round(v * 100 + 1e-9) / 100).toFixed(2);
const pct = (v: string | number, digits = 0) => `${(Number(v) * 100).toFixed(digits)}%`;

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-5">
      <p className="text-[28px] font-semibold tracking-tight text-forest">{value}</p>
      <p className="mt-1 text-[13px] leading-snug text-body">{label}</p>
    </div>
  );
}

export default function InsightsPage() {
  const s = JSON.parse(read("summary.json")) as Summary;
  const drivers = csv("drivers_shap.csv");
  const top = Number(drivers[0].mean_abs_shap);
  const countries = csv("country_comparison.csv").filter((c) => c.region.startsWith("Sub-Saharan")).sort((a, b) => Number(b.formal_borrowing) - Number(a.formal_borrowing));
  const maxBorrow = Number(countries[0].formal_borrowing);
  const fairness = csv("fairness_by_sex_income.csv").filter((r) => r.inc_q !== "missing" && (!r.outcome || r.outcome === "borrowed_formal"));
  const m = s.metrics;
  const auc = m.random_split?.auc ?? m.gradient_boosting_calibrated?.auc ?? 0;
  const grouped = m.grouped_cv_by_country?.auc ?? null;
  const within = m.within_country_auc_median ?? m.within_country_auc?.median ?? 0;
  const gap = m.random_split?.calibration_gap ?? m.calibration_mean_abs_gap ?? 0;
  const noDigital = m.without_digital_pay?.random_split.auc ?? m.logistic_without_digital_pay?.auc ?? null;
  const target = s.target.replace(/\s*\(`[^`]*`\)/g, "").replace(/\.$/, "");

  return (
    <PublicFrame footnote={`Source: ${s.source.name}, ${s.source.ref}. Survey fieldwork ${s.source.fieldwork_year}. Findings are associations in survey data, not causes. KlimateX Waste pilot data shown elsewhere on this site is synthetic.`}>
      <p className="mt-4 text-xs font-medium uppercase tracking-[0.16em] text-leaf">Insights · real survey data</p>
      <h1 className="mt-2 text-[34px] font-semibold leading-tight tracking-[-0.025em] sm:text-[42px]">Who gets formal credit?</h1>
      <p className="mt-3 max-w-[720px] text-[16px] leading-[1.55] text-body">
        We trained a model on {s.rows_modelled.toLocaleString("en-NG")} adults in {s.economies_modelled} Sub-Saharan African economies from the World Bank&apos;s Global Findex 2025. It estimates how likely a person is to borrow from a bank, similar institution or mobile money provider. Only {pct(s.target_rate_weighted)} did in the past year.
      </p>
      <p className="mt-2 max-w-[720px] text-[16px] leading-[1.55] text-body">
        KlimateX Waste pairs that estimate with a green score from verified recycling. People who score high on recycling and low on access are <strong className="text-ink">green but invisible</strong>: a lender can see them here first.
      </p>

      <section aria-label="Model quality" className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Figure value={two(auc)} label={`AUC on ${s.rows_test.toLocaleString("en-NG")} held-out respondents. 0.5 is a coin toss, 1.0 is perfect.`} />
        <Figure value={two(m.nigeria_held_out_country.auc)} label={`AUC on Nigeria when the model never saw Nigeria (${m.nigeria_held_out_country.n.toLocaleString("en-NG")} respondents).`} />
        {grouped !== null ? (
          <Figure value={two(grouped)} label="AUC when every country is scored by a model that never saw it. The harder test." />
        ) : (
          <Figure value={two(within)} label="Median AUC inside a single country. The harder, fairer test." />
        )}
        <Figure value={`${(gap * 100).toFixed(1)} pts`} label={`Average gap between predicted and actual borrowing rates. Median AUC inside one country: ${two(within)}.`} />
      </section>

      {s.outcomes && (
        <section className="mt-6 rounded-2xl border border-line bg-white">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-[17px] font-semibold tracking-tight">Four outcomes, three tests each</h2>
            <p className="mt-0.5 max-w-[820px] text-[13px] text-body">
              AUC for each model. Random split mixes people from every country. Grouped by country scores each country with a model that never saw it, so it is lower and more honest. Nigeria held out is one such country. Brackets are 95% intervals.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[13.5px]">
              <thead className="bg-[#fafbf9] text-[12px] text-muted">
                <tr><th className="px-5 py-3 font-semibold">Outcome</th><th className="px-3 py-3 text-right font-semibold">Share of adults</th><th className="px-3 py-3 text-right font-semibold">Random split</th><th className="px-3 py-3 text-right font-semibold">Grouped by country</th><th className="px-3 py-3 text-right font-semibold">Nigeria held out</th><th className="px-5 py-3 font-semibold">Most strongly associated with</th></tr>
              </thead>
              <tbody>
                {OUTCOMES.filter(([key]) => s.outcomes?.[key]).map(([key, label, note]) => {
                  const o = s.outcomes![key];
                  const v = o.validation[s.shipped_model ?? ""] ?? Object.values(o.validation)[0];
                  const ci = (x: Scores) => (x.auc_ci95 ? <span className="block text-[11.5px] font-normal text-muted">{x.auc_ci95[0].toFixed(2)} to {x.auc_ci95[1].toFixed(2)}</span> : null);
                  return (
                    <tr key={key} className={`border-t border-line align-top ${key === "borrowed_formal" ? "bg-[#f6f9f5]" : ""}`}>
                      <td className="px-5 py-3"><span className="block font-semibold">{label}</span><span className="block max-w-[300px] text-[12px] text-body">{note}</span></td>
                      <td className="px-3 py-3 text-right tabular-nums">{pct(o.base_rate)}</td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">{v.random_split.auc.toFixed(3)}{ci(v.random_split)}</td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">{v.grouped_cv.auc.toFixed(3)}{ci(v.grouped_cv)}</td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">{o.nigeria_held_out ? o.nigeria_held_out.auc.toFixed(3) : "–"}</td>
                      <td className="px-5 py-3 text-body">{o.top_drivers.slice(0, 3).map((d) => d.label).join("; ")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-5 py-3 text-[12.5px] text-body">Formal borrowing is the hardest of the four to predict, and the Nigeria number is the weakest on this page. We show it because the lender view depends on it: treat the estimate as a screening signal, not a lending rule.</p>
        </section>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section className="rounded-2xl border border-line bg-white p-5">
          <h2 className="text-[17px] font-semibold tracking-tight">What is associated with formal borrowing</h2>
          <p className="mt-0.5 text-[13px] text-body">Bars show how much each factor moves the model&apos;s estimate (mean absolute SHAP), relative to the strongest.</p>
          <ol className="mt-4 space-y-3.5">
            {drivers.map((d) => (
              <li key={d.key}>
                <div className="flex items-baseline justify-between gap-3 text-[14px]"><span className="font-medium">{d.feature}</span><span className="tabular-nums text-muted">{Number(d.mean_abs_shap).toFixed(2)}</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#eef3ec]"><div className="h-full rounded-full bg-leaf" style={{ width: `${(Number(d.mean_abs_shap) / top) * 100}%` }} /></div>
                {DRIVER_TEXT[d.key] && <p className="mt-1 text-[12.5px] leading-snug text-body">{DRIVER_TEXT[d.key]}</p>}
              </li>
            ))}
          </ol>
          <p className="mt-4 rounded-lg bg-mint px-3.5 py-2.5 text-[12.5px] text-body">{noDigital !== null && `Without the digital payments question the AUC falls to ${two(noDigital)}. `}A paid recycling wallet is a digital payment trail, which is why we start there.</p>
        </section>

        <section className="rounded-2xl border border-line bg-white">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-[17px] font-semibold tracking-tight">Formal borrowing by country</h2>
            <p className="mt-0.5 text-[13px] text-body">Share of adults who borrowed formally in the past year. Sub-Saharan Africa, survey-weighted.</p>
          </div>
          <div className="max-h-[640px] overflow-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 bg-[#fafbf9] text-[12px] text-muted"><tr><th className="px-5 py-2.5 font-semibold">Country</th><th className="px-3 py-2.5 font-semibold">Borrowed formally</th><th className="px-3 py-2.5 text-right font-semibold">Digital payments</th><th className="px-5 py-2.5 text-right font-semibold">Men minus women</th></tr></thead>
              <tbody>
                {countries.map((c) => (
                  <tr key={c.country} className={`border-t border-line ${c.country === "NGA" ? "bg-[#e4f3d5] font-semibold" : ""}`}>
                    <td className="px-5 py-2">{c.economy}</td>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2"><span className="h-1.5 w-20 overflow-hidden rounded-full bg-[#eef3ec]"><span className="block h-full bg-leaf" style={{ width: `${(Number(c.formal_borrowing) / maxBorrow) * 100}%` }} /></span><span className="tabular-nums">{pct(c.formal_borrowing, 1)}</span></span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{pct(c.digital_payment)}</td>
                    <td className="px-5 py-2 text-right tabular-nums">{Number(c.gender_gap_pp) > 0 ? "+" : ""}{Number(c.gender_gap_pp).toFixed(1)} pts</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-white p-5">
          <h2 className="text-[17px] font-semibold tracking-tight">Does it treat women and poorer households fairly?</h2>
          <p className="mt-0.5 text-[13px] text-body">Predicted against actual borrowing on held-out respondents, by sex and household income fifth (1 is poorest).</p>
          <table className="mt-3 w-full text-left text-[13px]">
            <thead className="text-[12px] text-muted"><tr><th className="py-2 font-semibold">Group</th><th className="py-2 text-right font-semibold">Predicted</th><th className="py-2 text-right font-semibold">Actual</th><th className="py-2 text-right font-semibold">People</th></tr></thead>
            <tbody>
              {fairness.map((r) => (
                <tr key={`${r.female}-${r.inc_q}`} className="border-t border-line">
                  <td className="py-1.5">{r.female === "1" ? "Women" : "Men"}, income fifth {r.inc_q}</td>
                  <td className="py-1.5 text-right tabular-nums">{pct(r.pred, 1)}</td>
                  <td className="py-1.5 text-right tabular-nums">{pct(r.actual, 1)}</td>
                  <td className="py-1.5 text-right tabular-nums text-body">{Number(r.n).toLocaleString("en-NG")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5">
          <h2 className="text-[17px] font-semibold tracking-tight">Read this before you trust it</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-[13.5px] leading-snug text-body">
            {s.notes.map((note) => <li key={note}>{note}</li>)}
            <li>Green scores come from KlimateX Waste pilot data, which is synthetic. Loan terms shown in the product are illustrative.</li>
          </ul>
          <p className="mt-4 text-[13px] text-body">
            Data: <a href={s.source.url} className="font-medium text-leaf hover:underline">{s.source.name}</a> (<a href={s.source.doi} className="font-medium text-leaf hover:underline">DOI</a>). Target: {target.toLowerCase()}.
          </p>
          <p className="mt-3 text-[13px]"><Link href="/app/?as=work" className="font-medium text-leaf hover:underline">Sign in as a lender to see the 2x2</Link></p>
        </section>
      </div>
    </PublicFrame>
  );
}
