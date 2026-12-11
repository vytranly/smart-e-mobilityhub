import { create } from 'zustand';

interface UiState {
  theme: 'light' | 'dark';
  layout: 'default' | 'compact';
  toggleTheme: () => void;
  setLayout: (layout: 'default' | 'compact') => void;
}

export const useUiStore = create<UiState>((set) => ({
  theme: 'light',
  layout: 'default',
  toggleTheme: () =>
    set((state) => {
      const next = state.theme === 'light' ? 'dark' : 'light';
      document.documentElement.classList.toggle('dark', next === 'dark');
      return { theme: next };
    }),
  setLayout: (layout) => set({ layout }),
}));
