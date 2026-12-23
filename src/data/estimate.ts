/**
 * Garage door cost estimator — job types, options, and copy.
 * Price math lives in src/lib/estimate.ts (pure; unit-tested) and reuses
 * SERVICE_COST_GUIDES from serviceCosts.ts — no invented figures.
 */
import { REGION_ORDER } from "./regions";
import {
  ISSUE_OPTIONS,
  SERVICE_OPTIONS,
  TIMING_OPTIONS,
} from "./site";

export const ESTIMATE_PATH = "/garage-door-cost-estimator/";

export const ESTIMATE_JOB_TYPES = [
  {
    id: "spring_replacement",
    label: "Spring replacement",
    short: "Torsion or extension springs that snapped or lost balance.",
    seoBlurb:
      "Typical Michigan planning ranges for residential spring work come from our broken-springs cost guide — door weight and urgency matter most.",
  },
  {
    id: "opener_repair",
    label: "Opener repair",
    short: "Opener clicks, strains, or needs diagnosis / board or gear work.",
    seoBlurb:
      "Opener diagnosis and repair bands reuse the garage-door-openers cost guide — brand and drive type still change the final price.",
  },
  {
    id: "opener_replacement",
    label: "Opener replacement",
    short: "Replace a failed opener with a new chain-, belt-, or wall-mount unit.",
    seoBlurb:
      "Installed opener replacement ranges come from the openers cost guide (chain/belt vs wall-mount / premium with backup).",
  },
  {
    id: "cable_roller_track",
    label: "Cable, roller, or track repair",
    short: "Frayed cables, worn rollers/hinges, or bent / binding track.",
    seoBlurb:
      "Cable, track, roller, and hinge ranges come from the garage-door-repair cost guide.",
  },
  {
    id: "panel_replacement",
    label: "Panel replacement",
    short: "Dented or damaged section that may still be repairable.",
    seoBlurb:
      "Limited panel repair ranges come from the repair cost guide — severe damage may need a full door.",
  },
  {
    id: "full_door_replacement",
    label: "Full door replacement",
    short: "New residential door installed (single, double, or premium).",
    seoBlurb:
      "Installed door ranges come from the installation cost guide — size, insulation, and opener packages vary widely.",
  },
  {
    id: "new_opener_install",
    label: "New opener install",
    short: "Add an opener to a manual door or upgrade to a quieter drive.",
    seoBlurb:
      "New opener install ranges match the openers cost guide installed lines (chain/belt or wall-mount).",
  },
] as const;

export type EstimateJobTypeId = (typeof ESTIMATE_JOB_TYPES)[number]["id"];

export const ESTIMATE_DOOR_SIZES = [
  { id: "single", label: "Single-car" },
  { id: "double", label: "Double-car" },
  { id: "unsure", label: "Not sure" },
] as const;

export type EstimateDoorSize = (typeof ESTIMATE_DOOR_SIZES)[number]["id"];

export const ESTIMATE_MATERIALS = [
  { id: "standard", label: "Standard / non-insulated" },
  { id: "insulated", label: "Insulated" },
  { id: "premium", label: "Premium / carriage-style" },
  { id: "unsure", label: "Not sure" },
] as const;

export type EstimateMaterial = (typeof ESTIMATE_MATERIALS)[number]["id"];

export const ESTIMATE_OPENER_DRIVES = [
  { id: "chain", label: "Chain-drive" },
  { id: "belt", label: "Belt-drive" },
  { id: "wall_mount", label: "Wall-mount / jackshaft" },
  { id: "unsure", label: "Not sure" },
] as const;

export type EstimateOpenerDrive = (typeof ESTIMATE_OPENER_DRIVES)[number]["id"];

export const ESTIMATE_URGENCY_OPTIONS = [
  { id: "flexible", label: "Flexible" },
  { id: "this_week", label: "This week" },
  { id: "emergency", label: "Today / emergency" },
] as const;

export type EstimateUrgency = (typeof ESTIMATE_URGENCY_OPTIONS)[number]["id"];

/** Michigan regions that already have soft cost multipliers in serviceCosts. */
export const ESTIMATE_REGIONS = [
  { id: "statewide", label: "Michigan statewide", regionName: undefined },
  ...REGION_ORDER.map((name) => ({
    id: name.toLowerCase().replace(/\s+/g, "_"),
    label:
      name === "Southeast"
        ? "Metro Detroit / Southeast"
        : name === "West"
          ? "West Michigan"
          : name === "Central"
            ? "Central Michigan"
            : name === "Southwest"
              ? "Southwest Michigan"
              : name === "North"
                ? "Northern Michigan"
                : "Upper Peninsula",
    regionName: name as (typeof REGION_ORDER)[number],
  })),
] as const;

export type EstimateRegionId = (typeof ESTIMATE_REGIONS)[number]["id"];

export const ESTIMATE_INCLUDE_OPENER = [
  { id: "no", label: "Door only" },
  { id: "yes", label: "Door + opener package" },
] as const;

export type EstimateIncludeOpener =
  (typeof ESTIMATE_INCLUDE_OPENER)[number]["id"];

export type EstimateAnswers = {
  jobTypeId: EstimateJobTypeId;
  doorSize: EstimateDoorSize;
  material: EstimateMaterial;
  openerDrive: EstimateOpenerDrive;
  urgency: EstimateUrgency;
  regionId: EstimateRegionId;
  /** Only used for full door replacement. */
  includeOpener: EstimateIncludeOpener;
};

export type EstimateService = (typeof SERVICE_OPTIONS)[number];
export type EstimateIssueChip = (typeof ISSUE_OPTIONS)[number];
export type EstimateTiming = (typeof TIMING_OPTIONS)[number];

export type EstimateBreakdownLine = {
  label: string;
  low: number;
  high: number;
  note?: string;
  /** Which SERVICE_COST_GUIDES serviceSlug the line came from. */
  sourceServiceSlug: string;
};

export type EstimateResult = {
  jobTypeId: EstimateJobTypeId;
  title: string;
  low: number;
  high: number;
  breakdown: EstimateBreakdownLine[];
  assumptions: string[];
  disclaimer: string;
  /** Matched quote service chip. */
  service: EstimateService;
  /** Closest issue chip for LeadForm step 2. */
  issueChip: EstimateIssueChip;
  /** Short summary shown to pros (includes estimate band). */
  problemSummary: string;
  timing: EstimateTiming;
  /** Cost-guide slug for related reading. */
  costServiceSlug: string;
  regionLabel: string;
};

export function getEstimateJobType(
  id: string,
): (typeof ESTIMATE_JOB_TYPES)[number] | undefined {
  return ESTIMATE_JOB_TYPES.find((j) => j.id === id);
}

export function getEstimateRegion(
  id: string,
): (typeof ESTIMATE_REGIONS)[number] | undefined {
  return ESTIMATE_REGIONS.find((r) => r.id === id);
}
