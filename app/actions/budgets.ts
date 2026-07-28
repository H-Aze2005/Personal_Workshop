"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CURRENCIES } from "@/lib/currency";

const budgetSchema = z.object({
  categoryId: z.string().min(1),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  currency: z.enum(CURRENCIES).default("SEK"),
});

async function requireUserId() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("UNAUTHORIZED");
  return session.user.id;
}

// The category must be the user's own or a shared default (prevents IDOR).
async function assertCategoryAccess(categoryId: string, userId: string) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, OR: [{ userId }, { isDefault: true }] },
    select: { id: true },
  });
  if (!category) throw new Error("INVALID_CATEGORY");
}

export async function upsertBudget(formData: FormData) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return { error: "You must be signed in." };
  }

  const parsed = budgetSchema.safeParse({
    categoryId: formData.get("categoryId"),
    amount: formData.get("amount"),
    currency: formData.get("currency") || undefined,
  });
  if (!parsed.success) return { error: "Invalid input." };

  try {
    await assertCategoryAccess(parsed.data.categoryId, userId);
  } catch {
    return { error: "Invalid category." };
  }

  try {
    await prisma.budget.upsert({
      where: { userId_categoryId: { userId, categoryId: parsed.data.categoryId } },
      update: { amount: parsed.data.amount, currency: parsed.data.currency },
      create: {
        userId,
        categoryId: parsed.data.categoryId,
        amount: parsed.data.amount,
        currency: parsed.data.currency,
      },
    });
  } catch {
    return { error: "Could not save that budget." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function deleteBudget(categoryId: string) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return { error: "You must be signed in." };
  }

  // Ownership enforced in the query — only the user's own budget can be removed.
  const result = await prisma.budget.deleteMany({ where: { userId, categoryId } });
  if (result.count === 0) return { error: "Budget not found." };

  revalidatePath("/dashboard");
  return { success: true };
}
