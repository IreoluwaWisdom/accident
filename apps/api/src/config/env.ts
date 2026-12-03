import { z } from "zod";

const environmentSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  /** Reverse-proxy hops to trust for client IPs (rate limiting). 1 on Render. */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  SUPABASE_URL: optionalEnvironmentValue(z.string().url()),
  SUPABASE_PUBLISHABLE_KEY: optionalEnvironmentValue(
    z.string().startsWith("sb_publishable_"),
  ),
  DATABASE_URL: optionalEnvironmentValue(
    z.string().regex(/^postgres(?:ql)?:\/\//),
  ),
  IDEMPOTENCY_HMAC_SECRET: optionalEnvironmentValue(z.string().min(32)),
});

const parsedEnvironment = environmentSchema.parse(process.env);
const roomServiceConfiguration = [
  parsedEnvironment.SUPABASE_URL,
  parsedEnvironment.SUPABASE_PUBLISHABLE_KEY,
  parsedEnvironment.DATABASE_URL,
  parsedEnvironment.IDEMPOTENCY_HMAC_SECRET,
];

if (
  roomServiceConfiguration.some(Boolean) &&
  !roomServiceConfiguration.every(Boolean)
) {
  throw new Error(
    "SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DATABASE_URL, and IDEMPOTENCY_HMAC_SECRET must be configured together",
  );
}

export const environment = parsedEnvironment;
export const roomsConfigured = roomServiceConfiguration.every(Boolean);

function optionalEnvironmentValue<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    schema.optional(),
  );
}
