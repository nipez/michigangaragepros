/**
 * Garage door problem diagnoser — symptoms, follow-ups, and copy.
 * Mapping logic lives in src/lib/diagnose.ts (pure; unit-tested).
 */
import {
  ISSUE_OPTIONS,
  SERVICE_OPTIONS,
  TIMING_OPTIONS,
} from "@/data/site";

export const DIAGNOSE_PATH = "/diagnose/";

export const DIAGNOSE_SYMPTOMS = [
  {
    id: "wont_open",
    label: "Door won't open",
    short: "Door stays down or barely lifts when you hit the remote or wall button.",
    seoBlurb:
      "Often a broken spring, locked trolley, or power/opener issue — springs are never a DIY fix.",
  },
  {
    id: "grinding",
    label: "Loud grinding or squeaking",
    short: "Metal-on-metal noise, grinding gears, or loud squeaks during travel.",
    seoBlurb:
      "Usually dry rollers, worn hinges, or an opener gear — lubrication helps some cases; grinding gears need a pro.",
  },
  {
    id: "spring_snapped",
    label: "Spring snapped",
    short: "A loud bang, a visible gap in the torsion spring, or the door feels extremely heavy.",
    seoBlurb:
      "Torsion and extension springs are under extreme tension. Replacement is always a professional job.",
  },
  {
    id: "opener_clicks",
    label: "Opener clicks but door doesn't move",
    short: "You hear a click or hum from the opener, but the door stays put.",
    seoBlurb:
      "Common causes: broken spring (door too heavy), disconnected trolley, or a failed opener drive.",
  },
  {
    id: "reverses",
    label: "Door reverses before closing",
    short: "The door starts down, then goes back up before it reaches the floor.",
    seoBlurb:
      "Often misaligned safety sensors, a binding track, or closing-force/limit settings that need adjustment.",
  },
  {
    id: "off_track",
    label: "Door is off track",
    short: "A roller popped out, the door looks crooked, or one side hangs lower.",
    seoBlurb:
      "Off-track doors can drop suddenly. Do not force the door — cables and tracks need a technician.",
  },
] as const;

export type DiagnoseSymptomId = (typeof DIAGNOSE_SYMPTOMS)[number]["id"];

export const DIAGNOSE_DOOR_TYPES = [
  { id: "sectional", label: "Sectional (most common)" },
  { id: "one_piece", label: "One-piece / swing-up" },
  { id: "unsure", label: "Not sure" },
] as const;

export type DiagnoseDoorType = (typeof DIAGNOSE_DOOR_TYPES)[number]["id"];

export const DIAGNOSE_OPENER_OPTIONS = [
  { id: "yes", label: "Yes, I have an opener" },
  { id: "no", label: "No opener (manual door)" },
  { id: "unsure", label: "Not sure" },
] as const;

export type DiagnoseOpenerOption = (typeof DIAGNOSE_OPENER_OPTIONS)[number]["id"];

export const DIAGNOSE_SAFETY_OPTIONS = [
  {
    id: "yes",
    label: "Yes — stuck open, won't stay closed, or feels unsafe",
  },
  { id: "no", label: "No — inconvenient but secure for now" },
] as const;

export type DiagnoseSafetyOption = (typeof DIAGNOSE_SAFETY_OPTIONS)[number]["id"];

export const DIAGNOSE_URGENCY_OPTIONS = [
  { id: "emergency", label: "Today / emergency" },
  { id: "this_week", label: "This week" },
  { id: "flexible", label: "Flexible" },
] as const;

export type DiagnoseUrgencyOption =
  (typeof DIAGNOSE_URGENCY_OPTIONS)[number]["id"];

export type DiagnoseAnswers = {
  symptomId: DiagnoseSymptomId;
  doorType: DiagnoseDoorType;
  hasOpener: DiagnoseOpenerOption;
  safetyConcern: DiagnoseSafetyOption;
  urgency: DiagnoseUrgencyOption;
};

export type DiagnoseService = (typeof SERVICE_OPTIONS)[number];
export type DiagnoseIssueChip = (typeof ISSUE_OPTIONS)[number];
export type DiagnoseTiming = (typeof TIMING_OPTIONS)[number];

export type DiagnosisResult = {
  symptomId: DiagnoseSymptomId;
  title: string;
  likelyCause: string;
  explanation: string;
  diySafe: boolean;
  diyTips: string[];
  safetyNote: string | null;
  /** Matched quote service chip. */
  service: DiagnoseService;
  /** Closest issue chip for LeadForm step 2. */
  issueChip: DiagnoseIssueChip;
  /** Short problem summary stored on the lead / shown to pros. */
  problemSummary: string;
  timing: DiagnoseTiming;
  /** Service slug for cost-guide reuse (when available). */
  costServiceSlug: string;
  /** Related consumer guide slug under /blog/. */
  relatedGuideSlug: string | null;
};

export function getDiagnoseSymptom(
  id: string,
): (typeof DIAGNOSE_SYMPTOMS)[number] | undefined {
  return DIAGNOSE_SYMPTOMS.find((s) => s.id === id);
}
