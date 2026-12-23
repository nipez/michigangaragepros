/**
 * Pure cost-estimate calculation + quote prefill for /garage-door-cost-estimator/.
 * All dollar bands come from SERVICE_COST_GUIDES (serviceCosts.ts) — never invented.
 */
import {
  ESTIMATE_JOB_TYPES,
  ESTIMATE_PATH,
  getEstimateJobType,
  getEstimateRegion,
  type EstimateAnswers,
  type EstimateBreakdownLine,
  type EstimateIssueChip,
  type EstimateJobTypeId,
  type EstimateResult,
  type EstimateService,
  type EstimateTiming,
  type EstimateUrgency,
} from "@/data/estimate";
import {
  formatCostRange,
  getRegionCostAdjustment,
  getServiceCostGuide,
  roundToNice,
  type CostLine,
} from "@/data/serviceCosts";
import { ISSUE_OPTIONS, TIMING_OPTIONS } from "@/data/site";
import { buildQuoteHref, type QuoteLinkParams } from "@/lib/quote-links";

function timingFromUrgency(urgency: EstimateUrgency): EstimateTiming {
  if (urgency === "emergency") return "Today / Emergency";
  if (urgency === "this_week") return "This week";
  return "Flexible";
}

function findLine(
  serviceSlug: string,
  labelIncludes: string,
): CostLine | undefined {
  const guide = getServiceCostGuide(serviceSlug);
  return guide?.lines.find((l) =>
    l.label.toLowerCase().includes(labelIncludes.toLowerCase()),
  );
}

function requireLine(serviceSlug: string, labelIncludes: string): CostLine {
  const line = findLine(serviceSlug, labelIncludes);
  if (!line) {
    throw new Error(
      `Missing cost line for ${serviceSlug} matching "${labelIncludes}"`,
    );
  }
  return line;
}

function adjustLine(
  line: CostLine,
  serviceSlug: string,
  regionName: string | undefined,
): EstimateBreakdownLine {
  const adj = getRegionCostAdjustment(regionName);
  return {
    label: line.label,
    low: roundToNice(line.low * adj.multiplier),
    high: roundToNice(line.high * adj.multiplier),
    note: line.note,
    sourceServiceSlug: serviceSlug,
  };
}

function sumRange(lines: EstimateBreakdownLine[]): { low: number; high: number } {
  return {
    low: lines.reduce((s, l) => s + l.low, 0),
    high: lines.reduce((s, l) => s + l.high, 0),
  };
}

function issueForJob(jobTypeId: EstimateJobTypeId): EstimateIssueChip {
  switch (jobTypeId) {
    case "spring_replacement":
      return "Broken spring";
    case "opener_repair":
    case "opener_replacement":
    case "new_opener_install":
      return "Opener isn't working";
    case "panel_replacement":
    case "cable_roller_track":
      return "Door is damaged";
    case "full_door_replacement":
      return "Other";
  }
}

function serviceForJob(
  jobTypeId: EstimateJobTypeId,
  urgency: EstimateUrgency,
): EstimateService {
  if (urgency === "emergency") {
    if (
      jobTypeId === "spring_replacement" ||
      jobTypeId === "cable_roller_track" ||
      jobTypeId === "panel_replacement"
    ) {
      return "Emergency Service";
    }
  }
  switch (jobTypeId) {
    case "spring_replacement":
      return "Broken Spring";
    case "opener_repair":
    case "opener_replacement":
    case "new_opener_install":
      return "Garage Door Opener";
    case "cable_roller_track":
    case "panel_replacement":
      return "Garage Door Repair";
    case "full_door_replacement":
      return "New Door Installation";
  }
}

function costSlugForJob(jobTypeId: EstimateJobTypeId): string {
  switch (jobTypeId) {
    case "spring_replacement":
      return "broken-springs";
    case "opener_repair":
    case "opener_replacement":
    case "new_opener_install":
      return "garage-door-openers";
    case "cable_roller_track":
    case "panel_replacement":
      return "garage-door-repair";
    case "full_door_replacement":
      return "garage-door-installation";
  }
}

type Picked = {
  lines: Array<{ line: CostLine; serviceSlug: string }>;
  assumptions: string[];
  title: string;
};

function pickBaseLines(answers: EstimateAnswers): Picked {
  const {
    jobTypeId,
    doorSize,
    material,
    openerDrive,
    urgency,
    includeOpener,
  } = answers;
  const job = getEstimateJobType(jobTypeId);
  const assumptions: string[] = [];
  const title = job?.label ?? "Garage door work";

  switch (jobTypeId) {
    case "spring_replacement": {
      const heavy =
        doorSize === "double" ||
        material === "insulated" ||
        material === "premium";
      if (urgency === "emergency") {
        assumptions.push(
          "Used the after-hours emergency spring visit band from the broken-springs cost guide.",
        );
        return {
          title,
          assumptions,
          lines: [
            {
              line: requireLine("broken-springs", "After-hours emergency"),
              serviceSlug: "broken-springs",
            },
          ],
        };
      }
      if (heavy) {
        assumptions.push(
          doorSize === "double"
            ? "Double-car door → heavy / insulated spring band."
            : "Insulated or premium door → heavy / insulated spring band.",
        );
        return {
          title,
          assumptions,
          lines: [
            {
              line: requireLine("broken-springs", "Heavy / insulated"),
              serviceSlug: "broken-springs",
            },
          ],
        };
      }
      assumptions.push(
        "Standard residential torsion spring pair (matched pair is usual).",
      );
      return {
        title,
        assumptions,
        lines: [
          {
            line: requireLine("broken-springs", "Torsion spring pair"),
            serviceSlug: "broken-springs",
          },
        ],
      };
    }

    case "opener_repair": {
      assumptions.push(
        "Opener diagnosis / minor repair from the garage-door-openers cost guide.",
      );
      if (urgency === "emergency") {
        assumptions.push(
          "Emergency timing noted — same-day service-call band from the emergency-service guide may apply on top of parts.",
        );
        return {
          title,
          assumptions,
          lines: [
            {
              line: requireLine("garage-door-openers", "Opener diagnosis"),
              serviceSlug: "garage-door-openers",
            },
            {
              line: requireLine("emergency-service", "Same-day emergency"),
              serviceSlug: "emergency-service",
            },
          ],
        };
      }
      return {
        title,
        assumptions,
        lines: [
          {
            line: requireLine("garage-door-openers", "Opener diagnosis"),
            serviceSlug: "garage-door-openers",
          },
        ],
      };
    }

    case "opener_replacement":
    case "new_opener_install": {
      const wall = openerDrive === "wall_mount";
      if (wall) {
        assumptions.push(
          "Wall-mount / premium opener with backup (installed) from the openers cost guide.",
        );
      } else {
        assumptions.push(
          openerDrive === "belt"
            ? "Belt-drive opener — using the installed chain- or belt-drive band."
            : openerDrive === "chain"
              ? "Chain-drive opener — using the installed chain- or belt-drive band."
              : "Drive type unsure — using the installed chain- or belt-drive band.",
        );
      }
      const openerLine = wall
        ? requireLine("garage-door-openers", "Wall-mount")
        : requireLine("garage-door-openers", "chain- or belt-drive");
      if (urgency === "emergency") {
        assumptions.push(
          "Emergency timing — same-day emergency service-call band included for urgent dispatch.",
        );
        return {
          title,
          assumptions,
          lines: [
            { line: openerLine, serviceSlug: "garage-door-openers" },
            {
              line: requireLine("emergency-service", "Same-day emergency"),
              serviceSlug: "emergency-service",
            },
          ],
        };
      }
      return {
        title,
        assumptions,
        lines: [{ line: openerLine, serviceSlug: "garage-door-openers" }],
      };
    }

    case "cable_roller_track": {
      // Prefer cable/track when urgency or size suggests heavier work; rollers for lighter.
      const cableTrack = requireLine("garage-door-repair", "Cable or track");
      const rollers = requireLine("garage-door-repair", "Rollers, hinges");
      if (urgency === "emergency") {
        assumptions.push(
          "Emergency cable / off-track concern — using the emergency spring or off-track repair band from the emergency-service guide.",
        );
        return {
          title,
          assumptions,
          lines: [
            {
              line: requireLine(
                "emergency-service",
                "Emergency spring or off-track",
              ),
              serviceSlug: "emergency-service",
            },
          ],
        };
      }
      assumptions.push(
        "Planning range spans rollers/hinges through cable or track repair from the repair cost guide.",
      );
      return {
        title,
        assumptions,
        lines: [
          {
            line: {
              label: "Cable, roller, or track repair",
              low: rollers.low,
              high: cableTrack.high,
              note: "Depends on parts and track condition",
            },
            serviceSlug: "garage-door-repair",
          },
        ],
      };
    }

    case "panel_replacement": {
      assumptions.push(
        "Limited panel repair from the repair cost guide — severe damage may need a full door.",
      );
      const panel = requireLine("garage-door-repair", "Panel repair");
      if (urgency === "emergency") {
        assumptions.push(
          "Emergency timing — same-day emergency service-call band included.",
        );
        return {
          title,
          assumptions,
          lines: [
            { line: panel, serviceSlug: "garage-door-repair" },
            {
              line: requireLine("emergency-service", "Same-day emergency"),
              serviceSlug: "emergency-service",
            },
          ],
        };
      }
      return {
        title,
        assumptions,
        lines: [{ line: panel, serviceSlug: "garage-door-repair" }],
      };
    }

    case "full_door_replacement": {
      if (includeOpener === "yes") {
        assumptions.push(
          "Door + opener package from the installation cost guide.",
        );
        return {
          title,
          assumptions,
          lines: [
            {
              line: requireLine("garage-door-installation", "Door + opener"),
              serviceSlug: "garage-door-installation",
            },
          ],
        };
      }
      if (material === "premium") {
        assumptions.push(
          "Premium / carriage-style door (installed) from the installation cost guide.",
        );
        return {
          title,
          assumptions,
          lines: [
            {
              line: requireLine("garage-door-installation", "Premium"),
              serviceSlug: "garage-door-installation",
            },
          ],
        };
      }
      if (doorSize === "double") {
        assumptions.push(
          "Double-car insulated door (installed) from the installation cost guide.",
        );
        return {
          title,
          assumptions,
          lines: [
            {
              line: requireLine(
                "garage-door-installation",
                "Double-car insulated",
              ),
              serviceSlug: "garage-door-installation",
            },
          ],
        };
      }
      assumptions.push(
        doorSize === "unsure"
          ? "Door size unsure — using single-car insulated door (installed) as the baseline."
          : "Single-car insulated door (installed) from the installation cost guide.",
      );
      if (material === "standard") {
        assumptions.push(
          "Standard / non-insulated selected — still using the insulated installed band (site guide does not list a separate non-insulated line).",
        );
      }
      return {
        title,
        assumptions,
        lines: [
          {
            line: requireLine(
              "garage-door-installation",
              "Single-car insulated",
            ),
            serviceSlug: "garage-door-installation",
          },
        ],
      };
    }
  }
}

/**
 * Compute a planning estimate from estimator answers.
 * Figures are adjusted with the same regional multipliers as city cost tables.
 */
export function computeEstimate(answers: EstimateAnswers): EstimateResult {
  const region = getEstimateRegion(answers.regionId);
  const regionName = region?.regionName;
  const adj = getRegionCostAdjustment(regionName);
  const picked = pickBaseLines(answers);
  const breakdown = picked.lines.map(({ line, serviceSlug }) =>
    adjustLine(line, serviceSlug, regionName),
  );
  const { low, high } = sumRange(breakdown);
  const timing = timingFromUrgency(answers.urgency);
  const service = serviceForJob(answers.jobTypeId, answers.urgency);
  const issueChip = issueForJob(answers.jobTypeId);
  const costServiceSlug = costSlugForJob(answers.jobTypeId);
  const rangeText = formatCostRange(low, high);

  const assumptions = [
    ...picked.assumptions,
    `Region: ${adj.label} (multiplier ${adj.multiplier === 1 ? "statewide baseline" : `${adj.multiplier}×`}).`,
    "Figures are typical Michigan planning estimates from this site's cost guides — not a written quote.",
  ];

  const guide = getServiceCostGuide(costServiceSlug);
  const disclaimer =
    guide?.disclaimer ??
    "Typical Michigan planning ranges — not a quote. Parts, door size, and urgency change the total.";

  return {
    jobTypeId: answers.jobTypeId,
    title: picked.title,
    low,
    high,
    breakdown,
    assumptions,
    disclaimer,
    service,
    issueChip,
    problemSummary: `${picked.title} — typical estimate ${rangeText} (${adj.label}); ${answers.urgency === "emergency" ? "urgent" : "planned"} work`,
    timing,
    costServiceSlug,
    regionLabel: adj.label,
  };
}

export function isEstimateJobTypeId(value: string): value is EstimateJobTypeId {
  return ESTIMATE_JOB_TYPES.some((j) => j.id === value);
}

export function isEstimateIssueChip(
  value: string,
): value is EstimateIssueChip {
  return (ISSUE_OPTIONS as readonly string[]).includes(value);
}

export function isEstimateTiming(value: string): value is EstimateTiming {
  return (TIMING_OPTIONS as readonly string[]).includes(value);
}

/**
 * Build /get-a-quote/ href from an estimate (+ optional city).
 * Prefills service, issue (summary with range), timing, and src=estimator.
 */
export function buildEstimateQuoteHref(
  result: EstimateResult,
  opts: { city?: string; cityName?: string; zip?: string } = {},
): string {
  const params: QuoteLinkParams = {
    service: result.service,
    issue: result.problemSummary,
    timing: result.timing,
    source: "estimator",
  };
  if (opts.city) params.city = opts.city;
  if (opts.cityName) params.cityName = opts.cityName;
  if (opts.zip) params.zip = opts.zip;
  return buildQuoteHref(params);
}

export function estimatePath(): string {
  return ESTIMATE_PATH;
}

/** Options that matter for a given job (progressive disclosure). */
export function estimateOptionsForJob(jobTypeId: EstimateJobTypeId): {
  doorSize: boolean;
  material: boolean;
  openerDrive: boolean;
  includeOpener: boolean;
} {
  switch (jobTypeId) {
    case "spring_replacement":
      return {
        doorSize: true,
        material: true,
        openerDrive: false,
        includeOpener: false,
      };
    case "opener_repair":
      return {
        doorSize: false,
        material: false,
        openerDrive: false,
        includeOpener: false,
      };
    case "opener_replacement":
    case "new_opener_install":
      return {
        doorSize: false,
        material: false,
        openerDrive: true,
        includeOpener: false,
      };
    case "cable_roller_track":
    case "panel_replacement":
      return {
        doorSize: true,
        material: false,
        openerDrive: false,
        includeOpener: false,
      };
    case "full_door_replacement":
      return {
        doorSize: true,
        material: true,
        openerDrive: false,
        includeOpener: true,
      };
  }
}
