import type { Request, Response } from "express";
import { createTaskSchema, updateTaskSchema } from "./tasks.validation.js";
import { listTasks, createTask, updateTask, deleteTask } from "./tasks.service.js";
import { createApiError } from "../../shared/errors/ApiError.js";

export async function getTasks(req: Request, res: Response) {
  if (!req.user) {
    throw createApiError(401, "Not authenticated");
  }

  const tasks = await listTasks(req.user.id);

  res.status(200).json({
    success: true,
    data: tasks,
  });
}

export async function postTask(req: Request, res: Response) {
  if (!req.user) {
    throw createApiError(401, "Not authenticated");
  }

  const input = createTaskSchema.parse(req.body);
  const task = await createTask(req.user.id, input);

  res.status(201).json({
    success: true,
    message: "Task created",
    data: task,
  });
}

export async function removeTask(req: Request, res: Response) {
  if (!req.user) {
    throw createApiError(401, "Not authenticated");
  }

  await deleteTask(req.user.id, req.params.id as string);

  res.status(200).json({
    success: true,
    message: "Task deleted",
    data: { id: req.params.id },
  });
}

export async function patchTask(req: Request, res: Response) {
  if (!req.user) {
    throw createApiError(401, "Not authenticated");
  }

  const input = updateTaskSchema.parse(req.body);
  const task = await updateTask(req.user.id, req.params.id as string, input);

  res.status(200).json({
    success: true,
    message: "Task updated",
    data: task,
  });
}
