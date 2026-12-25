import type { Metadata } from "next";
import Link from "next/link";
import { CompactFooter } from "@/components/Footer";
import { Header } from "@/components/Header";
import { RequestFindForm } from "@/components/RequestFindForm";
import { REQUEST_FIND_PATH } from "@/lib/request-recover";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: "Find my request",
    description:
      "Resend private tracker links for your Michigan Garage Pros quote requests.",
    path: REQUEST_FIND_PATH,
    noIndex: true,
    includeCanonical: false,
  }),
  robots: { index: false, follow: false },
};

export default function RequestFindPage() {
  return (
    <>
      <Header />
      <main className="container-site py-12 pb-16">
        <div className="mx-auto max-w-[640px] text-center">
          <p className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
            Quote requests
          </p>
          <h1 className="mb-3 text-[30px] font-extrabold tracking-[-0.5px] text-navy sm:text-[34px]">
            Find my request
          </h1>
          <p className="mx-auto mb-8 max-w-[46ch] text-[15.5px] leading-[1.6] text-muted">
            Lost the private link from your confirmation email? Enter the same
            email you used when you requested a quote and we&apos;ll resend your
            tracker links.
          </p>
          <RequestFindForm />
          <p className="mt-8 text-[13.5px] text-muted">
            Need a new quote instead?{" "}
            <Link
              href="/get-a-quote/"
              className="font-semibold text-michigan-blue underline-offset-2 hover:underline"
            >
              Request a free quote
            </Link>
          </p>
        </div>
      </main>
      <CompactFooter />
    </>
  );
}
