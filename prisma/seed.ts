import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEFAULT_CATEGORIES = [
  { name: "Rent", icon: "Home", color: "#6366f1" },
  { name: "Groceries", icon: "ShoppingCart", color: "#22c55e" },
  { name: "Food", icon: "Utensils", color: "#f97316" },
  { name: "Hobbies", icon: "Gamepad2", color: "#ec4899" },
  { name: "Utilities", icon: "Plug", color: "#eab308" },
  { name: "Transport", icon: "Bus", color: "#06b6d4" },
];

async function main() {
  for (const category of DEFAULT_CATEGORIES) {
    // userId is null for shared defaults. We can't use a compound upsert with a
    // null key cleanly, so check-then-create.
    const existing = await prisma.category.findFirst({
      where: { name: category.name, isDefault: true, userId: null },
    });
    if (!existing) {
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
