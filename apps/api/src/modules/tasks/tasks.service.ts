import prisma from "../../database/prisma.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import type { CreateTaskInput, UpdateTaskInput } from "./tasks.types.js";

export async function listTasks(userId: string) {
  return prisma.task.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });
}

export async function createTask(userId: string, input: CreateTaskInput) {
  return prisma.task.create({
    data: {
      title: input.title,
      ...(input.dueDate ? { dueDate: input.dueDate } : {}),
      userId,
    },
  });
}

export async function deleteTask(userId: string, taskId: string) {
  const existing = await prisma.task.findUnique({
    where: { id: taskId },
  });

  if (!existing || existing.userId !== userId) {
    throw createApiError(404, "Task not found");
  }

  await prisma.task.delete({ where: { id: taskId } });
}

export async function updateTask(
  userId: string,
  taskId: string,
  input: UpdateTaskInput,
) {
  const existing = await prisma.task.findUnique({
    where: { id: taskId },
  });

  if (!existing || existing.userId !== userId) {
    throw createApiError(404, "Task not found");
  }

  return prisma.task.update({
    where: { id: taskId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.done !== undefined ? { done: input.done } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
    },
  });
}
