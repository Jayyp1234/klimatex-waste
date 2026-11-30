import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { links } from "@/lib/links";

/** The plain header and width shared by the public recycling pages. */
export function PublicFrame({ children, footnote }: { children: ReactNode; footnote: string }) {
  return (
    <main className="min-h-screen bg-[#f6f8f5]">
      <header className="border-b border-line bg-white print:hidden">
        <div className="mx-auto flex h-[70px] max-w-[1160px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="KlimateX Waste home"><Image src="/logo.svg" alt="KlimateX Waste" width={154} height={36} priority className="h-8 w-auto" /></Link>
          <a href={links.signIn} className="text-sm font-medium text-ink hover:text-leaf">Sign in</a>
        </div>
      </header>
      <div className="mx-auto max-w-[1160px] px-4 py-10 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-leaf hover:underline print:hidden"><ArrowLeft size={14} /> Back to KlimateX Waste</Link>
        {children}
        <p className="mt-8 text-xs text-muted">{footnote}</p>
      </div>
    </main>
  );
}
