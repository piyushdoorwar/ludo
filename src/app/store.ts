/** Small things kept on this device. Storage may be missing or full, and the game still works. */
export const store = {
  get(key: string): string | null {
    try { return localStorage.getItem(`ludo.${key}`); } catch { return null; }
  },
  set(key: string, value: string | null) {
    try {
      if (value === null) localStorage.removeItem(`ludo.${key}`);
      else localStorage.setItem(`ludo.${key}`, value);
    } catch { /* kept only until the page closes */ }
  },
};
