import { create } from "zustand";
import api from "../services/api";
import type { User, UserRole, VehicleType } from "../types";

interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  role: Extract<UserRole, "passenger" | "driver">;
  vehicle_type?: VehicleType;
}

interface AuthState {
  token: string | null;
  user: User | null;
  loading: boolean;
  initialized: boolean;
  fetchProfile: () => Promise<User | null>;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: localStorage.getItem("access_token"),
  user: null,
  loading: false,
  initialized: false,

  fetchProfile: async () => {
    const token = localStorage.getItem("access_token");

    if (!token) {
      set({ token: null, user: null, initialized: true, loading: false });
      return null;
    }

    set({ loading: true, token });

    try {
      const response = await api.get<User>("/api/v1/users/me");
      set({
        user: response.data,
        token,
        loading: false,
        initialized: true,
      });
      return response.data;
    } catch {
      localStorage.removeItem("access_token");
      set({
        token: null,
        user: null,
        loading: false,
        initialized: true,
      });
      return null;
    }
  },

  login: async (email, password) => {
    set({ loading: true });

    try {
      const response = await api.post<{ access_token: string }>(
        "/api/v1/auth/login",
        { email, password }
      );

      const token = response.data.access_token;
      localStorage.setItem("access_token", token);
      set({ token });

      const user = await get().fetchProfile();

      if (!user) {
        throw new Error("Could not load user profile after login.");
      }

      return user;
    } catch (error) {
      set({ loading: false });
      throw error;
    }
  },

  register: async (payload) => {
    set({ loading: true });

    try {
      await api.post("/api/v1/auth/register", payload);
    } finally {
      set({ loading: false });
    }
  },

  logout: () => {
    localStorage.removeItem("access_token");
    set({ token: null, user: null, initialized: true, loading: false });
  },
}));
