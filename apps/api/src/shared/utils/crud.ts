import { Router, type Request } from "express";
import type { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { createApiError } from "../errors/ApiError.js";

// The subset of a Prisma model delegate the generic router needs. Prisma's
// generated delegates are model-specific, so this is intentionally loose.
type Delegate = {
  findMany(args: object): Promise<unknown[]>;
  findUnique(args: { where: { id: string } }): Promise<{ userId: string } | null>;
  create(args: { data: object }): Promise<unknown>;
  update(args: { where: { id: string }; data: object }): Promise<unknown>;
  delete(args: { where: { id: string } }): Promise<unknown>;
};

type CrudOptions = {
  delegate: Delegate;
  createSchema: z.ZodType<object>;
  updateSchema: z.ZodType<object>;
  /** Name used in messages, e.g. "Run". */
  label: string;
  orderBy?: object;
  /** Optional extra filters from the query string (e.g. ?from=&to=). */
  listWhere?: (req: Request) => object;
  /** Extra checks on parsed create/update input, e.g. that a linked record is the caller's. */
  checkInput?: (userId: string, input: object) => Promise<void>;
  /** Runs on the stored record before update/delete, e.g. to refuse partner-synced records. */
  guardRecord?: (record: object) => void;
};

export function requireUserId(req: Request): string {
  if (!req.user) {
    throw createApiError(401, "Not authenticated");
  }
  return req.user.id;
}

/** Drop keys whose value is undefined (exactOptionalPropertyTypes-friendly). */
export function defined<T extends object>(obj: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined),
  ) as { [K in keyof T]?: Exclude<T[K], undefined> };
}

/**
 * Builds an authenticated router with owner-scoped list/create/update/delete.
 * Extra routes can be added to the returned router before it is mounted —
 * register them *before* calling this, or use distinct paths, because
 * `/:id` would otherwise shadow them.
 */
export function createCrudRouter(options: CrudOptions, extend?: (router: Router) => void) {
  const { delegate, createSchema, updateSchema, label, orderBy = { date: "desc" }, listWhere, checkInput, guardRecord } = options;
  const router = Router();

  router.use(authenticate);

  extend?.(router);

  async function findOwned(userId: string, id: string) {
    const existing = await delegate.findUnique({ where: { id } });
    if (!existing || existing.userId !== userId) {
      throw createApiError(404, `${label} not found`);
    }
    guardRecord?.(existing);
  }

  router.get("/", async (req, res) => {
    const userId = requireUserId(req);
    const items = await delegate.findMany({
      where: { userId, ...(listWhere?.(req) ?? {}) },
      orderBy,
    });
    res.status(200).json({ success: true, data: items });
  });

  router.post("/", async (req, res) => {
    const userId = requireUserId(req);
    const input = createSchema.parse(req.body);
    await checkInput?.(userId, input);
    const item = await delegate.create({ data: { ...defined(input), userId } });
    res.status(201).json({ success: true, message: `${label} created`, data: item });
  });

  router.patch("/:id", async (req, res) => {
    const userId = requireUserId(req);
    const id = req.params.id as string;
    const input = updateSchema.parse(req.body);
    await findOwned(userId, id);
    await checkInput?.(userId, input);
    const item = await delegate.update({ where: { id }, data: defined(input) });
    res.status(200).json({ success: true, message: `${label} updated`, data: item });
  });

  router.delete("/:id", async (req, res) => {
    const userId = requireUserId(req);
    const id = req.params.id as string;
    await findOwned(userId, id);
    await delegate.delete({ where: { id } });
    res.status(200).json({ success: true, message: `${label} deleted`, data: { id } });
  });

  return router;
}

/** Parses optional ?from=YYYY-MM-DD&to=YYYY-MM-DD into a Prisma date filter. */
export function dateRangeWhere(req: Request, field = "date"): object {
  const from = typeof req.query.from === "string" ? new Date(req.query.from) : undefined;
  const to = typeof req.query.to === "string" ? new Date(req.query.to) : undefined;
  const range: Record<string, Date> = {};
  if (from && !Number.isNaN(from.getTime())) range.gte = from;
  if (to && !Number.isNaN(to.getTime())) range.lte = to;
  return Object.keys(range).length ? { [field]: range } : {};
}
