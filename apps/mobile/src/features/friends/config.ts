import { z } from "zod";

const friendConfigurationSchema = z.object({
  apiBaseUrl: z.string().url(),
  supabaseUrl: z.string().url(),
  supabasePublishableKey: z.string().startsWith("sb_publishable_"),
});

export type FriendConfiguration = z.infer<typeof friendConfigurationSchema>;

export class FriendConfigurationError extends Error {
  constructor() {
    super(
      "Friend matches are not configured. Set the public Supabase and API URL values in the local environment.",
    );
    this.name = "FriendConfigurationError";
  }
}

export function getFriendConfiguration(): FriendConfiguration {
  const parsed = friendConfigurationSchema.safeParse({
    apiBaseUrl: process.env.EXPO_PUBLIC_API_URL,
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabasePublishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  if (!parsed.success) {
    throw new FriendConfigurationError();
  }
  return parsed.data;
}
