import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { ZodError } from "zod";

import { auth } from "./lib/auth.js";
import projectRoutes from "./modules/projects/project.routes.js";
import authRoutes from "./modules/auth/auth-routes.js";
import filesRoutes from "./modules/files/files.routes.js";
import { errorHandler } from "./middleware/error.middleware.js";
import { env } from "./config/env.js";

const app = express();

app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
  }),
);

app.all("/api/auth/*splat", toNodeHandler(auth));
app.use(express.json({ limit: "3mb" }));

app.get("/health", (_req, res) => {
  res.json({
    success: true,
    service: "CodeForge API",
  });
});

app.use("/api/projects", projectRoutes);
app.use("/api/projects/:projectId/files", filesRoutes);

// Error handler
app.use(errorHandler);

// app.use(
//   (
//     error: unknown,
//     _req: express.Request,
//     res: express.Response,
//     _next: express.NextFunction,
//   ) => {
//     if (error instanceof ZodError) {
//       return res.status(400).json({
//         success: false,
//         message: "Validation failed",
//         errors: error.issues,
//       });
//     }

//     console.error(error);

//     return res.status(500).json({
//       success: false,
//       message: "Internal server error",
//     });
//   },
// );

export default app;
