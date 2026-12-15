import type { ReactNode } from "react";

/** Admin pages read the auth cookie via requireAdmin(); never statically prerender. */
export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
