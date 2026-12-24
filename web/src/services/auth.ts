import API from "@/lib/api";

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export const login = async (payload: LoginPayload) => {
  const { data } = await API.post("/auth/login", payload);
  return data;
};

export const register = async (payload: RegisterPayload) => {
  const { data } = await API.post("/auth/register", payload);
  return data;
};

export const logout = async () => {
  const { data } = await API.post("/auth/logout");
  return data;
};

export const getCurrentUser = async () => {
  const { data } = await API.get("/auth/me");
  return data;
};
