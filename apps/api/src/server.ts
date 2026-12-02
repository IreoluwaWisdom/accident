import { app } from "./app.js";
import { environment } from "./config/env.js";

const server = app.listen(environment.PORT, () => {
  console.info(`Accident API listening on port ${environment.PORT}`);
});

function shutdown(): void {
  server.close((error) => {
    if (error) {
      console.error("API shutdown failed", error);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
