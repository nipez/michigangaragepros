import type { Metadata } from "next";
import Link from "next/link";
import { CompactFooter } from "@/components/Footer";
import { Header } from "@/components/Header";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{ err?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    title: "Unsubscribed from reminders",
    description: "You have been unsubscribed from maintenance reminders.",
    path: "/reminders/unsubscribed/",
    noIndex: true,
  });
}

export default async function ReminderUnsubscribedPage({
  searchParams,
}: PageProps) {
  const query = await searchParams;
  const err = (query.err ?? "").trim();

  let title = "Unsubscribed";
  let body =
    "You won't receive spring or fall garage door maintenance reminders from Michigan Garage Pros anymore.";

  if (err === "missing" || err === "invalid") {
    title = "Invalid unsubscribe link";
    body =
      "That unsubscribe link is missing or invalid. If you still get emails, use the unsubscribe link in the latest message.";
  } else if (err === "error") {
    title = "Temporarily unavailable";
    body = "Please try the unsubscribe link again in a few minutes.";
  }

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
          <Link
            href="/"
            className="btn-navy inline-block !rounded-[11px] !px-[26px] !py-[13px] !text-[15px] !font-bold"
          >
            Back to Home
          </Link>
        </div>
      </main>
      <CompactFooter />
    </>
  );
}
