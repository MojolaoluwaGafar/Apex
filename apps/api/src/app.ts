import { existsSync } from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import cors from "cors";
import apiRouter from "./modules/index.js";
import { errorHandler } from "./shared/middleware/errorHandler.js";

const app: Express = express();

app.use(cors());
// Live-tracked runs carry a GPS trace, so allow larger bodies than the 100kb default.
app.use(express.json({ limit: "2mb" }));

app.get("/api/v1", (_req, res) => {
  res.status(200).json({
    status: "ok",
    message: "Apex API is running",
  });
});

app.use("/api/v1", apiRouter);

// In production (one Render service) the API also serves the built web app,
// so the page and /api/v1 share an origin. Off unless WEB_DIST_DIR is set.
const webDist = process.env.WEB_DIST_DIR ? path.resolve(process.env.WEB_DIST_DIR) : null;
if (webDist && existsSync(path.join(webDist, "index.html"))) {
  app.use(
    express.static(webDist, {
      index: false,
      setHeaders: (res, file) => {
        // Vite fingerprints everything in assets/, so it can be cached for good.
        if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      },
    }),
  );
  // No client router: every other page load gets the app shell.
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api/")) return next();
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(webDist, "index.html"));
  });
}

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

app.use(errorHandler);

export default app;
