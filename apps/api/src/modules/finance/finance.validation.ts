import { z } from "zod";

/** Whole minor units (cents, kobo). 1e15 keeps every value exact as a JS number. */
const MAX_MINOR = 1_000_000_000_000_000;
const minor = z.number().int("Amounts are whole minor units (e.g. cents)").min(-MAX_MINOR).max(MAX_MINOR);
const positiveMinor = minor.positive("Amount must be more than 0");
const currency = z
  .string()
  .trim()
  .transform((s) => s.toUpperCase())
  .pipe(z.string().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code, e.g. NGN or USD"));
const name = z.string().trim().min(1, "Name is required").max(60);
const color = z.string().regex(/^#[0-9a-f]{6}$/i, "Use a hex colour like #0f766e");

export const accountTypeSchema = z.enum(["CASH", "CHECKING", "SAVINGS", "CREDIT_CARD", "INVESTMENT", "LOAN", "OTHER"]);

export const createAccountSchema = z.object({
  name,
  type: accountTypeSchema,
  currency,
  openingBalanceMinor: minor.optional(),
});

export const updateAccountSchema = z
  .object({ name: name.optional(), type: accountTypeSchema.optional(), openingBalanceMinor: minor.optional(), currency: currency.optional() })
  .strict();

export const createCategorySchema = z.object({ name, kind: z.enum(["INCOME", "EXPENSE"]), color });
export const updateCategorySchema = z.object({ name: name.optional(), color: color.optional() }).strict();

const counterparty = z.string().trim().min(1).max(120);

export const createTransactionSchema = z
  .object({
    kind: z.enum(["INCOME", "EXPENSE", "TRANSFER"]),
    accountId: z.string().min(1),
    amountMinor: positiveMinor,
    date: z.coerce.date(),
    description: z.string().trim().min(1, "Description is required").max(200),
    categoryId: z.string().min(1).nullable().optional(),
    transferAccountId: z.string().min(1).nullable().optional(),
    status: z.enum(["PENDING", "POSTED"]).optional(),
    notes: z.string().trim().max(1000).optional(),
    counterparty: counterparty.optional(),
    // Money sent to someone else's account: an expense filed under "Transfers out".
    transferOut: z.boolean().optional(),
  })
  .refine((t) => (t.kind === "TRANSFER") === Boolean(t.transferAccountId), {
    message: "Transfers need a destination account; income and expenses don't take one",
    path: ["transferAccountId"],
  })
  .refine((t) => t.kind !== "TRANSFER" || !t.categoryId, { message: "Transfers don't have a category", path: ["categoryId"] })
  .refine((t) => t.kind !== "TRANSFER" || !t.counterparty, {
    message: "A transfer between your own accounts has no other party",
    path: ["counterparty"],
  })
  .refine((t) => !t.transferOut || (t.kind === "EXPENSE" && Boolean(t.counterparty)), {
    message: "Sending money out needs who it went to",
    path: ["counterparty"],
  });

export const updateTransactionSchema = z
  .object({
    amountMinor: positiveMinor.optional(),
    date: z.coerce.date().optional(),
    description: z.string().trim().min(1).max(200).optional(),
    categoryId: z.string().min(1).nullable().optional(),
    status: z.enum(["PENDING", "POSTED"]).optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    counterparty: counterparty.nullable().optional(),
  })
  .strict();

export const listTransactionsSchema = z.object({
  accountId: z.string().optional(),
  categoryId: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

export const monthSchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM")
    .optional(),
});

export const createBudgetSchema = z.object({ categoryId: z.string().min(1), amountMinor: positiveMinor, currency });
export const updateBudgetSchema = z.object({ amountMinor: positiveMinor }).strict();

// Auto-save (PiggyVest-style): `fromAccountId` is needed when the goal tracks an account.
export const autoSaveSchema = z.object({
  amountMinor: positiveMinor,
  every: z.enum(["DAILY", "WEEKLY", "MONTHLY"]),
  mode: z.enum(["REMIND", "RECORD"]),
  start: z.coerce.date(),
  fromAccountId: z.string().min(1).nullable().optional(),
});

export const createGoalSchema = z.object({
  name,
  targetMinor: positiveMinor,
  currency,
  savedMinor: minor.min(0).optional(),
  targetDate: z.coerce.date().nullable().optional(),
  accountId: z.string().min(1).nullable().optional(),
  lockedUntil: z.coerce.date().nullable().optional(),
  autoSave: autoSaveSchema.nullable().optional(),
});

export const updateGoalSchema = z
  .object({
    name: name.optional(),
    targetMinor: positiveMinor.optional(),
    savedMinor: minor.min(0).optional(),
    targetDate: z.coerce.date().nullable().optional(),
    accountId: z.string().min(1).nullable().optional(),
    archived: z.boolean().optional(),
    lockedUntil: z.coerce.date().nullable().optional(),
    autoSave: autoSaveSchema.nullable().optional(),
  })
  .strict();

export type AutoSaveInput = z.infer<typeof autoSaveSchema>;

export const contributeSchema = z.object({
  amountMinor: positiveMinor,
  date: z.coerce.date().optional(),
  fromAccountId: z.string().min(1).nullable().optional(),
});

export const settleAutoSaveSchema = z.object({ action: z.enum(["save", "skip"]) });
