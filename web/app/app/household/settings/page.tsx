import type { Metadata } from "next";
import { ProfilePage } from "@/components/waste/household/FamilyPages";

export const metadata: Metadata = { title: "Profile | KlimateX Waste", description: "Your account." };

export default function Page() {
  return <ProfilePage />;
}
