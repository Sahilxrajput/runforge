import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./prisma.js";
import { anonymous } from "better-auth/plugins/anonymous";

const secret = process.env.BETTER_AUTH_SECRET;
const baseURL = process.env.BETTER_AUTH_URL;
const frontendURL = process.env.FRONTEND_URL;

if (!secret || secret.length < 32) {
  throw new Error("BETTER_AUTH_SECRET must be at least 32 characters");
}

if (!baseURL || !frontendURL) {
  throw new Error("BETTER_AUTH_URL and FRONTEND_URL are required");
}

export const auth = betterAuth({
  appName: "RunForge",
  baseURL,
  secret,

  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  trustedOrigins: [frontendURL],

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
  },
  plugins: [anonymous()], // from "better-auth/plugins"

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
});
