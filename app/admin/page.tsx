import type { Metadata } from "next";
import { Admin } from "@/components/Admin";

export const metadata: Metadata = {
  title: "Admin · Download Manager 3D",
  robots: { index: false },
};

export default function AdminPage() {
  return <Admin />;
}
