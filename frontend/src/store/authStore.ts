import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthResponse, UserProfileDto, UserRole } from '../types/api';

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  email: string | null;
  role: UserRole | null;
  user: UserProfileDto | null;
  sessionExpired: boolean;
  setAuth: (auth: AuthResponse) => void;
  setUser: (user: UserProfileDto) => void;
  clearAuth: () => void;
  markSessionExpired: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      email: null,
      role: null,
      user: null,
      sessionExpired: false,
      setAuth: (auth) =>
        set({
          accessToken: auth.accessToken,
          refreshToken: auth.refreshToken,
          email: auth.email,
          role: auth.role,
          sessionExpired: false,
        }),
      setUser: (user) =>
        set({
          user,
          email: user.email,
          role: user.role,
        }),
      clearAuth: () =>
        set({
          accessToken: null,
          refreshToken: null,
          email: null,
          role: null,
          user: null,
          sessionExpired: false,
        }),
      markSessionExpired: () =>
        set({
          accessToken: null,
          refreshToken: null,
          email: null,
          role: null,
          user: null,
          sessionExpired: true,
        }),
    }),
    {
      name: 'ticketing-auth-storage',
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        email: state.email,
        role: state.role,
        user: state.user,
      }),
    },
  ),
);
