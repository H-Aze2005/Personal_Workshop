"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { searchSymbols } from "@/lib/market";
import { BUY_CURRENCIES } from "@/lib/currency";

// Guards against a typo'd year stretching every chart axis. Buy dates can't be in
// the future at all; a small grace window absorbs timezone skew.
const maxBuyDate = () => new Date(Date.now() + 24 * 60 * 60 * 1000);

const holdingSchema = z.object({
  symbol: z.string().min(1).max(20),
  name: z.string().max(120).optional(),
  quantity: z.coerce.number().positive("Quantity must be greater than zero"),
  buyPrice: z.coerce.number().positive("Buy price must be greater than zero"),
  buyCurrency: z.enum(BUY_CURRENCIES),
  buyDate: z.coerce.date().max(maxBuyDate(), "Buy date can't be in the future"),
});

async function requireUserId() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("UNAUTHORIZED");
  return session.user.id;
}

// Surfaces the specific Zod message (e.g. "Buy date can't be in the future")
// rather than a generic "Invalid input." the user can't act on.
function firstError(error: z.ZodError) {
  return error.issues[0]?.message ?? "Invalid input.";
}

function parse(formData: FormData) {
  return holdingSchema.safeParse({
    symbol: (formData.get("symbol") as string)?.toUpperCase(),
    name: formData.get("name") || undefined,
    quantity: formData.get("quantity"),
    buyPrice: formData.get("buyPrice"),
    buyCurrency: (formData.get("buyCurrency") as string)?.toUpperCase() || "EUR",
    buyDate: formData.get("buyDate"),
  });
}

export async function addHolding(formData: FormData) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return { error: "You must be signed in." };
  }

  const parsed = parse(formData);
  if (!parsed.success) return { error: firstError(parsed.error) };

  try {
    await prisma.holding.create({ data: { ...parsed.data, userId } });
  } catch {
    return { error: "Could not save that holding." };
  }
  revalidatePath("/dashboard");
  return { success: true };
}

export async function updateHolding(id: string, formData: FormData) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return { error: "You must be signed in." };
  }

  const parsed = parse(formData);
  if (!parsed.success) return { error: firstError(parsed.error) };

  // Ownership enforced in the query.
  const result = await prisma.holding.updateMany({
    where: { id, userId },
    data: parsed.data,
  });
  if (result.count === 0) return { error: "Holding not found." };

  revalidatePath("/dashboard");
  return { success: true };
}

export async function deleteHolding(id: string) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return { error: "You must be signed in." };
  }

  const result = await prisma.holding.deleteMany({ where: { id, userId } });
  if (result.count === 0) return { error: "Holding not found." };

  revalidatePath("/dashboard");
  return { success: true };
}

// Exposed to the client add-holding form for symbol autocomplete.
export async function searchSymbolsAction(query: string) {
  try {
    await requireUserId();
  } catch {
    return [];
  }
  return searchSymbols(query);
}
