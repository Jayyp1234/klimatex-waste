import type { Metadata } from "next";
import { HomePage } from "@/components/waste/household/FamilyPages";

export const metadata: Metadata = { title: "Your recycling | KlimateX Waste", description: "Your Waste Climate Grade, pickups and recycling earnings." };

export default function Page() {
  return <HomePage />;
}
