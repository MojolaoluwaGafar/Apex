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

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

app.use(errorHandler);

export default app;
