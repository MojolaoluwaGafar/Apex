import express, { type Express} from "express";

const app : Express = express();

app.use(express.json());

app.get("/api/v1/", (_req, res) => {
  res.status(200).json({
    status: "ok",
    message: "Apex API is running",
  });
});

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

export default app;