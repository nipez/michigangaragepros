import type { Metadata } from "next";
import { AdminProjectsClient } from "@/components/AdminProjectsClient";
import { requireAdmin } from "@/lib/admin";
import { getEnv } from "@/lib/db";

export const metadata: Metadata = {
  title: "Admin · Projects",
  robots: { index: false, follow: false },
};

export default async function AdminProjectsPage() {
  let initiallyAuthed = false;
  try {
    const env = await getEnv();
    initiallyAuthed = await requireAdmin(env);
  } catch {
    initiallyAuthed = false;
  }

  return <AdminProjectsClient initiallyAuthed={initiallyAuthed} />;
}
