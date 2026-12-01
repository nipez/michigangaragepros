/**
 * Pure diagnosis mapping + quote prefill helpers for /diagnose/.
 */
import {
  DIAGNOSE_PATH,
  DIAGNOSE_SYMPTOMS,
  getDiagnoseSymptom,
  type DiagnoseAnswers,
  type DiagnoseIssueChip,
  type DiagnoseSymptomId,
  type DiagnoseTiming,
  type DiagnoseUrgencyOption,
  type DiagnosisResult,
} from "@/data/diagnose";
import {
  formatCostRange,
  getServiceCostGuide,
} from "@/data/serviceCosts";
import { ISSUE_OPTIONS, TIMING_OPTIONS } from "@/data/site";
import { buildQuoteHref, type QuoteLinkParams } from "@/lib/quote-links";

const SPRING_SAFETY =
  "Garage door springs are under extreme tension and can cause serious injury. Do not attempt spring, cable, or track repairs yourself.";

const OFF_TRACK_SAFETY =
  "An off-track door can fall suddenly. Keep people and cars clear, do not force the door, and call a pro.";

function timingFromAnswers(
  urgency: DiagnoseUrgencyOption,
  safetyConcern: DiagnoseAnswers["safetyConcern"],
): DiagnoseTiming {
  if (safetyConcern === "yes" || urgency === "emergency") {
    return "Today / Emergency";
  }
  if (urgency === "this_week") return "This week";
  return "Flexible";
}

function base(
  symptomId: DiagnoseSymptomId,
  partial: Omit<DiagnosisResult, "symptomId" | "timing"> & {
    timing?: DiagnoseTiming;
  },
  answers: DiagnoseAnswers,
): DiagnosisResult {
  return {
    symptomId,
    timing: partial.timing ?? timingFromAnswers(answers.urgency, answers.safetyConcern),
    ...partial,
  };
}

/**
 * Map guided answers → likely cause, DIY vs pro, and quote prefill fields.
 */
export function resolveDiagnosis(answers: DiagnoseAnswers): DiagnosisResult {
  const { symptomId, hasOpener, safetyConcern, doorType } = answers;
  const symptom = getDiagnoseSymptom(symptomId);
  const label = symptom?.label ?? "Garage door problem";

  switch (symptomId) {
    case "spring_snapped":
      return base(
        symptomId,
        {
          title: "Likely broken spring",
          likelyCause: "Broken torsion or extension spring",
          explanation:
            "A loud bang and a door that will not open (or feels extremely heavy) usually means a spring failed. The opener cannot safely lift the door without balanced springs.",
          diySafe: false,
          diyTips: [],
          safetyNote: SPRING_SAFETY,
          service: "Broken Spring",
          issueChip: "Broken spring",
          problemSummary: `${label} — likely broken spring; professional replacement needed`,
          costServiceSlug: "broken-springs",
          relatedGuideSlug: "broken-garage-door-spring-signs",
        },
        answers,
      );

    case "off_track":
      return base(
        symptomId,
        {
          title: "Door is off its track",
          likelyCause: "Roller out of track, bent track, or cable issue",
          explanation:
            "When a roller leaves the track or a cable slips, the door can hang crooked and become unstable. Forcing it often bends the track further or snaps a cable.",
          diySafe: false,
          diyTips: [],
          safetyNote: OFF_TRACK_SAFETY,
          service:
            safetyConcern === "yes" ? "Emergency Service" : "Garage Door Repair",
          issueChip: "Door is damaged",
          problemSummary: `${label} — off-track / cable concern; needs a technician`,
          costServiceSlug:
            safetyConcern === "yes" ? "emergency-service" : "garage-door-repair",
          relatedGuideSlug: "garage-door-off-track",
        },
        answers,
      );

    case "opener_clicks": {
      const springLikely = hasOpener !== "no";
      return base(
        symptomId,
        {
          title: springLikely
            ? "Opener engaged, door not moving"
            : "Door will not lift manually",
          likelyCause: springLikely
            ? "Broken spring, disconnected trolley, or failed opener drive"
            : "Broken spring, binding track, or locked door",
          explanation: springLikely
            ? "A click with no movement often means the opener tried to run but the door is too heavy (broken spring) or the trolley is disconnected. Confirm the emergency release position before assuming the opener is dead."
            : "Without an opener, a door that will not lift is usually spring-related or binding in the tracks.",
          diySafe: false,
          diyTips:
            hasOpener === "yes"
              ? [
                  "Check that the opener is plugged in and the wall control has power.",
                  "Do not pull the emergency release if the door feels heavy or unbalanced.",
                ]
              : [],
          safetyNote: SPRING_SAFETY,
          service: springLikely ? "Broken Spring" : "Garage Door Repair",
          issueChip: springLikely ? "Broken spring" : "Door won't open",
          problemSummary: `${label} — ${
            springLikely
              ? "opener clicks, door stays put (spring or trolley likely)"
              : "manual door will not lift"
          }`,
          costServiceSlug: springLikely
            ? "broken-springs"
            : "garage-door-repair",
          relatedGuideSlug: "garage-door-wont-open-or-close",
        },
        answers,
      );
    }

    case "wont_open": {
      const emergency = safetyConcern === "yes";
      return base(
        symptomId,
        {
          title: emergency
            ? "Door will not open — prioritize safety"
            : "Door will not open",
          likelyCause:
            hasOpener === "no"
              ? "Broken spring, locked latch, or binding rollers"
              : "Broken spring, opener power/logic issue, or locked trolley",
          explanation:
            doorType === "one_piece"
              ? "One-piece doors rely heavily on spring balance. If the door will not open, treat springs and cables as professional-only."
              : "Most “won't open” calls in Michigan turn out to be springs, then opener power or a locked emergency release. Springs and cables are not DIY-safe.",
          diySafe: hasOpener === "yes",
          diyTips:
            hasOpener === "yes"
              ? [
                  "Confirm the outlet has power and the opener lights respond to the remote.",
                  "Look for a locked manual release or an open lock on the door itself.",
                  "If the door feels much heavier than usual, stop — that is a spring warning sign.",
                ]
              : [
                  "Do not force a heavy door. If it suddenly gained weight, assume a spring problem.",
                ],
          safetyNote: SPRING_SAFETY,
          service: emergency
            ? "Emergency Service"
            : hasOpener === "yes"
              ? "Garage Door Opener"
              : "Broken Spring",
          issueChip: "Door won't open",
          problemSummary: `${label}${
            emergency ? " — safety concern / stuck" : ""
          }; door type ${doorType.replace("_", "-")}`,
          costServiceSlug: emergency
            ? "emergency-service"
            : hasOpener === "yes"
              ? "garage-door-openers"
              : "broken-springs",
          relatedGuideSlug: "garage-door-wont-open-or-close",
        },
        answers,
      );
    }

    case "reverses":
      return base(
        symptomId,
        {
          title: "Door reverses while closing",
          likelyCause:
            "Misaligned photo-eye sensors, obstruction, or closing-force / travel limits",
          explanation:
            "Modern openers reverse when sensors are blocked or when the door hits resistance. Many sensor issues are homeowner-checkable; force and limit adjustments are safer left to a pro if you are unsure.",
          diySafe: true,
          diyTips: [
            "Wipe both photo-eye lenses and make sure the lights face each other.",
            "Clear debris, toys, or ice from the threshold and tracks.",
            "If sensors are aligned (steady lights) and it still reverses, book a pro for limits/force and binding checks.",
          ],
          safetyNote:
            safetyConcern === "yes"
              ? "If the door will not stay closed securely, treat it as a same-day safety call."
              : null,
          service:
            safetyConcern === "yes"
              ? "Emergency Service"
              : "Garage Door Opener",
          issueChip: "Door won't close",
          problemSummary: `${label} — sensors, limits, or binding likely`,
          costServiceSlug:
            safetyConcern === "yes"
              ? "emergency-service"
              : "garage-door-openers",
          relatedGuideSlug: "garage-door-reverses-before-closing",
        },
        answers,
      );

    case "grinding":
      return base(
        symptomId,
        {
          title: "Noisy operation — grinding or squeaking",
          likelyCause:
            hasOpener !== "no"
              ? "Dry rollers/hinges, worn bearings, or opener drive gears"
              : "Dry rollers, hinges, or track friction",
          explanation:
            "Squeaks often improve with proper garage-door lubricant on rollers and hinges (never grease the tracks). Harsh grinding from the opener head usually means internal gears and needs a technician.",
          diySafe: true,
          diyTips: [
            "Lubricate steel rollers and hinge pivots with garage-door lubricant — not WD-40 as a long-term fix.",
            "Leave nylon rollers and the opener rail to a pro if you hear grinding from the motor head.",
            "Stop using the door if metal shards appear or the door jerks violently.",
          ],
          safetyNote: null,
          service:
            hasOpener !== "no" ? "Garage Door Opener" : "Garage Door Repair",
          issueChip:
            hasOpener !== "no" ? "Opener isn't working" : "Door is damaged",
          problemSummary: `${label} — rollers, hinges, or opener gears`,
          costServiceSlug:
            hasOpener !== "no" ? "garage-door-openers" : "garage-door-repair",
          relatedGuideSlug: "garage-door-noisy-grinding-squeaking",
        },
        answers,
      );

  }
}

/** Planning-range hint from existing service cost tables (not a quote). */
export function diagnosisCostHint(result: DiagnosisResult): string | null {
  const guide = getServiceCostGuide(result.costServiceSlug);
  if (!guide?.lines.length) return null;
  const line = guide.lines[0];
  const range = formatCostRange(line.low, line.high);
  return `Typical Michigan planning range for ${line.label.toLowerCase()}: ${range} (not a quote — parts and urgency change the total).`;
}

export function isDiagnoseSymptomId(value: string): value is DiagnoseSymptomId {
  return DIAGNOSE_SYMPTOMS.some((s) => s.id === value);
}

export function isDiagnoseIssueChip(
  value: string,
): value is DiagnoseIssueChip {
  return (ISSUE_OPTIONS as readonly string[]).includes(value);
}

export function isDiagnoseTiming(value: string): value is DiagnoseTiming {
  return (TIMING_OPTIONS as readonly string[]).includes(value);
}

/**
 * Build /get-a-quote/ href from a diagnosis (+ optional city).
 * Prefills service, issue (problem summary), timing, and src=diagnose.
 */
export function buildDiagnoseQuoteHref(
  result: DiagnosisResult,
  opts: { city?: string; cityName?: string; zip?: string } = {},
): string {
  const params: QuoteLinkParams = {
    service: result.service,
    issue: result.problemSummary,
    timing: result.timing,
    source: "diagnose",
  };
  if (opts.city) params.city = opts.city;
  if (opts.cityName) params.cityName = opts.cityName;
  if (opts.zip) params.zip = opts.zip;
  return buildQuoteHref(params);
}

export function diagnosePath(): string {
  return DIAGNOSE_PATH;
}

/** Soft-normalize free-text issue from ?issue= (cap length). */
export function normalizeQuoteIssue(
  value: string | undefined | null,
  max = 180,
): string {
  const raw = (value ?? "").trim().replace(/\s+/g, " ");
  if (!raw) return "";
  return raw.length > max ? raw.slice(0, max) : raw;
}
