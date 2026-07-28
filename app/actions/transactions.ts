"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CURRENCIES } from "@/lib/currency";
import { getRates, sekPerUnit } from "@/lib/fx";

// Amounts must fit Decimal(12,2) — anything larger is a Prisma error at the DB
// layer, which surfaces as an unstyled crash instead of a field message.
const MAX_AMOUNT = 9_999_999_999;

// A typo'd year (3026 instead of 2026) would stretch every chart axis by a
// millennium. Allow a year ahead for scheduled/post-dated entries, no further.
const maxDate = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d;
};

const transactionSchema = z.object({
  amount: z.coerce
    .number()
    .positive("Amount must be greater than zero")
    .max(MAX_AMOUNT, "Amount is too large"),
  type: z.enum(["INCOME", "EXPENSE"]),
  currency: z.enum(CURRENCIES).default("SEK"),
  description: z.string().max(200).optional(),
  date: z.coerce.date().max(maxDate(), "Date is too far in the future"),
  categoryId: z.string().optional(),
});

// Update accepts explicit nulls so the edit form can *clear* a field. Prisma
// treats `undefined` as "leave unchanged", so a cleared input has to arrive as
// null or the change silently no-ops.
const transactionUpdateSchema = transactionSchema.extend({
  description: z.string().max(200).nullable(),
  categoryId: z.string().nullable(),
});

// Empty form inputs mean "cleared" on update, not "absent".
const orNull = (v: FormDataEntryValue | null) => {
  const s = typeof v === "string" ? v.trim() : "";
  return s === "" ? null : s;
};

// Surfaces the specific Zod message (e.g. "Amount is too large") rather than a
// generic "Invalid input." the user can't act on.
function firstError(error: z.ZodError) {
  return error.issues[0]?.message ?? "Invalid input.";
}

async function requireUserId() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("UNAUTHORIZED");
  return session.user.id;
}

// Confirms the category is either the user's own or a shared default.
async function assertCategoryAccess(categoryId: string, userId: string) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, OR: [{ userId }, { isDefault: true }] },
    select: { id: true },
  });
  if (!category) throw new Error("INVALID_CATEGORY");
}

export async function addTransaction(formData: FormData) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return { error: "You must be signed in." };
  }

  const parsed = transactionSchema.safeParse({
    amount: formData.get("amount"),
    type: formData.get("type"),
    currency: formData.get("currency") || undefined,
    description: formData.get("description") || undefined,
    date: formData.get("date"),
    categoryId: formData.get("categoryId") || undefined,
  });

  if (!parsed.success) {
    return { error: firstError(parsed.error), fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const data = parsed.data;

  if (data.categoryId) {
    try {
      await assertCategoryAccess(data.categoryId, userId);
    } catch {
      return { error: "Invalid category." };
    }
  }

  // Freeze today's rate onto the row so this transaction keeps its value even
  // as the live rate moves (see lib/fx.ts).
  const fxRateToSek = sekPerUnit(await getRates(), data.currency);

  try {
    await prisma.transaction.create({
      data: {
        amount: data.amount,
        type: data.type,
        currency: data.currency,
        description: data.description,
        date: data.date,
        categoryId: data.categoryId,
        fxRateToSek,
        userId,
      },
    });
  } catch {
    return { error: "Could not save that transaction." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function updateTransaction(id: string, formData: FormData) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return { error: "You must be signed in." };
  }

  const parsed = transactionUpdateSchema.safeParse({
    amount: formData.get("amount"),
    type: formData.get("type"),
    currency: formData.get("currency") || undefined,
    description: orNull(formData.get("description")),
    date: formData.get("date"),
    categoryId: orNull(formData.get("categoryId")),
  });

  if (!parsed.success) {
    return { error: firstError(parsed.error), fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const data = parsed.data;
  if (data.categoryId) {
    try {
      await assertCategoryAccess(data.categoryId, userId);
    } catch {
      return { error: "Invalid category." };
    }
  }

  // Re-stamp the rate: the currency may have changed, and an edit is a fresh
  // statement of what this transaction is worth.
  const fxRateToSek = sekPerUnit(await getRates(), data.currency);

  // The userId in the where clause makes it impossible to edit another
  // user's row — updateMany returns count 0 rather than touching anything.
  let result;
  try {
    result = await prisma.transaction.updateMany({
      where: { id, userId },
      data: {
        amount: data.amount,
        type: data.type,
        currency: data.currency,
        description: data.description,
        date: data.date,
        categoryId: data.categoryId,
        fxRateToSek,
      },
    });
  } catch {
    return { error: "Could not save that transaction." };
  }

  if (result.count === 0) return { error: "Transaction not found." };

  revalidatePath("/dashboard");
  return { success: true };
}

export async function deleteTransaction(id: string) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return { error: "You must be signed in." };
  }

  const result = await prisma.transaction.deleteMany({
    where: { id, userId },
  });

  if (result.count === 0) return { error: "Transaction not found." };

  revalidatePath("/dashboard");
  return { success: true };
}
