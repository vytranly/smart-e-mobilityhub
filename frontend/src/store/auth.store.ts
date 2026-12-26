import { create } from 'zustand';
import { api } from '@/lib/api';
import { reconnectSocket } from '@/lib/socket';
import { AuthResponse, UiConfig, UserProfile } from '@/type';

interface AuthState {
  user: UserProfile | null;
  token: string | null;
  language: 'vi' | 'en';
  isLoading: boolean;
  isInitialized: boolean;
  setAuth: (data: AuthResponse) => void;
  fetchMe: () => Promise<void>;
  setLanguage: (lang: 'vi' | 'en') => Promise<void>;
  updateUiConfig: (config: UiConfig) => Promise<void>;
  updateUiConfigLocal: (config: UiConfig) => void;
  logout: () => void;
}

const applyThemeToDom = (theme?: 'light' | 'dark') => {
  if (typeof document === 'undefined' || !theme) return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    localStorage.setItem('theme', theme);
  } catch {
    // ignore storage quota errors
  }
};

const applyLanguageToDom = (language?: 'vi' | 'en') => {
  if (typeof document === 'undefined' || !language) return;
  document.documentElement.lang = language;
  try {
    localStorage.setItem('language', language);
  } catch {
    // ignore storage quota errors
  }
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  language: 'vi',
  isLoading: false,
  isInitialized: false,

  setAuth: ({ access_token, user }) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('access_token', access_token);
    }
    if (user.ui_config?.theme) {
      applyThemeToDom(user.ui_config.theme);
    }
    const nextLang = user.ui_config?.language ?? get().language;
    applyLanguageToDom(nextLang);
    set({ token: access_token, user, language: nextLang, isInitialized: true });
    reconnectSocket();
  },

  fetchMe: async () => {
    if (typeof window === 'undefined') return;
    const savedLang = localStorage.getItem('language');
    if (savedLang === 'en' || savedLang === 'vi') {
      set({ language: savedLang });
    }
    const savedToken = localStorage.getItem('access_token');
    if (!savedToken) {
      set({ user: null, token: null, isInitialized: true });
      return;
    }

    set({ isLoading: true });
    try {
      const { data } = await api.get<UserProfile>('/users/me');
      if (data.ui_config?.theme) {
        applyThemeToDom(data.ui_config.theme);
      }
      const nextLang = data.ui_config?.language ?? get().language;
      applyLanguageToDom(nextLang);
      set({ user: data, token: savedToken, language: nextLang, isLoading: false, isInitialized: true });
    } catch {
      localStorage.removeItem('access_token');
      set({ user: null, token: null, isLoading: false, isInitialized: true });
    }
  },

  setLanguage: async (lang) => {
    applyLanguageToDom(lang);
    set({ language: lang });
    if (get().token) {
      await get().updateUiConfig({ language: lang });
    }
  },

  updateUiConfigLocal: (config) => {
    const current = get().user;
    if (config.theme) applyThemeToDom(config.theme);
    if (config.language) {
      applyLanguageToDom(config.language);
      set({ language: config.language });
    }
    if (!current) return;
    const merged = { ...current.ui_config, ...config };
    set({ user: { ...current, ui_config: merged } });
  },

  updateUiConfig: async (config) => {
    get().updateUiConfigLocal(config);
    if (!get().token) return;
    try {
      const { data } = await api.patch<{ ui_config: UiConfig }>('/users/me/ui-config', config);
      const current = get().user;
      if (current && data?.ui_config) {
        set({ user: { ...current, ui_config: data.ui_config } });
      }
    } catch {
      // Giữ trạng thái local nếu mạng gián đoạn
    }
  },

  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('access_token');
    }
    set({ user: null, token: null, isInitialized: true });
    reconnectSocket();
  },
}));
