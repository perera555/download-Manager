import type { Metadata } from "next";
import { Offline } from "@/components/Offline";

export const metadata: Metadata = {
  title: "Offline vault · Download Manager 3D",
};

export default function OfflinePage() {
  return <Offline />;
}
