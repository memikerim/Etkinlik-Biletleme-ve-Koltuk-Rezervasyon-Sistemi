import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthResponse, UserProfileDto, UserRole } from '../types/api';

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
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
      firstName: null,
      lastName: null,
      role: null,
      user: null,
      sessionExpired: false,
      setAuth: (auth) =>
        set((state) => ({
          accessToken: auth.accessToken,
          refreshToken: auth.refreshToken,
          email: auth.email,
          firstName: auth.firstName ?? (state.email === auth.email ? state.firstName : null),
          lastName: auth.lastName ?? (state.email === auth.email ? state.lastName : null),
          role: auth.role,
          sessionExpired: false,
        })),
      setUser: (user) =>
        set({
          user,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
        }),
      clearAuth: () =>
        set({
          accessToken: null,
          refreshToken: null,
          email: null,
          firstName: null,
          lastName: null,
          role: null,
          user: null,
          sessionExpired: false,
        }),
      markSessionExpired: () =>
        set({
          accessToken: null,
          refreshToken: null,
          email: null,
          firstName: null,
          lastName: null,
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
        firstName: state.firstName,
        lastName: state.lastName,
        role: state.role,
        user: state.user,
      }),
    },
  ),
);
