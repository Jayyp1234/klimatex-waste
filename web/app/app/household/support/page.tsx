import type { Metadata } from "next";
import { SupportPage } from "@/components/waste/household/FamilyPages";

export const metadata: Metadata = { title: "Contact support | KlimateX", description: "Ask KlimateX for help with your recycling." };

export default function Page() {
  return <SupportPage />;
}
