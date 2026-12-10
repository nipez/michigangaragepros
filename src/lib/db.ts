import { getCloudflareContext } from "@opennextjs/cloudflare";

export type AppEnv = CloudflareEnv & {
  ADMIN_TOKEN?: string;
  CHECKIN_SIGNING_SECRET?: string;
};

export async function getEnv(): Promise<AppEnv> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    return env as AppEnv;
  } catch {
    return {
      ADMIN_TOKEN: process.env.ADMIN_TOKEN,
      CHECKIN_SIGNING_SECRET: process.env.CHECKIN_SIGNING_SECRET,
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      NOTIFY_FROM_EMAIL: process.env.NOTIFY_FROM_EMAIL,
      STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
      STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:
        process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
    } as AppEnv;
  }
}

export async function getDb() {
  const env = await getEnv();
  if (!env.DB) {
    throw new Error("D1 binding DB is not configured");
  }
  return env.DB;
}

/** R2 bucket for company logos, profile photos, and private lead photos. */
export async function getMediaBucket() {
  const env = await getEnv();
  if (!env.MEDIA) {
    throw new Error("R2 binding MEDIA is not configured");
  }
  return env.MEDIA;
}
