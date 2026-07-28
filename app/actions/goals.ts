"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CURRENCIES } from "@/lib/currency";

const createSchema = z.object({
  name: z.string().min(1).max(60),
  targetAmount: z.coerce.number().positive().optional(),
  currency: z.enum(CURRENCIES).default("SEK"),
  color: z.string().max(20).optional(),
});

const updateSchema = z.object({
  name: z.string().min(1).max(60).optional(),
  targetAmount: z.coerce.number().nonnegative().optional(),
  allocatedAmount: z.coerce.number().nonnegative().optional(),
  color: z.string().max(20).optional(),
});

async function requireUserId() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("UNAUTHORIZED");
  return session.user.id;
}

export async function createGoal(formData: FormData) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return { error: "You must be signed in." };
  }

  const parsed = createSchema.safeParse({
    name: formData.get("name"),
    targetAmount: formData.get("targetAmount") || undefined,
    currency: formData.get("currency") || undefined,
    color: formData.get("color") || undefined,
  });
  if (!parsed.success) return { error: "Invalid input." };

  try {
    await prisma.goal.create({ data: { ...parsed.data, userId } });
  } catch {
    return { error: "Could not save that goal." };
  }
  revalidatePath("/dashboard");
  return { success: true };
}

// Used for rename, target change, and adjusting the allocated amount.
export async function updateGoal(id: string, formData: FormData) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return { error: "You must be signed in." };
  }

  const parsed = updateSchema.safeParse({
    name: formData.get("name") ?? undefined,
    targetAmount: formData.get("targetAmount") ?? undefined,
    allocatedAmount: formData.get("allocatedAmount") ?? undefined,
    color: formData.get("color") ?? undefined,
  });
  if (!parsed.success) return { error: "Invalid input." };

  // Ownership enforced in the query.
  const result = await prisma.goal.updateMany({
    where: { id, userId },
    data: parsed.data,
  });
  if (result.count === 0) return { error: "Goal not found." };

  revalidatePath("/dashboard");
  return { success: true };
}

export async function deleteGoal(id: string) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return { error: "You must be signed in." };
  }

  const result = await prisma.goal.deleteMany({ where: { id, userId } });
  if (result.count === 0) return { error: "Goal not found." };

  revalidatePath("/dashboard");
  return { success: true };
}
