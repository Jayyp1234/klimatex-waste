"use client";

import { useState } from "react";
import Image from "next/image";
import { Menu, X } from "lucide-react";
import { links } from "@/lib/links";

const navItem = "text-sm font-medium text-ink transition-colors hover:text-leaf";

const nav = [
  { label: "How it works", href: "#how" },
  { label: "On the phone", href: "#phone" },
  { label: "Lenders", href: "#screens" },
  { label: "Producers", href: "#producers" },
  { label: "Insights", href: "/insights/" },
  { label: "Verify a lot", href: "/lots/" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-[70px] max-w-[1160px] items-center justify-between gap-6 px-4 sm:px-6">
        <a href="#top" aria-label="KlimateX Waste home" className="shrink-0">
          <Image src="/logo.svg" alt="KlimateX Waste" width={154} height={36} priority className="h-8 w-auto" />
        </a>

        <nav aria-label="Main" className="hidden items-center gap-8 lg:flex">
          {nav.map((item) => <a key={item.label} href={item.href} className={navItem}>{item.label}</a>)}
        </nav>

        <div className="hidden items-center gap-5 lg:flex">
          <a href={links.signIn} className={navItem}>Sign in</a>
          <a href={links.app} className="rounded-lg bg-forest px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-forest-hover">
            Try the demo
          </a>
        </div>

        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="rounded-md p-2 text-ink hover:bg-mint lg:hidden"
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {open && (
        <nav aria-label="Mobile" className="border-t border-line bg-white px-4 pb-5 pt-2 lg:hidden">
          {[...nav, { label: "Sign in", href: links.signIn }].map((item) => (
            <a key={item.label} href={item.href} onClick={close} className="block border-b border-line py-3 text-[15px] font-medium">
              {item.label}
            </a>
          ))}
          <a href={links.app} onClick={close} className="mt-4 block rounded-lg bg-forest px-4 py-3 text-center text-sm font-medium text-white">
            Try the demo
          </a>
        </nav>
      )}
    </header>
  );
}
