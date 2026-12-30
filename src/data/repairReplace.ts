/**
 * "Repair or replace?" decision helper — questions and copy.
 * Mapping logic lives in src/lib/repair-replace.ts (pure; unit-tested).
 */
import {
  ISSUE_OPTIONS,
  SERVICE_OPTIONS,
  TIMING_OPTIONS,
} from "@/data/site";

export const REPAIR_REPLACE_PATH = "/repair-or-replace/";

/** What primarily failed or concerns the homeowner. */
export const REPAIR_REPLACE_DAMAGE_TYPES = [
  {
    id: "spring_cable",
    label: "Spring, cable, rollers, or sensors",
    short: "One mechanical failure on a door that otherwise looks fine.",
  },
  {
    id: "opener",
    label: "Opener only",
    short: "Motor, remote, or logic board — door panels still look solid.",
  },
  {
    id: "panels",
    label: "Dented, rusted, or mismatched panels",
    short: "One or more sections look bad, rust through, or no longer match.",
  },
  {
    id: "insulation",
    label: "Thin / drafty door (winter cold)",
    short: "Door still moves, but the attached garage stays cold or sweaty.",
  },
  {
    id: "storm",
    label: "Storm or vehicle impact",
    short: "Frame bent, door racked, or insurance may be involved.",
  },
  {
    id: "stacked",
    label: "Multiple recent repairs stacking up",
    short: "Springs, cables, rollers — and panels still failing.",
  },
] as const;

export type RepairReplaceDamageType =
  (typeof REPAIR_REPLACE_DAMAGE_TYPES)[number]["id"];

export const REPAIR_REPLACE_DOOR_AGES = [
  { id: "under_10", label: "Under 10 years" },
  { id: "10_20", label: "10–20 years" },
  { id: "over_20", label: "Over 20 years" },
  { id: "unsure", label: "Not sure" },
] as const;

export type RepairReplaceDoorAge =
  (typeof REPAIR_REPLACE_DOOR_AGES)[number]["id"];

export const REPAIR_REPLACE_OPENER_AGES = [
  { id: "under_8", label: "Under 8 years" },
  { id: "8_15", label: "8–15 years" },
  { id: "over_15", label: "Over 15 years" },
  { id: "none", label: "No opener (manual door)" },
  { id: "unsure", label: "Not sure" },
] as const;

export type RepairReplaceOpenerAge =
  (typeof REPAIR_REPLACE_OPENER_AGES)[number]["id"];

export const REPAIR_REPLACE_BUDGETS = [
  {
    id: "repair_first",
    label: "Prefer the lowest-cost fix first",
  },
  {
    id: "balanced",
    label: "Open to either if the numbers make sense",
  },
  {
    id: "replace_ok",
    label: "Willing to replace if it is the better long-term value",
  },
] as const;

export type RepairReplaceBudget =
  (typeof REPAIR_REPLACE_BUDGETS)[number]["id"];

export type RepairReplaceAnswers = {
  damageType: RepairReplaceDamageType;
  doorAge: RepairReplaceDoorAge;
  openerAge: RepairReplaceOpenerAge;
  budget: RepairReplaceBudget;
};

export type RepairReplaceLean = "repair" | "replace" | "get_both";

export type RepairReplaceService = (typeof SERVICE_OPTIONS)[number];
export type RepairReplaceIssueChip = (typeof ISSUE_OPTIONS)[number];
export type RepairReplaceTiming = (typeof TIMING_OPTIONS)[number];

export type RepairReplaceCostHint = {
  /** Cost guide service slug (e.g. broken-springs). */
  serviceSlug: string;
  /** Exact CostLine.label from SERVICE_COST_GUIDES. */
  lineLabel: string;
  low: number;
  high: number;
  role: "repair" | "replace";
};

export type RepairReplaceResult = {
  lean: RepairReplaceLean;
  title: string;
  summary: string;
  reasons: string[];
  caveats: string[];
  service: RepairReplaceService;
  issueChip: RepairReplaceIssueChip;
  problemSummary: string;
  timing: RepairReplaceTiming;
  /** Primary cost guide for “See cost guide →”. */
  primaryCostServiceSlug: string;
  costHints: RepairReplaceCostHint[];
  relatedGuideSlug: string;
  openerNote: string | null;
};
