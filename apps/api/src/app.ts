import express from "express";

import { API_VERSION, type HealthResponse } from "@accident/contracts";

export const app = express();

app.get("/health", (_request, response) => {
  const health: HealthResponse = { status: "ok", apiVersion: API_VERSION };
  response.status(200).json(health);
});
