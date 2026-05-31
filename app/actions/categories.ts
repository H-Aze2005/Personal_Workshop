"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const categorySchema = z.object({
  name: z.string().min(1).max(40),
  color: z.string().max(20).optional(),
  icon: z.string().max(40).optional(),
});

export async function createCategory(formData: FormData) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: "You must be signed in." };

  const parsed = categorySchema.safeParse({
    name: formData.get("name"),
    color: formData.get("color") || undefined,
    icon: formData.get("icon") || undefined,
  });
  if (!parsed.success) return { error: "Invalid input." };

  try {
    await prisma.category.create({
      data: { ...parsed.data, isDefault: false, userId: session.user.id },
    });
  } catch {
    return { error: "You already have a category with that name." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function updateCategory(id: string, formData: FormData) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: "You must be signed in." };

  const parsed = categorySchema.safeParse({
    name: formData.get("name"),
    color: formData.get("color") || undefined,
    icon: formData.get("icon") || undefined,
  });
  if (!parsed.success) return { error: "Invalid input." };

  try {
    // isDefault: false in the where clause means shared defaults (userId null)
    // never match, so they can't be edited — only the user's own categories.
    const result = await prisma.category.updateMany({
      where: { id, userId: session.user.id, isDefault: false },
      data: parsed.data,
    });
    if (result.count === 0) return { error: "Category not found." };
  } catch {
    return { error: "You already have a category with that name." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function deleteCategory(id: string) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: "You must be signed in." };

  // Transactions referencing this category are preserved via onDelete: SetNull.
  const result = await prisma.category.deleteMany({
    where: { id, userId: session.user.id, isDefault: false },
  });
  if (result.count === 0) return { error: "Category not found." };

  revalidatePath("/dashboard");
  return { success: true };
}
