import { prisma } from "../lib/prisma.js";

async function main() {
  await prisma.$connect();

  const result = await prisma.$queryRaw<
    Array<{ database: string; version: string }>
  >`
    SELECT current_database() AS database,
           version() AS version
  `;

  console.log("PostgreSQL connected:", result[0]);
}

main()
  .catch((error) => {
    console.error("Database connection failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
