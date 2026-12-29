import type { Metadata } from "next";
import { ERROR_CODES_PATH } from "@/data/openerErrorCodes";
import { OpenerErrorCodesPage } from "@/components/OpenerErrorCodesPage";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Garage Door Opener Error Codes & Blinking Lights",
  description:
    "Look up LiftMaster, Chamberlain, Craftsman, Genie, and Linear garage door opener blink codes — manufacturer-sourced meanings, safe checks, and Michigan quote requests.",
  path: ERROR_CODES_PATH,
});

export default function Page() {
  return <OpenerErrorCodesPage />;
}
