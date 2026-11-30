import { readFileSync } from "node:fs";
import { join } from "node:path";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BarChart3, Factory, Recycle, Sun } from "lucide-react";
import { Co2Text } from "@/components/Co2Text";
import { SiteHeader } from "@/components/SiteHeader";
import { VerifyButton, VerifyDialog } from "@/components/VerifyCredit";
import { HeroPickup } from "@/components/waste/public/HeroPickup";
import { RecyclingSection } from "@/components/waste/public/RecyclingSection";
import { links } from "@/lib/links";

const sources = [
  { name: "Global Findex 2025", note: "World Bank survey microdata" },
  { name: "IPCC factors", note: "For CO₂e avoided" },
  { name: "NESREA EPR", note: "Producer responsibility rules" },
  { name: "Access Youth Tech", note: "Forge sandbox" },
];

const audiences = [
  {
    id: "collectors",
    icon: Recycle,
    who: "Households and collectors",
    title: "Get paid per kilo. Build a record.",
    text: "Households sort and earn into a wallet. Collectors weigh, photograph and earn a Green Credit Score from every verified pickup.",
    href: links.app,
    cta: "Open the app",
  },
  {
    id: "lenders",
    icon: BarChart3,
    who: "Lenders",
    title: "See who is green but invisible.",
    text: "A 2x2 of green score against the chance of formal credit. Collectors with a steady record and no bank history are the ones to lend to first.",
    href: links.workSignIn,
    cta: "Open the lender view",
  },
  {
    id: "producers",
    icon: Factory,
    who: "Producers",
    title: "Buy recovery you can prove.",
    text: "Verified material is sold in lots, once each. Every lot has a certificate and a public page that traces it back to the pickups.",
    href: "/lots/",
    cta: "Verify a lot",
  },
];

type Summary = { rows_modelled: number; economies_modelled: number; metrics: { random_split?: { auc: number }; gradient_boosting_calibrated?: { auc: number } } };

export default function HomePage() {
  // Numbers come from the trained model's own report, read when the site is built.
  const model = JSON.parse(readFileSync(join(process.cwd(), "public", "data", "access_model", "summary.json"), "utf8")) as Summary;
  const auc = model.metrics.random_split?.auc ?? model.metrics.gradient_boosting_calibrated?.auc ?? 0;

  return (
    <div id="top">
      <div className="flex items-center justify-center gap-2.5 bg-forest px-4 py-2 text-center text-xs text-white">
        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold tracking-wide">DEMO</span>
        <span>Synthetic pilot data: households, pickups and payouts are not real. Prices and loan terms are illustrative.</span>
      </div>

      <SiteHeader />

      <main>
        <section className="overflow-hidden">
          <div className="mx-auto grid max-w-[1160px] items-center gap-10 px-4 pb-12 pt-11 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pb-16 lg:pt-14">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-leaf">A recycling wallet with a credit score</p>
              <h1 className="mt-4 text-[38px] font-semibold leading-[1.08] tracking-[-0.035em] sm:text-[50px]">
                Every other recycling app pays for waste. <span className="text-forest">We turn waste into a credit history.</span>
              </h1>
              <p className="mt-5 max-w-[520px] text-[17px] leading-[1.5] text-body">
                A household sorts. A collector weighs and photographs the bag. The household is paid into an Access Bank wallet, and the verified record becomes a score a lender can use.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <a href={links.app} className="inline-flex items-center gap-2 rounded-lg bg-forest px-6 py-3.5 text-[15px] font-medium text-white shadow-sm transition-colors hover:bg-forest-hover">
                  Try the demo <ArrowRight size={17} />
                </a>
                <Link href="/insights/" className="rounded-lg border border-line bg-white px-6 py-3.5 text-[15px] font-medium shadow-sm transition-colors hover:bg-mint">
                  See the model
                </Link>
                <Link href="/lots/" className="rounded-lg border border-line bg-white px-6 py-3.5 text-[15px] font-medium shadow-sm transition-colors hover:bg-mint">
                  Verify a lot
                </Link>
              </div>
              <div className="mt-8 flex items-center gap-5">
                <Image src="/images/people.webp" alt="" width={136} height={51} className="h-[50px] w-auto" />
                <p className="max-w-[230px] text-sm leading-snug text-body">Built for households, collectors, lenders and producers in Lagos.</p>
              </div>
            </div>
            <div className="flex justify-center lg:justify-end">
              <HeroPickup />
            </div>
          </div>
        </section>

        <section aria-label="Data and rules" className="border-y border-line">
          <div className="mx-auto grid max-w-[1160px] grid-cols-2 items-center gap-x-6 gap-y-5 px-4 py-6 sm:px-6 lg:grid-cols-[190px_repeat(4,minmax(0,1fr))] lg:gap-8">
            <p className="col-span-2 text-sm leading-snug text-body lg:col-span-1 lg:border-r lg:border-line lg:pr-6">Built on public data and real rules</p>
            {sources.map((s) => (
              <div key={s.name} className="lg:text-center">
                <p className="text-[15px] font-semibold tracking-tight">{s.name}</p>
                <p className="text-xs text-muted"><Co2Text text={s.note} /></p>
              </div>
            ))}
          </div>
        </section>

        <RecyclingSection />

        <section id="who" aria-labelledby="who-title" className="scroll-mt-20 border-t border-line bg-[#f6f9f5] py-12 lg:py-16">
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-leaf">Who it is for</p>
            <h2 id="who-title" className="mt-3 text-[30px] font-semibold leading-tight tracking-[-0.03em] sm:text-[36px]">One record, three uses</h2>
            <div className="mt-7 grid gap-4 lg:grid-cols-3">
              {audiences.map(({ id, icon: Icon, who, title, text, href, cta }) => (
                <article key={id} id={id} className="flex scroll-mt-24 flex-col rounded-2xl border border-line bg-white p-6">
                  <Icon size={28} strokeWidth={1.9} className="text-forest" aria-hidden />
                  <p className="mt-4 text-[12px] font-medium uppercase tracking-[0.1em] text-leaf">{who}</p>
                  <h3 className="mt-1 text-[20px] font-semibold leading-snug tracking-tight">{title}</h3>
                  <p className="mt-2 flex-1 text-[14.5px] leading-[1.5] text-body">{text}</p>
                  <a href={href} className="mt-5 inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-forest hover:underline">{cta} <ArrowRight size={15} /></a>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="model" aria-labelledby="model-title" className="scroll-mt-20 border-t border-line bg-forest py-12 text-white lg:py-14">
          <div className="mx-auto grid max-w-[1160px] items-center gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-lime">The model · real survey data</p>
              <h2 id="model-title" className="mt-3 text-[28px] font-semibold leading-tight tracking-[-0.03em] sm:text-[34px]">Digital payments are the factor most strongly associated with formal borrowing</h2>
              <p className="mt-3 max-w-[560px] text-[16px] leading-[1.55] text-white/80">
                That is what our model finds in the World Bank&apos;s Global Findex 2025. Every wallet payout is a digital payment, so each pickup adds to the trail lenders look for. It is an association, not a proven cause.
              </p>
              <Link href="/insights/" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-[15px] font-medium text-forest hover:bg-mint">Read the findings <ArrowRight size={16} /></Link>
            </div>
            <dl className="grid grid-cols-3 gap-4 text-center">
              {[
                [model.rows_modelled.toLocaleString("en-NG"), "adults surveyed"],
                [String(model.economies_modelled), "Sub-Saharan economies"],
                [(Math.round(auc * 100) / 100).toFixed(2), "AUC on held-out people"],
              ].map(([value, label]) => (
                <div key={label} className="rounded-xl bg-white/10 px-3 py-5">
                  <dd className="text-[26px] font-semibold tracking-tight">{value}</dd>
                  <dt className="mt-1 text-[12.5px] leading-snug text-white/75">{label}</dt>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="solar" aria-labelledby="solar-title" className="scroll-mt-20 border-t border-line py-12 lg:py-14">
          <div className="mx-auto grid max-w-[1160px] items-center gap-8 px-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <Image src="/images/hero-roof.webp" alt="Rooftop solar panels on a Lagos home" width={928} height={290} sizes="(min-width: 768px) 45vw, 100vw" className="w-full rounded-2xl" />
            <div>
              <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.16em] text-leaf"><Sun size={14} /> Also on the same ledger</p>
              <h2 id="solar-title" className="mt-3 text-[26px] font-semibold leading-tight tracking-[-0.03em] sm:text-[30px]">Household solar</h2>
              <p className="mt-3 max-w-[520px] text-[15.5px] leading-[1.55] text-body">
                The platform began with rooftop solar: it reads a home&apos;s inverter, grades the home A to G on how much power still comes from a generator, and pays families when verified carbon credits are sold. Recycling uses the same wallet, ledger and grades.
              </p>
              <div className="mt-5 flex flex-wrap gap-x-6 gap-y-3 text-[14.5px] font-medium">
                <VerifyButton className="inline-flex items-center gap-1.5 text-forest hover:underline">Verify a solar credit <ArrowRight size={15} /></VerifyButton>
                <Link href="/streets/" className="inline-flex items-center gap-1.5 text-forest hover:underline">Street grades <ArrowRight size={15} /></Link>
                <a href={links.getStarted} className="inline-flex items-center gap-1.5 text-forest hover:underline">Get solar for a home <ArrowRight size={15} /></a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer id="resources" className="bg-forest text-white/75">
        <div className="mx-auto flex max-w-[1160px] flex-col gap-4 px-4 py-8 text-sm sm:px-6 md:flex-row md:items-center md:justify-between">
          <p className="font-semibold text-white">KlimateX Waste</p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            <a href="#recycling" className="hover:text-white">How it works</a>
            <Link href="/insights/" className="hover:text-white">Insights</Link>
            <Link href="/lots/" className="hover:text-white">Verify a lot</Link>
            <a href="#solar" className="hover:text-white">Solar</a>
            <a href={links.signIn} className="hover:text-white">Sign in</a>
          </nav>
          <p className="text-xs">Sandbox environment. Synthetic pilot data.</p>
        </div>
      </footer>

      <VerifyDialog />
    </div>
  );
}
