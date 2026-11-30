import type { Metadata } from "next";
import { WasteCertificatePage } from "@/components/waste/household/WasteCertificate";

export const metadata: Metadata = { title: "Certificate | KlimateX", description: "Your Waste Climate Certificate." };

export default function Page() {
  return <WasteCertificatePage />;
}
