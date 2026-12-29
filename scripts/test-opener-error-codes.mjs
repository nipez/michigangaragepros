/**
 * Assertions for opener blink/error-code data + quote prefill.
 * Run: npx tsx scripts/test-opener-error-codes.mjs
 */
import assert from "node:assert/strict";
import {
  ERROR_CODES_PATH,
  OPENER_ERROR_BRANDS,
  getOpenerBrand,
  getOpenerErrorCode,
  isOpenerBrandSlug,
  openerErrorCodesPath,
} from "../src/data/openerErrorCodes.ts";
import {
  buildOpenerErrorCodeQuoteHref,
  countVerifiedOpenerErrorCodes,
  lookupOpenerErrorCode,
} from "../src/lib/opener-error-codes.ts";
import { isQuoteSourcePage } from "../src/lib/quote-links.ts";

assert.equal(ERROR_CODES_PATH, "/opener-error-codes/");
assert.equal(openerErrorCodesPath("liftmaster"), "/opener-error-codes/liftmaster/");
assert.equal(isOpenerBrandSlug("liftmaster"), true);
assert.equal(isOpenerBrandSlug("genie"), true);
assert.equal(isOpenerBrandSlug("linear"), true);
assert.equal(isOpenerBrandSlug("fake"), false);
assert.equal(isQuoteSourcePage("error-codes"), true);
assert.equal(OPENER_ERROR_BRANDS.length >= 3, true);
assert.ok(countVerifiedOpenerErrorCodes() >= 20);

for (const brand of OPENER_ERROR_BRANDS) {
  assert.ok(brand.sources.length >= 1, `${brand.slug} needs a source URL`);
  for (const source of brand.sources) {
    assert.match(source.url, /^https:\/\//, `${brand.slug} source must be https`);
  }
  assert.ok(brand.generations.length >= 1);
  for (const generation of brand.generations) {
    assert.ok(generation.codes.length >= 1, `${brand.slug}/${generation.id}`);
    for (const code of generation.codes) {
      assert.ok(code.pattern.trim().length > 0);
      assert.ok(code.meaning.trim().length > 0);
      assert.ok(code.likelyCause.trim().length > 0);
      assert.ok(code.diyChecks.length >= 1);
      assert.ok(code.callPro.trim().length > 0);
      assert.ok(["diy", "caution", "pro"].includes(code.severity));
    }
  }
}

const lm = getOpenerBrand("liftmaster");
assert.ok(lm);
const learn3 = getOpenerErrorCode(lm, "learn_led", "blinks-3");
assert.ok(learn3);
assert.match(learn3.meaning, /door control/i);

const sp15 = lookupOpenerErrorCode({
  brandSlug: "liftmaster",
  generationId: "security_plus_2",
  codeId: "1-5",
});
assert.ok(sp15);
assert.match(sp15.code.meaning, /RPM/i);
assert.equal(sp15.code.severity, "pro");

const href = buildOpenerErrorCodeQuoteHref(sp15, {
  city: "detroit",
  cityName: "Detroit",
});
assert.match(href, /src=error-codes/);
assert.match(href, /service=Garage\+Door\+Opener/);
assert.match(href, /city=detroit/);
assert.match(href, /issue=/);
assert.match(href, /timing=/);

const genie = lookupOpenerErrorCode({
  brandSlug: "genie",
  generationId: "excelerator",
  codeId: "blinks-5",
});
assert.ok(genie);
assert.match(genie.code.meaning, /Safe-T-Beam/i);

const linear = lookupOpenerErrorCode({
  brandSlug: "linear",
  generationId: "ldco",
  codeId: "flash-3",
});
assert.ok(linear);
assert.match(linear.code.meaning, /safety beam/i);

assert.equal(
  lookupOpenerErrorCode({
    brandSlug: "liftmaster",
    generationId: "learn_led",
    codeId: "does-not-exist",
  }),
  null,
);

console.log("test-opener-error-codes: ok");
