import request from "supertest";
import app from "../src/app.js";
import prisma from "../src/database/prisma.js";

export const api = () => request(app);

/** Registers and logs in a fresh user; returns its bearer header and id. */
export async function createUser(firstName = "Tester") {
  const email = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@apex.test`;
  const password = "Passw0rd!23";
  await api().post("/api/v1/auth/register").send({ firstName, email, password }).expect(201);
  const login = await api().post("/api/v1/auth/login").send({ email, password }).expect(200);
  return {
    id: login.body.data.user.id as string,
    auth: { Authorization: `Bearer ${login.body.data.token as string}` },
  };
}

/** Deletes every user created by the tests (cascades to their data). */
export async function cleanupUsers() {
  const users = await prisma.user.findMany({ where: { email: { endsWith: "@apex.test" } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.task.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

export const isoDay = (offsetDays = 0) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};
