import { auth } from "../../lib/auth.js";
import { fromNodeHeaders } from "better-auth/node";

export const authService = {
  async register(
    headers: Headers,
    input: {
      name: string;
      email: string;
      password: string;
    },
  ) {
    return auth.api.signUpEmail({
      body: input,
      headers,
    });
  },

  async login(
    headers: Headers,
    input: {
      email: string;
      password: string;
    },
  ) {
    return auth.api.signInEmail({
      body: input,
      headers,
    });
  },

  async logout(headers: Headers) {
    return auth.api.signOut({
      headers,
    });
  },

  async getSession(headers: Headers) {
    return auth.api.getSession({
      headers,
    });
  },
};
