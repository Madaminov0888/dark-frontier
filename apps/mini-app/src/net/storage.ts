/** Browser storage that quietly does nothing where it is blocked. */
export function remember(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(`df-${key}`);
    else localStorage.setItem(`df-${key}`, value);
  } catch {
    // Private windows can refuse storage. The app works without it.
  }
}
export function recall(key: string): string | null {
  try {
    return localStorage.getItem(`df-${key}`);
  } catch {
    return null;
  }
}
