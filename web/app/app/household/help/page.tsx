import type { Metadata } from "next";
import { HelpPage } from "@/components/waste/household/FamilyPages";

export const metadata: Metadata = { title: "Help | KlimateX Waste", description: "Answers about pickups, payments and your grade." };

export default function Page() {
  return <HelpPage />;
}
