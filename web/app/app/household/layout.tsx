import type { ReactNode } from "react";
import { RecyclingShell } from "@/components/waste/household/RecyclingShell";

/** Every family page shares one shell: sidebar, header, and the family's recycling loaded once. */
export default function HouseholdLayout({ children }: { children: ReactNode }) {
  return <RecyclingShell>{children}</RecyclingShell>;
}
