import { app, roomService } from "./app.js";
import { environment } from "./config/env.js";

const server = app.listen(environment.PORT, () => {
  console.info(`Accident API listening on port ${environment.PORT}`);
  if (!roomService) {
    console.warn(
      "Friend rooms are disabled until staging configuration is set",
    );
  } else {
    // Open a database connection now so the first player doesn't wait for it.
    void roomService.warmUp().catch((warmError: unknown) => {
      console.error("Database warm-up failed", {
        errorName: warmError instanceof Error ? warmError.name : "UnknownError",
      });
    });
  }
});

function shutdown(): void {
  server.close((error) => {
    if (error) {
      console.error("API shutdown failed", error);
      process.exitCode = 1;
    }
    void roomService?.close().catch((closeError: unknown) => {
      console.error("Database pool shutdown failed", {
        errorName:
          closeError instanceof Error ? closeError.name : "UnknownError",
      });
      process.exitCode = 1;
    });
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
