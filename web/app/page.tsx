import { readFileSync } from "node:fs";
import { join } from "node:path";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { DashboardTabs } from "@/components/waste/public/DashboardTabs";
import { BrowserFrame, PhoneFrame } from "@/components/waste/public/Frames";
import { ProofStrip } from "@/components/waste/public/ProofStrip";
import { links } from "@/lib/links";

const REPO = "https://github.com/Jayyp1234/klimatex-waste";

const steps = [
  { title: "Sort", text: "A household sorts into seven classes and asks for a pickup.", src: "/images/screens/step-sort.webp", alt: "Household screen with the waste climate grade and a pickup request form" },
  { title: "Weigh and photograph", text: "The collector weighs each bag and takes one photo. The scale sets the weight; AI only checks the sorting.", src: "/images/screens/step-weigh.webp", alt: "Collector screen for recording a weighed pickup" },
  { title: "Get paid and graded", text: "Once the checks pass, the household is paid per kilo into a wallet and its grade, A to G, is updated.", src: "/images/screens/step-paid.webp", alt: "Household earnings screen listing payouts" },
  { title: "Become bankable", text: "Verified pickups add up to a Green Credit Score. A lender can read it as a work record.", src: "/images/screens/step-bankable.webp", alt: "Collector score screen with the Green Credit Score and a loan offer" },
];

type Summary = {
  rows_modelled: number;
  economies_modelled: number;
  metrics: { random_split?: { auc: number }; grouped_cv_by_country?: { auc: number }; nigeria_held_out_country?: { auc: number }; gradient_boosting_calibrated?: { auc: number } };
};

const eyebrow = "text-[12px] font-medium uppercase tracking-[0.14em] text-leaf";
const h2 = "mt-3 text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] sm:text-[36px]";
const lead = "mt-3 max-w-[620px] text-[16px] leading-[1.55] text-body";
const two = (v: number) => (Math.round(v * 100 + 1e-9) / 100).toFixed(2);

export default function HomePage() {
  // Numbers come from the trained model's own report, read when the site is built.
  const model = JSON.parse(readFileSync(join(process.cwd(), "public", "data", "access_model", "summary.json"), "utf8")) as Summary;
  const aucs: [string, string][] = [
    [two(model.metrics.random_split?.auc ?? model.metrics.gradient_boosting_calibrated?.auc ?? 0), "random split"],
    ...(model.metrics.grouped_cv_by_country ? [[two(model.metrics.grouped_cv_by_country.auc), "whole countries held out"] as [string, string]] : []),
    ...(model.metrics.nigeria_held_out_country ? [[two(model.metrics.nigeria_held_out_country.auc), "Nigeria held out"] as [string, string]] : []),
  ];

  return (
    <div id="top" className="bg-white">
      <SiteHeader />

      <main>
        {/* 1. Hero */}
        <section className="overflow-hidden">
          <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)] lg:pb-16 lg:pt-14">
            <div>
              <p className={eyebrow}>A recycling wallet with a climate grade and a credit score</p>
              <h1 className="mt-4 text-[38px] font-semibold leading-[1.06] tracking-[-0.035em] sm:text-[50px]">
                Every other recycling app pays for waste. <span className="text-forest">We turn waste into a credit history.</span>
              </h1>
              <p className="mt-5 max-w-[500px] text-[17px] leading-[1.5] text-body">
                Each bag is weighed and photographed at the door. The household is paid, graded A to G, and the record becomes a score a bank can lend against.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={links.app} className="inline-flex items-center gap-2 rounded-lg bg-forest px-6 py-3.5 text-[15px] font-medium text-white transition-colors hover:bg-forest-hover">
                  Try the demo <ArrowRight size={17} />
                </a>
                <Link href="/insights/" className="rounded-lg border border-line bg-white px-6 py-3.5 text-[15px] font-medium transition-colors hover:bg-mint">See the model</Link>
              </div>
              <p className="mt-5 text-[12.5px] text-muted">Demo on synthetic pilot data. Prices and loan terms are illustrative.</p>
            </div>

            <div className="mx-auto w-full max-w-[640px] lg:relative lg:pb-24">
              <BrowserFrame src="/images/screens/hero-lender.webp" alt="The lender dashboard: a scatter plot of green score against access to credit, with the green but invisible group ranked beside it" width={1440} height={900} priority />
              <div className="relative z-10 -mt-10 flex items-end justify-between gap-4 px-3 lg:static lg:mt-0 lg:block lg:px-0">
                <PhoneFrame src="/images/screens/phone-household.webp" alt="The household home screen on a phone: the grade ladder, earnings and kilos recycled" priority className="!w-[34%] max-w-[150px] !rounded-[24px] !p-[5px] [&>div]:!rounded-[19px] lg:absolute lg:-left-12 lg:bottom-0 lg:!w-[132px]" />
                <figure className="kx-hero-cert w-[42%] max-w-[190px] overflow-hidden rounded-md border border-line bg-white shadow-[0_30px_60px_-25px_rgb(11_63_42/0.45)] lg:absolute lg:-right-6 lg:bottom-2 lg:w-[190px]">
                  <Image src="/images/screens/certificate.webp" alt="A Waste Climate Certificate with the A to G grade ladder" width={668} height={944} priority sizes="190px" className="block h-auto w-full" />
                </figure>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Proof */}
        <ProofStrip />

        {/* 3. How one bag moves */}
        <section id="how" aria-labelledby="how-title" className="scroll-mt-20 py-16 lg:py-24">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
            <p className={eyebrow}>How one bag moves</p>
            <h2 id="how-title" className={h2}>From the doorstep to a credit file, in four steps</h2>
            <ol className="mt-10 grid gap-x-8 gap-y-12 md:grid-cols-2">
              {steps.map((step, index) => (
                <li key={step.title}>
                  <BrowserFrame src={step.src} alt={step.alt} width={960} height={600} />
                  <p className="mt-5 text-[13px] font-medium tabular-nums text-leaf">Step {index + 1}</p>
                  <h3 className="mt-1 text-[20px] font-semibold tracking-tight">{step.title}</h3>
                  <p className="mt-1.5 max-w-[480px] text-[15px] leading-[1.5] text-body">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 4. Phones */}
        <section id="phone" aria-labelledby="phone-title" className="scroll-mt-20 border-t border-line bg-[#f6f8f5] py-16 lg:py-24">
          <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <p className={eyebrow}>In your pocket</p>
              <h2 id="phone-title" className={h2}>Built for the phone a collector already carries</h2>
              <p className={lead}>
                Households and collectors use KlimateX Waste in the phone&apos;s browser. There is nothing to install and no app store: open the link, sign in with a phone number, and it works on a small screen.
              </p>
              <ul className="mt-6 space-y-3 text-[15px] text-body">
                <li><strong className="font-medium text-ink">Collector.</strong> Accept a request, weigh, photograph, done. The score and the loan offer are one tap away.</li>
                <li><strong className="font-medium text-ink">Household.</strong> The grade, what was earned, and a certificate to download.</li>
              </ul>
            </div>
            <div className="flex items-start justify-center gap-5 sm:gap-8">
              <PhoneFrame src="/images/screens/phone-collector.webp" alt="The collector's screen on a phone" className="!w-[44vw] max-w-[236px]" />
              <PhoneFrame src="/images/screens/phone-household.webp" alt="The household's home screen on a phone" className="mt-10 !w-[44vw] max-w-[236px]" />
            </div>
          </div>
        </section>

        {/* 5. Dashboards */}
        <section id="screens" aria-labelledby="screens-title" className="scroll-mt-20 py-16 lg:py-24">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
            <p className={eyebrow}>For the people who decide</p>
            <h2 id="screens-title" className={h2}>One record, read three ways</h2>
            <DashboardTabs />
          </div>
        </section>

        {/* 6. Model */}
        <section id="model" aria-labelledby="model-title" className="scroll-mt-20 bg-forest py-16 text-white lg:py-20">
          <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <div>
              <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-lime">The model · real survey data</p>
              <h2 id="model-title" className="mt-3 text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] sm:text-[34px]">Digital payments are the factor most strongly associated with formal borrowing</h2>
              <p className="mt-3 max-w-[560px] text-[16px] leading-[1.55] text-white/80">
                Found in the World Bank&apos;s Global Findex 2025: {model.rows_modelled.toLocaleString("en-NG")} adults in {model.economies_modelled} Sub-Saharan African economies. Every wallet payout is a digital payment. It is an association, not a proven cause.
              </p>
              <Link href="/insights/" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-[15px] font-medium text-forest hover:bg-mint">Read the findings <ArrowRight size={16} /></Link>
            </div>
            <dl className="grid grid-cols-3 divide-x divide-white/15 border-y border-white/15 py-6 text-center">
              {aucs.map(([value, label]) => (
                <div key={label} className="px-3">
                  <dd className="text-[34px] font-semibold leading-none tracking-[-0.02em] tabular-nums">{value}</dd>
                  <dt className="mt-2 text-[12.5px] leading-snug text-white/75">AUC, {label}</dt>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* 7. Producers */}
        <section id="producers" aria-labelledby="producers-title" className="scroll-mt-20 py-16 lg:py-20">
          <div className="mx-auto grid max-w-[1200px] items-center gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <p className={eyebrow}>For producers</p>
              <h2 id="producers-title" className={h2}>Recovery you can prove</h2>
              <p className={lead}>
                NESREA&apos;s producer responsibility rules ask producers to show they recovered their packaging. Verified material is sold in lots, once each, and every lot has a public page that traces it to the pickups and the ledger.
              </p>
            </div>
            <Link href="/lots/" className="inline-flex w-fit items-center gap-2 rounded-lg border border-line px-6 py-3.5 text-[15px] font-medium hover:bg-mint">Verify a lot <ArrowRight size={16} /></Link>
          </div>
        </section>
      </main>

      {/* 8. Footer */}
      <footer className="border-t border-line bg-[#f6f8f5]">
        <div className="mx-auto max-w-[1200px] px-4 py-10 text-[13.5px] text-body sm:px-6">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <p className="text-[15px] font-semibold text-ink">KlimateX Waste</p>
            <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
              <a href="#how" className="hover:text-ink">How it works</a>
              <Link href="/insights/" className="hover:text-ink">Insights</Link>
              <Link href="/lots/" className="hover:text-ink">Verify a lot</Link>
              <a href={links.signIn} className="hover:text-ink">Sign in</a>
              <a href={REPO} className="hover:text-ink">Source on GitHub</a>
            </nav>
          </div>
          <p className="mt-6 max-w-[860px] border-t border-line pt-5 text-[12.5px] leading-relaxed text-muted">
            Synthetic pilot data: households, pickups and payouts are not real. Prices and loan terms are illustrative. Data sources: World Bank Global Findex Database 2025 (access model); IPCC emission factors (CO₂e avoided); NESREA Extended Producer Responsibility rules; Access Youth Tech Forge sandbox. Built for the 10Alytics Global Hackathon 2026.
          </p>
        </div>
      </footer>
    </div>
  );
}
