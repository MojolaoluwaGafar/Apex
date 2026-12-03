import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../shared/middleware/auth.js";
import { requireUserId } from "../../shared/utils/crud.js";
import { parseLocal, prefsSchema } from "./notifications.rules.js";
import { dismiss, getNotifications, updatePrefs } from "./notifications.service.js";

const notificationsRouter = Router();
notificationsRouter.use(authenticate);

// ?local=YYYY-MM-DDTHH:MM is the client's own clock, so "today" and "after
// 8 pm" follow the user's timezone (D26).
notificationsRouter.get("/", async (req, res) => {
  const now = new Date();
  const data = await getNotifications(requireUserId(req), parseLocal(req.query.local, now), now);
  res.status(200).json({ success: true, data });
});

const dismissSchema = z.object({ keys: z.array(z.string().trim().min(1).max(200)).min(1).max(100) });

notificationsRouter.post("/dismiss", async (req, res) => {
  const { keys } = dismissSchema.parse(req.body);
  await dismiss(requireUserId(req), keys);
  res.status(200).json({ success: true, data: { dismissed: keys.length } });
});

notificationsRouter.patch("/prefs", async (req, res) => {
  const patch = prefsSchema.partial().strict().parse(req.body);
  const prefs = await updatePrefs(requireUserId(req), patch);
  res.status(200).json({ success: true, data: prefs });
});

export default notificationsRouter;
