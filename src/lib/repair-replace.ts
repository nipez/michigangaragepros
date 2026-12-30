/**
 * Pure repair-vs-replace mapping + quote/cost helpers for /repair-or-replace/.
 * Cost figures come only from SERVICE_COST_GUIDES — never invented.
 */
import {
  REPAIR_REPLACE_DAMAGE_TYPES,
  REPAIR_REPLACE_PATH,
  type RepairReplaceAnswers,
  type RepairReplaceBudget,
  type RepairReplaceCostHint,
  type RepairReplaceDamageType,
  type RepairReplaceDoorAge,
  type RepairReplaceLean,
  type RepairReplaceOpenerAge,
  type RepairReplaceResult,
} from "@/data/repairReplace";
import {
  formatCostRange,
  getServiceCostGuide,
  type CostLine,
} from "@/data/serviceCosts";
import { buildQuoteHref, type QuoteLinkParams } from "@/lib/quote-links";

function findLine(
  serviceSlug: string,
  label: string,
): CostLine | null {
  const guide = getServiceCostGuide(serviceSlug);
  if (!guide) return null;
  return guide.lines.find((l) => l.label === label) ?? null;
}

function hint(
  serviceSlug: string,
  lineLabel: string,
  role: "repair" | "replace",
): RepairReplaceCostHint | null {
  const line = findLine(serviceSlug, lineLabel);
  if (!line) return null;
  return {
    serviceSlug,
    lineLabel: line.label,
    low: line.low,
    high: line.high,
    role,
  };
}

function doorIsAging(age: RepairReplaceDoorAge): boolean {
  return age === "over_20" || age === "10_20";
}

function doorIsOld(age: RepairReplaceDoorAge): boolean {
  return age === "over_20";
}

function openerIsAging(age: RepairReplaceOpenerAge): boolean {
  return age === "over_15" || age === "8_15";
}

function openerIsOld(age: RepairReplaceOpenerAge): boolean {
  return age === "over_15";
}

function leanTitle(lean: RepairReplaceLean): string {
  if (lean === "repair") return "Lean repair";
  if (lean === "replace") return "Lean replace";
  return "Get both options in writing";
}

/**
 * Map guided answers → honest lean + quote prefill + cost hints from existing tables.
 */
export function resolveRepairReplace(
  answers: RepairReplaceAnswers,
): RepairReplaceResult {
  const { damageType, doorAge, openerAge, budget } = answers;
  const damageLabel =
    REPAIR_REPLACE_DAMAGE_TYPES.find((d) => d.id === damageType)?.label ??
    "Garage door issue";

  let lean: RepairReplaceLean = "repair";
  const reasons: string[] = [];
  const caveats: string[] = [];
  let costHints: RepairReplaceCostHint[] = [];
  let service: RepairReplaceResult["service"] = "Garage Door Repair";
  let issueChip: RepairReplaceResult["issueChip"] = "Door is damaged";
  let primaryCostServiceSlug = "garage-door-repair";
  let relatedGuideSlug = "repair-vs-replace-garage-door-michigan";
  let summary = "";

  switch (damageType) {
    case "spring_cable": {
      lean = "repair";
      service = "Broken Spring";
      issueChip = "Broken spring";
      primaryCostServiceSlug = "broken-springs";
      relatedGuideSlug = "broken-garage-door-spring-signs";
      reasons.push(
        "Isolated spring, cable, roller, or sensor failures on an otherwise solid door are classic repair jobs.",
      );
      costHints = [
        hint(
          "broken-springs",
          "Torsion spring pair (standard door)",
          "repair",
        ),
        hint("garage-door-repair", "Rollers, hinges, or sensors", "repair"),
      ].filter(Boolean) as RepairReplaceCostHint[];

      if (doorIsOld(doorAge) && budget !== "repair_first") {
        lean = "get_both";
        reasons.push(
          "The door is older than 20 years — hardware may outlast a tired door skin, so ask for a written repair-vs-replace comparison.",
        );
        const replaceHint = hint(
          "garage-door-installation",
          "Double-car insulated door (installed)",
          "replace",
        );
        if (replaceHint) costHints.push(replaceHint);
        relatedGuideSlug = "repair-vs-replace-garage-door-michigan";
      } else if (doorIsAging(doorAge) && budget === "replace_ok") {
        caveats.push(
          "If panels are already rusting or the garage stays cold all winter, a repair may only buy a season — say so when you request quotes.",
        );
      }

      summary =
        lean === "repair"
          ? "Repair is usually the right call for a single mechanical failure when panels still look sound."
          : "Hardware repair is still likely cheaper short-term, but an older door deserves both options in writing.";
      break;
    }

    case "opener": {
      lean = "repair";
      service = "Garage Door Opener";
      issueChip = "Opener isn't working";
      primaryCostServiceSlug = "garage-door-openers";
      relatedGuideSlug = "chain-vs-belt-vs-wall-mount-garage-door-opener-michigan";
      reasons.push(
        "An opener-only failure on solid panels is usually a repair or opener replacement — not a full door project.",
      );
      costHints = [
        hint("garage-door-openers", "Opener diagnosis / minor repair", "repair"),
        hint(
          "garage-door-openers",
          "New chain- or belt-drive opener (installed)",
          "repair",
        ),
      ].filter(Boolean) as RepairReplaceCostHint[];

      if (doorIsOld(doorAge) && budget === "replace_ok") {
        lean = "get_both";
        reasons.push(
          "You are open to replacing an aging door — ask whether a door+opener package beats fixing the opener alone.",
        );
        const pkg = hint(
          "garage-door-installation",
          "Door + opener package",
          "replace",
        );
        if (pkg) costHints.push(pkg);
        relatedGuideSlug = "repair-vs-replace-garage-door-michigan";
      }

      summary =
        lean === "repair"
          ? "Focus on the opener first. A solid door does not need to be replaced because the motor failed."
          : "Opener work is still the default, but compare a door+opener package if the door is already at end-of-life.";
      break;
    }

    case "panels": {
      lean = "replace";
      service = "New Door Installation";
      issueChip = "Need replacement";
      primaryCostServiceSlug = "garage-door-installation";
      relatedGuideSlug = "garage-door-dent-panel-repair-or-replace";
      reasons.push(
        "Multiple rusted, cracked, or mismatched panels usually mean the door itself is at end-of-life.",
      );
      costHints = [
        hint(
          "garage-door-repair",
          "Panel repair (limited)",
          "repair",
        ),
        hint(
          "garage-door-installation",
          "Double-car insulated door (installed)",
          "replace",
        ),
      ].filter(Boolean) as RepairReplaceCostHint[];

      if (budget === "repair_first" && !doorIsOld(doorAge)) {
        lean = "get_both";
        reasons.push(
          "One cosmetic dent can sometimes be section-swapped if the model is still produced — ask before you approve a full door.",
        );
        summary =
          "Panel damage can go either way: a single matchable section may be repairable; widespread rust or mismatch leans replace.";
      } else {
        summary =
          "When panels fail across the door, stacking more hardware repairs rarely pays — a full insulated replacement is usually the better long-term value.";
        if (budget === "repair_first") {
          caveats.push(
            "A limited panel repair may still be possible for one section, but discontinued styles often look mismatched.",
          );
        }
      }
      break;
    }

    case "insulation": {
      lean = doorIsOld(doorAge) || budget === "replace_ok" ? "replace" : "get_both";
      service =
        lean === "replace" ? "New Door Installation" : "Garage Door Repair";
      issueChip = lean === "replace" ? "Need replacement" : "Other";
      primaryCostServiceSlug =
        lean === "replace" ? "garage-door-installation" : "garage-door-repair";
      relatedGuideSlug = "insulated-garage-doors-michigan";
      reasons.push(
        "Thin single-layer doors that sweat and freeze are a Michigan winter problem — weatherseal patches help only so much.",
      );
      if (lean === "replace") {
        reasons.push(
          "Homes with living space above or beside the garage feel an insulated door upgrade immediately.",
        );
      } else {
        reasons.push(
          "If the door is still young and structurally sound, ask for seal/insulation options and a replace quote side by side.",
        );
      }
      costHints = [
        hint("garage-door-repair", "Service call / diagnosis", "repair"),
        hint(
          "garage-door-installation",
          "Single-car insulated door (installed)",
          "replace",
        ),
        hint(
          "garage-door-installation",
          "Double-car insulated door (installed)",
          "replace",
        ),
      ].filter(Boolean) as RepairReplaceCostHint[];
      summary =
        lean === "replace"
          ? "A drafty, outdated door is rarely worth endless winter emergency visits — lean toward an insulated replacement."
          : "Seal and tune-up work may help short-term; compare that against an insulated door if winters keep winning.";
      break;
    }

    case "storm": {
      lean = "get_both";
      service = "Emergency Service";
      issueChip = "Door is damaged";
      primaryCostServiceSlug = "emergency-service";
      relatedGuideSlug = "repair-vs-replace-garage-door-michigan";
      reasons.push(
        "Storm or vehicle damage that racks the frame often exceeds sensible repair cost — insurance usually wants both options documented.",
      );
      reasons.push(
        "Ask for an itemized repair-vs-replace estimate with photos taken before anything is removed.",
      );
      costHints = [
        hint("emergency-service", "Same-day / emergency service call", "repair"),
        hint(
          "garage-door-repair",
          "Panel repair (limited)",
          "repair",
        ),
        hint(
          "garage-door-installation",
          "Double-car insulated door (installed)",
          "replace",
        ),
      ].filter(Boolean) as RepairReplaceCostHint[];
      // Fallback if emergency line label differs
      if (costHints.length === 0 || !costHints.some((h) => h.role === "repair" && h.serviceSlug === "emergency-service")) {
        const emergencyGuide = getServiceCostGuide("emergency-service");
        if (emergencyGuide?.lines[0]) {
          const line = emergencyGuide.lines[0];
          costHints = [
            {
              serviceSlug: "emergency-service",
              lineLabel: line.label,
              low: line.low,
              high: line.high,
              role: "repair",
            },
            ...costHints.filter((h) => h.serviceSlug !== "emergency-service"),
          ];
        }
      }
      summary =
        "Do not guess for insurance. Get written repair and replace scopes with the same photos attached to both.";
      break;
    }

    case "stacked": {
      lean =
        budget === "repair_first" && !doorIsOld(doorAge) ? "get_both" : "replace";
      service =
        lean === "replace" ? "New Door Installation" : "Garage Door Repair";
      issueChip = lean === "replace" ? "Need replacement" : "Door is damaged";
      primaryCostServiceSlug =
        lean === "replace" ? "garage-door-installation" : "garage-door-repair";
      relatedGuideSlug = "repair-vs-replace-garage-door-michigan";
      reasons.push(
        "Repeated spring, cable, and roller invoices on a door whose panels are still failing usually means you are maintaining end-of-life equipment.",
      );
      costHints = [
        hint(
          "broken-springs",
          "Torsion spring pair (standard door)",
          "repair",
        ),
        hint(
          "garage-door-installation",
          "Double-car insulated door (installed)",
          "replace",
        ),
      ].filter(Boolean) as RepairReplaceCostHint[];
      summary =
        lean === "replace"
          ? "When repairs keep stacking and panels still fail, a full door is usually the better long-term value."
          : "You prefer another low-cost fix — still ask for a replace quote so you can see when the math flips.";
      break;
    }
  }

  // Budget nudge: never invent lean against safety/storm guidance.
  if (budget === "replace_ok" && lean === "repair" && doorIsAging(doorAge)) {
    lean = "get_both";
    reasons.push(
      "You are willing to replace for long-term value — ask each pro for both a repair scope and a replace scope.",
    );
    const replaceHint = hint(
      "garage-door-installation",
      "Double-car insulated door (installed)",
      "replace",
    );
    if (replaceHint && !costHints.some((h) => h.role === "replace")) {
      costHints.push(replaceHint);
    }
  }

  if (budget === "repair_first" && lean === "replace" && damageType !== "storm") {
    caveats.push(
      "Even when replace wins on paper, ask for the smallest safe repair so you can compare apples to apples.",
    );
  }

  const openerNote = (() => {
    if (openerAge === "none") {
      return lean === "replace" || lean === "get_both"
        ? "You have a manual door today — ask whether a new opener (ideally with battery backup) should be included with a replacement door."
        : null;
    }
    if ((lean === "replace" || lean === "get_both") && openerIsOld(openerAge)) {
      return "Your opener is aging too. Pairing a new door with a modern opener and battery backup is common — ask for door-only and door+opener line items.";
    }
    if ((lean === "replace" || lean === "get_both") && openerIsAging(openerAge)) {
      return "If the opener is noisy, slow, or lacks battery backup, ask for an optional opener upgrade priced separately from the door.";
    }
    if (damageType === "opener" && openerIsOld(openerAge)) {
      return "An older opener may cost nearly as much to keep alive as a new unit — compare repair vs new opener line items.";
    }
    return null;
  })();

  const problemSummary = [
    `Repair-or-replace helper: ${leanTitle(lean).toLowerCase()}`,
    damageLabel,
    `door ${doorAge.replace(/_/g, " ")}`,
    openerAge === "none" ? "no opener" : `opener ${openerAge.replace(/_/g, " ")}`,
  ].join(" · ");

  return {
    lean,
    title: leanTitle(lean),
    summary,
    reasons,
    caveats,
    service,
    issueChip,
    problemSummary,
    timing: damageType === "storm" ? "Today / Emergency" : "This week",
    primaryCostServiceSlug,
    costHints,
    relatedGuideSlug,
    openerNote,
  };
}

/** Format planning ranges for the result card (not a quote). */
export function formatRepairReplaceCostHints(
  hints: RepairReplaceCostHint[],
): string[] {
  return hints.map((h) => {
    const range = formatCostRange(h.low, h.high);
    const tag = h.role === "replace" ? "Replace planning range" : "Repair planning range";
    return `${tag}: ${h.lineLabel.toLowerCase()} ${range}`;
  });
}

/**
 * Build /get-a-quote/ href from a result (+ optional city).
 * Prefills service, issue, timing, and src=repair-replace.
 */
export function buildRepairReplaceQuoteHref(
  result: RepairReplaceResult,
  opts: { city?: string; cityName?: string; zip?: string } = {},
): string {
  const params: QuoteLinkParams = {
    service: result.service,
    issue: result.problemSummary,
    timing: result.timing,
    source: "repair-replace",
  };
  if (opts.city) params.city = opts.city;
  if (opts.cityName) params.cityName = opts.cityName;
  if (opts.zip) params.zip = opts.zip;
  return buildQuoteHref(params);
}

export function repairReplacePath(): string {
  return REPAIR_REPLACE_PATH;
}

export function isRepairReplaceDamageType(
  value: string,
): value is RepairReplaceDamageType {
  return REPAIR_REPLACE_DAMAGE_TYPES.some((d) => d.id === value);
}

export function isRepairReplaceDoorAge(
  value: string,
): value is RepairReplaceDoorAge {
  return (["under_10", "10_20", "over_20", "unsure"] as string[]).includes(
    value,
  );
}

export function isRepairReplaceOpenerAge(
  value: string,
): value is RepairReplaceOpenerAge {
  return (
    ["under_8", "8_15", "over_15", "none", "unsure"] as string[]
  ).includes(value);
}

export function isRepairReplaceBudget(
  value: string,
): value is RepairReplaceBudget {
  return (["repair_first", "balanced", "replace_ok"] as string[]).includes(
    value,
  );
}

/** Soft-normalize free-text issue from ?issue= (cap length). */
export function normalizeRepairReplaceIssue(
  value: string | undefined | null,
  max = 180,
): string {
  const raw = (value ?? "").trim().replace(/\s+/g, " ");
  if (!raw) return "";
  return raw.length > max ? raw.slice(0, max) : raw;
}
