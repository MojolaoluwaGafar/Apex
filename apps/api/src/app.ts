import express, { type Express} from "express";
import apiRouter from "./modules/auth/index.js"
import { errorHandler } from "./shared/middleware/errorHandler.js";

const app : Express = express();

app.use(express.json());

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