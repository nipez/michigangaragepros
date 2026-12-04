import type { Metadata } from "next";
import { AdminMetricsClient } from "@/components/AdminMetricsClient";
import { requireAdmin } from "@/lib/admin";
import { getEnv } from "@/lib/db";

export const metadata: Metadata = {
  title: "Admin · Growth metrics",
  robots: { index: false, follow: false },
};

export default async function AdminMetricsPage() {
  let initiallyAuthed = false;
  try {
    const env = await getEnv();
    initiallyAuthed = await requireAdmin(env);
  } catch {
    initiallyAuthed = false;
  }

  return <AdminMetricsClient initiallyAuthed={initiallyAuthed} />;
}
