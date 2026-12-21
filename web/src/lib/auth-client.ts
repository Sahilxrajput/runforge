import { createAuthClient } from "better-auth/react";
import { anonymousClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  baseURL: "http://localhost:5000",
  fetchOptions: {
    credentials: "include",
  },
  plugins: [anonymousClient()],
});
