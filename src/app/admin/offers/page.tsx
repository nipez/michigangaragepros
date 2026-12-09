import type { Metadata } from "next";
import { AdminOffersClient } from "@/components/AdminOffersClient";
import { requireAdmin } from "@/lib/admin";
import { getEnv } from "@/lib/db";

export const metadata: Metadata = {
  title: "Admin · Offers",
  robots: { index: false, follow: false },
};

export default async function AdminOffersPage() {
  let initiallyAuthed = false;
  try {
    const env = await getEnv();
    initiallyAuthed = await requireAdmin(env);
  } catch {
    initiallyAuthed = false;
  }

  return <AdminOffersClient initiallyAuthed={initiallyAuthed} />;
}
