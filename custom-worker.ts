/**
 * Cloudflare Workers entrypoint (see wrangler.jsonc `main`).
 *
 * OpenNext's generated `.open-next/worker.js` only exports `fetch`. Cron
 * triggers need a `scheduled` handler alongside it, so this wrapper re-uses
 * the generated fetch handler and runs scheduled jobs (weekly digest +
 * unanswered lead fallback + homeowner check-in + seasonal reminders +
 * automatic post-won review requests).
 *
 * @see https://opennext.js.org/cloudflare/howtos/custom-worker
 */

// @ts-expect-error `.open-next/worker.js` is generated at build time
import { default as handler } from "./.open-next/worker.js";
import {
  AUTO_REVIEW_REQUEST_CRON,
  runAutoReviewRequests,
} from "./src/lib/auto-review-request";
import {
  HOMEOWNER_CHECKIN_CRON,
  runHomeownerCheckins,
} from "./src/lib/homeowner-checkin";
import {
  UNANSWERED_LEAD_FALLBACK_CRON,
  runUnansweredLeadFallback,
} from "./src/lib/lead-fallback";
import {
  cleanupExpiredLeadPhotos,
  LEAD_PHOTO_CLEANUP_CRON,
  LEAD_PHOTO_RETENTION_DAYS,
} from "./src/lib/lead-photos";
import {
  MAINTENANCE_REMINDER_CRON,
  runMaintenanceReminders,
} from "./src/lib/maintenance-reminders";
import {
  refreshResponsivenessSummaries,
} from "./src/lib/responsiveness";
import {
  WEEKLY_DIGEST_CRON,
  runWeeklyDigests,
} from "./src/lib/weekly-digest";

export default {
  fetch: handler.fetch,

  async scheduled(
    controller: ScheduledController,
    env: CloudflareEnv,
    ctx: ExecutionContext,
  ): Promise<void> {
    const cron = controller.cron;

    // Never let scheduled work crash the invocation or affect fetch.
    ctx.waitUntil(
      (async () => {
        try {
          if (!env.DB) {
            console.warn("scheduled cron: DB binding missing; skipping", cron);
            return;
          }

          if (cron === WEEKLY_DIGEST_CRON) {
            await runWeeklyDigests(env);
            return;
          }

          // Hourly trigger shared by unanswered-fallback + homeowner check-in
          // + seasonal maintenance reminders + lead photo retention cleanup
          // (180-day window) + responsiveness summary cache refresh
          // + automatic post-won review requests.
          if (
            cron === UNANSWERED_LEAD_FALLBACK_CRON ||
            cron === HOMEOWNER_CHECKIN_CRON ||
            cron === MAINTENANCE_REMINDER_CRON ||
            cron === LEAD_PHOTO_CLEANUP_CRON ||
            cron === AUTO_REVIEW_REQUEST_CRON
          ) {
            await runUnansweredLeadFallback(env);
            await runHomeownerCheckins(env);
            try {
              const reminderResult = await runMaintenanceReminders(env);
              if (
                reminderResult.sent > 0 ||
                reminderResult.errors > 0 ||
                reminderResult.scanned > 0
              ) {
                console.log("maintenance reminders", reminderResult);
              }
            } catch (reminderErr) {
              console.error("maintenance reminders failed", reminderErr);
            }
            try {
              const autoReviewResult = await runAutoReviewRequests(env);
              if (
                autoReviewResult.sent > 0 ||
                autoReviewResult.errors > 0 ||
                autoReviewResult.scanned > 0
              ) {
                console.log("auto review requests", autoReviewResult);
              }
            } catch (autoReviewErr) {
              console.error("auto review requests failed", autoReviewErr);
            }
            if (env.MEDIA) {
              try {
                const result = await cleanupExpiredLeadPhotos({
                  DB: env.DB,
                  MEDIA: env.MEDIA,
                });
                if (result.deletedRows > 0 || result.errors > 0) {
                  console.log(
                    "lead photo cleanup",
                    `retention=${LEAD_PHOTO_RETENTION_DAYS}d`,
                    result,
                  );
                }
              } catch (photoErr) {
                console.error("lead photo cleanup failed", photoErr);
              }
            }
            try {
              const result = await refreshResponsivenessSummaries(env.DB);
              if (result.refreshed > 0 || result.errors > 0) {
                console.log("responsiveness summary refresh", result);
              }
            } catch (respErr) {
              console.error("responsiveness summary refresh failed", respErr);
            }
            return;
          }

          // Unknown cron expression — run neither job blindly.
          console.warn("scheduled cron: unrecognized expression", cron);
        } catch (err) {
          console.error("scheduled cron unexpected error", cron, err);
        }
      })(),
    );
  },
} satisfies ExportedHandler<CloudflareEnv>;
