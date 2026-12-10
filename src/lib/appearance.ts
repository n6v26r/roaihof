export type Theme = 'mocha' | 'latte';
export type ThemePreference = Theme | 'system';

const themeStorageKey = 'roaihof-theme';

export function normalizeTheme(value: string | null): ThemePreference {
  if (value === 'mocha' || value === 'dark') return 'mocha';
  if (value === 'latte' || value === 'light') return 'latte';
  return 'system';
}

export function getThemePreference(): ThemePreference {
  try {
    return normalizeTheme(window.localStorage.getItem(themeStorageKey));
  } catch {
    return 'system';
  }
}

export function resolvedTheme(preference: ThemePreference): Theme {
  if (preference !== 'system') return preference;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'latte' : 'mocha';
}

export function setThemePreference(preference: ThemePreference) {
  document.documentElement.dataset.theme = resolvedTheme(preference);
  document.documentElement.dataset.themePreference = preference;
  try {
    if (preference === 'system') window.localStorage.removeItem(themeStorageKey);
    else window.localStorage.setItem(themeStorageKey, preference);
  } catch {
    // Applying a preference must also work when browser storage is unavailable.
  }
}

export function observeSystemTheme() {
  const media = window.matchMedia('(prefers-color-scheme: light)');
  const sync = () => {
    const preference = getThemePreference();
    document.documentElement.dataset.themePreference = preference;
    document.documentElement.dataset.theme = resolvedTheme(preference);
  };
  const systemChanged = () => {
    if (document.documentElement.dataset.themePreference === 'system') {
      document.documentElement.dataset.theme = media.matches ? 'latte' : 'mocha';
    }
  };
  const storageChanged = (event: StorageEvent) => {
    if (event.key === themeStorageKey || event.key === null) sync();
  };
  sync();
  media.addEventListener('change', systemChanged);
  window.addEventListener('storage', storageChanged);
  return () => {
    media.removeEventListener('change', systemChanged);
    window.removeEventListener('storage', storageChanged);
  };
}

export function toggleTheme() {
  setThemePreference(document.documentElement.dataset.theme === 'latte' ? 'mocha' : 'latte');
}
