import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();

// Shared default categories (kept in sync with seed.ts) plus a couple of
// user-owned ones for richer income/variety in the demo.
const DEFAULT_CATEGORIES = [
  { name: "Rent", icon: "Home", color: "#6366f1" },
  { name: "Groceries", icon: "ShoppingCart", color: "#22c55e" },
  { name: "Food", icon: "Utensils", color: "#f97316" },
  { name: "Hobbies", icon: "Gamepad2", color: "#ec4899" },
  { name: "Utilities", icon: "Plug", color: "#eab308" },
  { name: "Transport", icon: "Bus", color: "#06b6d4" },
];
const USER_CATEGORIES = [
  { name: "Salary", icon: "Wallet", color: "#10b981" },
  { name: "Dining out", icon: "UtensilsCrossed", color: "#ef4444" },
];

const MONTHS_OF_HISTORY = 12;

// ---- small helpers ----
const rand = (min: number, max: number) => Math.random() * (max - min) + min;
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
const money = (min: number, max: number) => Math.round(rand(min, max) * 100) / 100;
const pick = <T,>(arr: T[]): T => arr[randInt(0, arr.length - 1)];
const chance = (p: number) => Math.random() < p;

type NewTx = Prisma.TransactionCreateManyInput;

async function main() {
  // ---- target user ----
  const targetEmail = process.env.SEED_USER_EMAIL;
  const user = targetEmail
    ? await prisma.user.findUnique({ where: { email: targetEmail } })
    : await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });

  if (!user) {
    console.error(
      targetEmail
        ? `No user found with email ${targetEmail}. Sign up in the app first.`
        : "No users found. Sign up in the app first, then re-run this seed."
    );
    process.exit(1);
  }
  const userId = user.id;
  console.log(`Seeding demo history for user: ${user.email} (${userId})`);

  // ---- ensure categories exist, build name -> id map ----
  for (const c of DEFAULT_CATEGORIES) {
    const existing = await prisma.category.findFirst({
      where: { name: c.name, isDefault: true, userId: null },
    });
    if (!existing) {
      await prisma.category.create({ data: { ...c, isDefault: true, userId: null } });
    }
  }
  for (const c of USER_CATEGORIES) {
    await prisma.category.upsert({
      where: { userId_name: { userId, name: c.name } },
      update: {},
      create: { ...c, isDefault: false, userId },
    });
  }

  const categories = await prisma.category.findMany({
    where: { OR: [{ isDefault: true }, { userId }] },
  });
  const catId = (name: string) => categories.find((c) => c.name === name)?.id ?? null;

  // ---- wipe existing transactions for this user (re-runnable) ----
  const removed = await prisma.transaction.deleteMany({ where: { userId } });
  console.log(`Cleared ${removed.count} existing transaction(s).`);

  // ---- generate ~12 months of history ----
  const now = new Date();
  const txs: NewTx[] = [];

  const at = (year: number, month: number, day: number) => {
    // clamp day to a valid date and add a plausible time-of-day
    const safeDay = Math.min(day, new Date(year, month + 1, 0).getDate());
    return new Date(year, month, safeDay, randInt(8, 21), randInt(0, 59));
  };

  for (let back = MONTHS_OF_HISTORY - 1; back >= 0; back--) {
    const monthDate = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const isCurrentMonth = back === 0;
    const lastDay = isCurrentMonth ? now.getDate() : new Date(year, month + 1, 0).getDate();

    const beforeCutoff = (day: number) => !isCurrentMonth || day <= lastDay;

    // Monthly salary (~25th), occasionally a small EUR side payment.
    if (beforeCutoff(25)) {
      txs.push({
        userId,
        type: "INCOME",
        amount: money(30000, 34000),
        currency: "SEK",
        categoryId: catId("Salary"),
        description: "Monthly salary",
        date: at(year, month, 25),
      });
    }
    if (chance(0.35) && beforeCutoff(15)) {
      txs.push({
        userId,
        type: "INCOME",
        amount: money(150, 600),
        currency: "EUR",
        categoryId: catId("Salary"),
        description: "Freelance payout",
        date: at(year, month, randInt(8, 18)),
      });
    }

    // Rent on the 1st.
    txs.push({
      userId,
      type: "EXPENSE",
      amount: money(11500, 12500),
      currency: "SEK",
      categoryId: catId("Rent"),
      description: "Apartment rent",
      date: at(year, month, 1),
    });

    // Utilities + transport pass.
    if (beforeCutoff(12)) {
      txs.push({
        userId,
        type: "EXPENSE",
        amount: money(850, 1250),
        currency: "SEK",
        categoryId: catId("Utilities"),
        description: pick(["Electricity", "Internet", "Water & heating"]),
        date: at(year, month, randInt(8, 12)),
      });
    }
    if (beforeCutoff(5)) {
      txs.push({
        userId,
        type: "EXPENSE",
        amount: money(890, 950),
        currency: "SEK",
        categoryId: catId("Transport"),
        description: "Monthly transit pass",
        date: at(year, month, randInt(2, 5)),
      });
    }

    // Weekly groceries.
    for (const day of [4, 11, 18, 25]) {
      if (!beforeCutoff(day)) continue;
      txs.push({
        userId,
        type: "EXPENSE",
        amount: money(400, 900),
        currency: "SEK",
        categoryId: catId("Groceries"),
        description: pick(["ICA", "Coop", "Willys", "Hemköp"]),
        date: at(year, month, day + randInt(0, 2)),
      });
    }

    // Food / dining out — several times, mostly SEK with the odd EUR.
    const diningCount = randInt(4, 8);
    for (let i = 0; i < diningCount; i++) {
      const day = randInt(2, 27);
      if (!beforeCutoff(day)) continue;
      const eur = chance(0.18);
      txs.push({
        userId,
        type: "EXPENSE",
        amount: eur ? money(8, 35) : money(80, 380),
        currency: eur ? "EUR" : "SEK",
        categoryId: catId(chance(0.5) ? "Food" : "Dining out"),
        description: pick(["Lunch", "Coffee", "Restaurant", "Takeaway", "Bakery"]),
        date: at(year, month, day),
      });
    }

    // Hobbies — occasional, sometimes a EUR online purchase.
    const hobbyCount = randInt(1, 3);
    for (let i = 0; i < hobbyCount; i++) {
      const day = randInt(2, 27);
      if (!beforeCutoff(day)) continue;
      const eur = chance(0.3);
      txs.push({
        userId,
        type: "EXPENSE",
        amount: eur ? money(10, 60) : money(150, 1200),
        currency: eur ? "EUR" : "SEK",
        categoryId: catId("Hobbies"),
        description: pick(["Bouldering", "Books", "Concert ticket", "Game", "Gym gear"]),
        date: at(year, month, day),
      });
    }

    // Occasional trip home (a few EUR expenses bunched together).
    if (chance(0.2)) {
      const day = randInt(5, 22);
      if (beforeCutoff(day)) {
        for (const label of ["Flights", "Hotel", "Dinner out"]) {
          txs.push({
            userId,
            type: "EXPENSE",
            amount: money(40, 280),
            currency: "EUR",
            categoryId: catId(label === "Dinner out" ? "Dining out" : "Hobbies"),
            description: `Trip home — ${label}`,
            date: at(year, month, day),
          });
        }
      }
    }
  }

  const result = await prisma.transaction.createMany({ data: txs });
  const eurCount = txs.filter((t) => t.currency === "EUR").length;
  console.log(
    `Inserted ${result.count} transactions across ${MONTHS_OF_HISTORY} months ` +
      `(${eurCount} in EUR, rest SEK).`
  );

  // ---- budgets (a few categories) ----
  await prisma.budget.deleteMany({ where: { userId } });
  const budgetSeed: { name: string; amount: number }[] = [
    { name: "Groceries", amount: 3500 },
    { name: "Food", amount: 1500 },
    { name: "Hobbies", amount: 1200 },
    { name: "Transport", amount: 1000 },
  ];
  for (const b of budgetSeed) {
    const categoryId = catId(b.name);
    if (categoryId) {
      await prisma.budget.create({
        data: { userId, categoryId, amount: b.amount, currency: "SEK" },
      });
    }
  }
  console.log(`Seeded ${budgetSeed.length} budgets.`);

  // ---- investment holdings (DeGiro-style ETF lots, Yahoo symbols) ----
  await prisma.holding.deleteMany({ where: { userId } });
  const holdingSeed = [
    { symbol: "IWDA.AS", name: "iShares Core MSCI World", quantity: 18, buyPrice: 88.5, buyCurrency: "EUR", monthsAgo: 10 },
    { symbol: "VWCE.DE", name: "Vanguard FTSE All-World", quantity: 12, buyPrice: 105.2, buyCurrency: "EUR", monthsAgo: 7 },
    { symbol: "EUNL.DE", name: "iShares Core MSCI World", quantity: 6, buyPrice: 92.0, buyCurrency: "EUR", monthsAgo: 3 },
  ];
  for (const h of holdingSeed) {
    const d = new Date(now.getFullYear(), now.getMonth() - h.monthsAgo, 15);
    await prisma.holding.create({
      data: {
        userId,
        symbol: h.symbol,
        name: h.name,
        quantity: h.quantity,
        buyPrice: h.buyPrice,
        buyCurrency: h.buyCurrency,
        buyDate: d,
      },
    });
  }
  console.log(`Seeded ${holdingSeed.length} holdings.`);

  // ---- savings goals ----
  await prisma.goal.deleteMany({ where: { userId } });
  const goalSeed = [
    { name: "Emergency fund", targetAmount: 60000, allocatedAmount: 38000, currency: "SEK" },
    { name: "Trip home", targetAmount: 1500, allocatedAmount: 600, currency: "EUR" },
    { name: "New laptop", targetAmount: 18000, allocatedAmount: 5000, currency: "SEK" },
  ];
  for (const g of goalSeed) {
    await prisma.goal.create({ data: { userId, ...g } });
  }
  console.log(`Seeded ${goalSeed.length} goals.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
