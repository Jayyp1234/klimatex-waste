"use client";

import Image from "next/image";
import Link from "next/link";
import { signOut } from "@/lib/api";

/** Shown to accounts whose role (installer, auditor) has no workspace in the recycling product. */
export function Unavailable() {
  async function leave() {
    await signOut();
    window.location.replace("/app/");
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f8f5] px-4">
      <div className="w-full max-w-[440px] rounded-2xl border border-line bg-white p-7 text-center">
        <Link href="/" aria-label="KlimateX Waste home" className="inline-block"><Image src="/logo.svg" alt="KlimateX Waste" width={140} height={34} className="h-8 w-auto" /></Link>
        <h1 className="mt-5 text-[20px] font-semibold tracking-tight">This workspace is not part of the recycling product</h1>
        <p className="mt-2 text-sm text-body">Your account&apos;s role has no screens here. Sign in as a household, collector, producer, lender or operations user.</p>
        <button type="button" onClick={leave} className="mt-5 rounded-lg bg-forest px-4 py-2.5 text-sm font-medium text-white hover:bg-forest-hover">Sign out</button>
      </div>
    </main>
  );
}
