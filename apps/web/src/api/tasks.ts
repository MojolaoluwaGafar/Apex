import { apiRequest } from "./client";

export type Task = {
  id: string;
  title: string;
  done: boolean;
  dueDate: string | null;
  userId: string;
  createdAt: string;
  updatedAt: string;
};

export function listTasks(token: string): Promise<Task[]> {
  return apiRequest<Task[]>("/tasks", { token });
}

export function createTask(token: string, title: string): Promise<Task> {
  return apiRequest<Task>("/tasks", {
    method: "POST",
    token,
    body: { title },
  });
}

export function deleteTask(token: string, id: string): Promise<{ id: string }> {
  return apiRequest<{ id: string }>(`/tasks/${id}`, { method: "DELETE", token });
}

export function toggleTask(
  token: string,
  id: string,
  done: boolean,
): Promise<Task> {
  return apiRequest<Task>(`/tasks/${id}`, {
    method: "PATCH",
    token,
    body: { done },
  });
}
