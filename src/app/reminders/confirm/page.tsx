import type { Metadata } from "next";
import Link from "next/link";
import { CompactFooter } from "@/components/Footer";
import { Header } from "@/components/Header";
import { getDb } from "@/lib/db";
import { confirmMaintenanceReminder } from "@/lib/maintenance-reminders";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{ t?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    title: "Confirm maintenance reminders",
    description: "Confirm spring and fall garage door maintenance reminders.",
    path: "/reminders/confirm/",
    noIndex: true,
  });
}

function Panel({
  title,
  body,
  primaryHref,
  primaryLabel,
}: {
  title: string;
  body: string;
  primaryHref?: string;
  primaryLabel?: string;
}) {
  return (
    <>
      <Header />
      <main className="container-site py-16">
        <div className="mx-auto max-w-[560px] rounded-2xl border border-border bg-white px-6 py-8 text-center">
          <h1 className="mb-3 text-[28px] font-extrabold tracking-[-0.5px] text-navy">
            {title}
          </h1>
          <p className="mx-auto mb-6 max-w-[42ch] text-[15.5px] leading-[1.6] text-muted">
            {body}
          </p>
          {primaryHref && primaryLabel ? (
            <Link
              href={primaryHref}
              className="btn-navy inline-block !rounded-[11px] !px-[26px] !py-[13px] !text-[15px] !font-bold"
            >
              {primaryLabel}
            </Link>
          ) : null}
        </div>
      </main>
      <CompactFooter />
    </>
  );
}

export default async function ReminderConfirmPage({ searchParams }: PageProps) {
  const query = await searchParams;
  const token = (query.t ?? "").trim();

  if (!token) {
    return (
      <Panel
        title="Link required"
        body="Open the confirmation link from your email to finish signing up for spring and fall reminders."
      />
    );
  }

  let result:
    | { ok: true; alreadyConfirmed: boolean; email: string }
    | { ok: false; error: string }
    | null = null;
  let loadError = false;

  try {
    const db = await getDb();
    result = await confirmMaintenanceReminder(db, token);
  } catch {
    loadError = true;
  }

  if (loadError) {
    return (
      <Panel
        title="Temporarily unavailable"
        body="Please try again in a few minutes."
      />
    );
  }

  if (!result || !result.ok) {
    return (
      <Panel
        title="Unable to confirm"
        body={result?.error || "Invalid or expired confirmation link."}
        primaryHref="/blog/fall-garage-door-maintenance-checklist-michigan/"
        primaryLabel="Browse fall checklist"
      />
    );
  }

  return (
    <Panel
      title={result.alreadyConfirmed ? "Already confirmed" : "You're confirmed"}
      body={
        result.alreadyConfirmed
          ? "This email is already on the spring and fall maintenance reminder list."
          : "We'll email you twice a year with Michigan-relevant garage door maintenance tips — and a link to request a quote when you're ready."
      }
      primaryHref="/cost/maintenance/"
      primaryLabel="See maintenance cost guide"
    />
  );
}
