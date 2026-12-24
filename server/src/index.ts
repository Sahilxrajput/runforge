import "dotenv/config";
import app from "./app.js";
import { prisma } from "./lib/prisma.js";
import { env } from "./config/env.js";
import { storage } from "./services/storage.service.js";


await storage.init();


async function bootstrap() {
  try {
    await prisma.$connect();
    console.log("PostgreSQL connected");


    const server = app.listen(env.PORT, () => {
      console.log(`CodeForge API running at http://localhost:${env.PORT}`);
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
