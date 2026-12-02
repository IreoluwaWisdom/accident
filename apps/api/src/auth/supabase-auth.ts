import { z } from "zod";

import { apiError } from "../http/api-error.js";

const userResponseSchema = z.object({ id: z.string().uuid() });

export type AuthenticatedUser = Readonly<{ id: string }>;

export interface AuthVerifier {
  verify(accessToken: string): Promise<AuthenticatedUser | null>;
}

export class SupabaseAuthVerifier implements AuthVerifier {
  private readonly userEndpoint: string;

  constructor(
    supabaseUrl: string,
    private readonly publishableKey: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    this.userEndpoint = `${supabaseUrl.replace(/\/+$/, "")}/auth/v1/user`;
  }

  async verify(accessToken: string): Promise<AuthenticatedUser | null> {
    let response: Response;
    try {
      response = await this.fetcher(this.userEndpoint, {
        headers: {
          apikey: this.publishableKey,
          authorization: `Bearer ${accessToken}`,
        },
        signal: AbortSignal.timeout(5_000),
      });
    } catch {
      throw apiError(
        "SERVICE_UNAVAILABLE",
        503,
        "Authentication service is temporarily unavailable.",
      );
    }

    if (response.status === 401 || response.status === 403) {
      return null;
    }
    if (!response.ok) {
      throw apiError(
        "SERVICE_UNAVAILABLE",
        503,
        "Authentication service is temporarily unavailable.",
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw apiError(
        "SERVICE_UNAVAILABLE",
        503,
        "Authentication service returned an invalid response.",
      );
    }

    const user = userResponseSchema.safeParse(payload);
    if (!user.success) {
      throw apiError(
        "SERVICE_UNAVAILABLE",
        503,
        "Authentication service returned an invalid response.",
      );
    }

    return { id: user.data.id };
  }
}
