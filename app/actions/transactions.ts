"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CURRENCIES } from "@/lib/currency";

const transactionSchema = z.object({
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  type: z.enum(["INCOME", "EXPENSE"]),
  currency: z.enum(CURRENCIES).default("SEK"),
  description: z.string().max(200).optional(),
  date: z.coerce.date(),
  categoryId: z.string().optional(),
});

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
    return { error: "Invalid input.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const data = parsed.data;

  if (data.categoryId) {
    try {
      await assertCategoryAccess(data.categoryId, userId);
    } catch {
      return { error: "Invalid category." };
    }
  }

  await prisma.transaction.create({
    data: {
      amount: data.amount,
      type: data.type,
      currency: data.currency,
      description: data.description,
      date: data.date,
      categoryId: data.categoryId,
      userId,
    },
  });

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

  const parsed = transactionSchema.safeParse({
    amount: formData.get("amount"),
    type: formData.get("type"),
    currency: formData.get("currency") || undefined,
    description: formData.get("description") || undefined,
    date: formData.get("date"),
    categoryId: formData.get("categoryId") || undefined,
  });

  if (!parsed.success) {
    return { error: "Invalid input.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const data = parsed.data;
  if (data.categoryId) {
    try {
      await assertCategoryAccess(data.categoryId, userId);
    } catch {
      return { error: "Invalid category." };
    }
  }

  // The userId in the where clause makes it impossible to edit another
  // user's row — updateMany returns count 0 rather than touching anything.
  const result = await prisma.transaction.updateMany({
    where: { id, userId },
    data: {
      amount: data.amount,
      type: data.type,
      currency: data.currency,
      description: data.description,
      date: data.date,
      categoryId: data.categoryId,
    },
  });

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
