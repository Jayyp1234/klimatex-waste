import type { Metadata } from "next";
import { Unavailable } from "@/components/app/Unavailable";

export const metadata: Metadata = { title: "Not available | KlimateX Waste" };

export default function UnavailablePage() {
  return <Unavailable />;
}
