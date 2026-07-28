import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Colours are stops from the brand ramp in lib/brand.ts — the spectrum of the
// mark, sampled the long way round so the categories separate in a chart while
// staying in one family. Categories without a stored colour fall back to
// categoryColor(), which hashes the id.
const DEFAULT_CATEGORIES = [
  { name: "Rent", icon: "Home", color: "#7B2FE0" },
  { name: "Groceries", icon: "ShoppingCart", color: "#2B6FE0" },
  { name: "Food", icon: "Utensils", color: "#E0348F" },
  { name: "Hobbies", icon: "Gamepad2", color: "#1E9FC4" },
  { name: "Utilities", icon: "Plug", color: "#B02EC4" },
  { name: "Transport", icon: "Bus", color: "#4A3AE8" },
];

async function main() {
  for (const category of DEFAULT_CATEGORIES) {
    // userId is null for shared defaults. We can't use a compound upsert with a
    // null key cleanly, so check-then-create.
    const existing = await prisma.category.findFirst({
      where: { name: category.name, isDefault: true, userId: null },
    });
    if (existing) {
      // Re-apply icon and colour rather than skipping. Categories seeded before
      // the palette change hold the old Tailwind hexes, which clash with the
      // brand ramp; re-running the seed is how you bring them back in line.
      await prisma.category.update({
        where: { id: existing.id },
        data: { icon: category.icon, color: category.color },
      });
    } else {
      await prisma.category.create({
        data: { ...category, isDefault: true, userId: null },
      });
    }
  }
  console.log("Seeded default categories.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
