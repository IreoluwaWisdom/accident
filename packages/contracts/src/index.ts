export const API_VERSION = "v1" as const;

export type HealthResponse = Readonly<{
  status: "ok";
  apiVersion: typeof API_VERSION;
}>;
