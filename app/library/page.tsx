import type { Metadata } from "next";
import { Library } from "@/components/Library";

export const metadata: Metadata = {
  title: "Saved videos · Download Manager 3D",
};

export default function LibraryPage() {
  return <Library />;
}
