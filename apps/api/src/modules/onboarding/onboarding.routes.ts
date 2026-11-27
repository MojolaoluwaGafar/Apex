import { Router } from "express";
import { z } from "zod";
import prisma from "../../database/prisma.js";
import { authenticate } from "../../shared/middleware/auth.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { requireUserId } from "../../shared/utils/crud.js";
import { BUILTIN_KEYS, findTemplate } from "../areas/areas.catalog.js";
import { MAX_CUSTOM_AREAS, createArea, listAreas } from "../areas/areas.service.js";
import { publicUserSelect as userSelect } from "../auth/auth.select.js";
import { ASPECTS, findAspect, planOnboarding } from "./onboarding.catalog.js";

// Onboarding (D21): pick life aspects, which shows or hides built-in areas and
// creates custom areas from templates. Rerunning it is safe: it never deletes
// or archives anything, and won't create a second area from the same template.

const onboardingRouter = Router();
onboardingRouter.use(authenticate);

const applySchema = z.object({
  interests: z
    .array(z.string())
    .min(1, "Pick at least one thing to work on")
    .max(ASPECTS.length)
    .refine((keys) => keys.every((k) => findAspect(k)), "Unknown interest")
    .transform((keys) => [...new Set(keys)]),
});

onboardingRouter.get("/", async (req, res) => {
  const userId = requireUserId(req);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { onboardedAt: true, interests: true } });
  res.status(200).json({ success: true, data: { aspects: ASPECTS, ...user } });
});

onboardingRouter.post("/", async (req, res) => {
  const userId = requireUserId(req);
  const { interests } = applySchema.parse(req.body);
  const areas = await listAreas(userId); // also creates missing built-in rows
  const plan = planOnboarding(interests, areas, BUILTIN_KEYS);

  const customCount = areas.filter((a) => a.kind === "CUSTOM").length;
  if (customCount + plan.create.length > MAX_CUSTOM_AREAS) {
    throw createApiError(400, `You can have up to ${MAX_CUSTOM_AREAS} areas. Archive some in Manage areas first.`);
  }

  await prisma.$transaction([
    prisma.area.updateMany({ where: { userId, kind: "BUILTIN", builtinKey: { in: plan.show } }, data: { hidden: false } }),
    prisma.area.updateMany({ where: { userId, kind: "BUILTIN", builtinKey: { in: plan.hide } }, data: { hidden: true } }),
  ]);
  for (const key of plan.create) {
    const t = findTemplate(key)!;
    await createArea(userId, { templateKey: t.key, name: t.name, icon: t.icon, color: t.color, purpose: t.purpose });
  }
  const user = await prisma.user.update({ where: { id: userId }, data: { interests, onboardedAt: new Date() }, select: userSelect });
  res.status(200).json({ success: true, message: "You're all set", data: { user, plan } });
});

/** "Skip for now": no areas change, and onboarding stops showing. */
onboardingRouter.post("/skip", async (req, res) => {
  const userId = requireUserId(req);
  const user = await prisma.user.update({ where: { id: userId }, data: { onboardedAt: new Date() }, select: userSelect });
  res.status(200).json({ success: true, data: { user } });
});

export default onboardingRouter;
