import "dotenv/config";
import app from "./app.js";
import { prisma } from "./lib/prisma.js";

const PORT = Number(process.env.PORT ?? 5000);

async function bootstrap() {
  try {
    await prisma.$connect();
    console.log("PostgreSQL connected");

    const server = app.listen(PORT, () => {
      console.log(`CodeForge API running at http://localhost:${PORT}`);
    });

    const shutdown = async () => {
      console.log("Shutting down CodeForge...");

      server.close(async () => {
        await prisma.$disconnect();
        process.exit(0);
      });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    console.error("Failed to start CodeForge:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

bootstrap();
