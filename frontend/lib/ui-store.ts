'use client';

import { create } from 'zustand';

export type HeaderPanel = 'search' | 'training' | 'explore' | 'account' | 'notifications' | null;

interface UiStore {
  activePanel: HeaderPanel;
  setActivePanel: (panel: HeaderPanel) => void;
  togglePanel: (panel: Exclude<HeaderPanel, null>) => void;
  closePanels: () => void;
  /** Backwards-compatible aliases for search curtain state. */
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  toggleSearch: () => void;
}

export const useUiStore = create<UiStore>(set => ({
  activePanel: null,
  searchOpen: false,
  setActivePanel: panel => set({ activePanel: panel, searchOpen: panel === 'search' }),
  togglePanel: panel =>
    set(state => {
      const next = state.activePanel === panel ? null : panel;
      return { activePanel: next, searchOpen: next === 'search' };
    }),
  closePanels: () => set({ activePanel: null, searchOpen: false }),
  setSearchOpen: open =>
    set(state => ({
      activePanel: open ? 'search' : state.activePanel === 'search' ? null : state.activePanel,
      searchOpen: open,
    })),
  toggleSearch: () =>
    set(state => {
      const next = state.activePanel === 'search' ? null : 'search';
      return { activePanel: next, searchOpen: next === 'search' };
    }),
}));
