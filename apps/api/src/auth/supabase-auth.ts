import { z } from "zod";

import { apiError } from "../http/api-error.js";

const userResponseSchema = z.object({ id: z.string().uuid() });

export type AuthenticatedUser = Readonly<{ id: string }>;

export interface AuthVerifier {
  verify(accessToken: string): Promise<AuthenticatedUser | null>;
}

const CACHE_TTL_MS = 60_000;
const CACHE_MAX_ENTRIES = 1_000;

/** Reads `exp` (ms) from a JWT payload. Only used to cap cache lifetime. */
function tokenExpiryMs(accessToken: string): number | null {
  const payload = accessToken.split(".")[1];
  if (!payload) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    const exp =
      typeof parsed === "object" && parsed !== null && "exp" in parsed
        ? (parsed as { exp: unknown }).exp
        : null;
    return typeof exp === "number" ? exp * 1_000 : null;
  } catch {
    return null;
  }
}

export class SupabaseAuthVerifier implements AuthVerifier {
  private readonly userEndpoint: string;
  /** Short-lived cache of tokens already verified by Supabase Auth. */
  private readonly verified = new Map<
    string,
    { user: AuthenticatedUser; until: number }
  >();

  constructor(
    supabaseUrl: string,
    private readonly publishableKey: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    this.userEndpoint = `${supabaseUrl.replace(/\/+$/, "")}/auth/v1/user`;
  }

  async verify(accessToken: string): Promise<AuthenticatedUser | null> {
    const now = Date.now();
    const cached = this.verified.get(accessToken);
    if (cached && cached.until > now) {
      return cached.user;
    }
    this.verified.delete(accessToken);
    const user = await this.verifyRemotely(accessToken);
    if (user) {
      if (this.verified.size >= CACHE_MAX_ENTRIES) {
        const oldest = this.verified.keys().next().value;
        if (oldest !== undefined) {
          this.verified.delete(oldest);
        }
      }
      const expiry = tokenExpiryMs(accessToken);
      this.verified.set(accessToken, {
        user,
        until: Math.min(now + CACHE_TTL_MS, expiry ?? Infinity),
      });
    }
    return user;
  }

  private async verifyRemotely(
    accessToken: string,
  ): Promise<AuthenticatedUser | null> {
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
