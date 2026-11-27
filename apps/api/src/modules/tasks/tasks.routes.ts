import { Router } from "express";
import { getTasks, postTask, patchTask, removeTask } from "./tasks.controller.js";
import { authenticate } from "../../shared/middleware/auth.js";

const tasksRouter = Router();

tasksRouter.use(authenticate);

tasksRouter.get("/", getTasks);
tasksRouter.post("/", postTask);
tasksRouter.patch("/:id", patchTask);
tasksRouter.delete("/:id", removeTask);

export default tasksRouter;
