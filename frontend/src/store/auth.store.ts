import { create } from 'zustand';
import { api } from '@/lib/api';
import { AuthResponse, UiConfig, UserProfile } from '@/type';

interface AuthState {
  user: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  isInitialized: boolean;
  setAuth: (data: AuthResponse) => void;
  fetchMe: () => Promise<void>;
  updateUiConfigLocal: (config: UiConfig) => void;
  logout: () => void;
}

const applyThemeToDom = (theme?: 'light' | 'dark') => {
  if (typeof document === 'undefined') return;
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  isLoading: false,
  isInitialized: false,

  setAuth: ({ access_token, user }) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('access_token', access_token);
    }
    applyThemeToDom(user.ui_config?.theme);
    set({ token: access_token, user, isInitialized: true });
  },

  fetchMe: async () => {
    if (typeof window === 'undefined') return;
    const savedToken = localStorage.getItem('access_token');
    if (!savedToken) {
      set({ user: null, token: null, isInitialized: true });
      return;
    }

    set({ isLoading: true });
    try {
      // Đổi thành '/auth/me' nếu endpoint Get Me ở Backend của bạn là /api/auth/me
      const { data } = await api.get<UserProfile>('/users/me');
      applyThemeToDom(data.ui_config?.theme);
      set({ user: data, token: savedToken, isLoading: false, isInitialized: true });
    } catch {
      localStorage.removeItem('access_token');
      set({ user: null, token: null, isLoading: false, isInitialized: true });
    }
  },

  updateUiConfigLocal: (config) => {
    const current = get().user;
    if (!current) return;
    const merged = { ...current.ui_config, ...config };
    applyThemeToDom(merged.theme);
    set({ user: { ...current, ui_config: merged } });
  },

  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('access_token');
    }
    applyThemeToDom('light');
    set({ user: null, token: null, isInitialized: true });
  },
}));