/**
 * Pure operator notification formatter for pending company projects.
 * Kept separate from notify.ts so unit tests can import without Cloudflare.
 */

/** Keep intentional blank lines; only drop null optional fields. */
function keepLines(lines: Array<string | null>): string[] {
  return lines.filter((l): l is string => l !== null);
}

export function formatProjectNotify(project: {
  id: number | string;
  companyName: string;
  companySlug: string;
  title: string;
  service: string;
  cityName: string;
}) {
  const lines = keepLines([
    "New company project awaiting review",
    "",
    `ID: ${project.id}`,
    `Company: ${project.companyName}`,
    `Listing slug: ${project.companySlug}`,
    `Title: ${project.title}`,
    `Service: ${project.service}`,
    `City: ${project.cityName}`,
    "",
    "Review in /admin/projects/",
  ]);

  return {
    kind: "project" as const,
    subject: `Project pending: ${project.companyName}`,
    text: lines.join("\n"),
  };
}
