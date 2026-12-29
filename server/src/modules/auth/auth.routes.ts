import { Router } from "express";

import { authController } from "./auth.controller.js";
import { registerSchema, loginSchema } from "./auth.schema.js";
import { authenticate } from "../../shared/middleware/auth.middleware.js";

const router = Router();

router.post(
  "/register",
  (req, res, next) => {
    const result = registerSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration data",
        errors: result.error.issues,
      });
    }

    req.body = result.data;
    next();
  },
  authController.register,
);

router.post(
  "/login",
  (req, res, next) => {
    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid login data",
        errors: result.error.issues,
      });
    }

    req.body = result.data;
    next();
  },
  authController.login,
);

router.post("/logout", authController.logout);

router.get("/me", authenticate, authController.me);

export default router;
