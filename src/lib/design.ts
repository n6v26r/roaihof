export type Design = 'new' | 'classic';

const cookieName = 'roaihof-design';
const signalKey = 'roaihof-design-choice';
const eventName = 'roaihof-design-change';

export function readDesignCookie(cookie: string): Design {
  return cookie.split(';').some(part => part.trim() === `${cookieName}=classic`) ? 'classic' : 'new';
}

export function getDesign(): Design {
  return document.documentElement.dataset.design === 'classic' ? 'classic' : 'new';
}

export function getServerDesign(): Design {
  return 'new';
}

function applyDesign(design: Design) {
  const value = design === 'classic' ? 'classic' : 'ledger';
  if (document.documentElement.dataset.design !== value) {
    document.documentElement.dataset.design = value;
    window.dispatchEvent(new Event(eventName));
  }
}

export function setDesign(design: Design) {
  document.cookie = `${cookieName}=${design}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
  applyDesign(design);
  try {
    // Signal other tabs; their listeners only read the cookie and never write back.
    localStorage.setItem(signalKey, design);
  } catch {
    // The preference cookie works independently of localStorage.
  }
}

export function subscribeDesign(callback: () => void) {
  const refresh = () => applyDesign(readDesignCookie(document.cookie));
  const storageChanged = (event: StorageEvent) => {
    if (event.key === signalKey) refresh();
  };
  window.addEventListener(eventName, callback);
  window.addEventListener('storage', storageChanged);
  window.addEventListener('focus', refresh);
  window.addEventListener('pageshow', refresh);
  refresh();
  return () => {
    window.removeEventListener(eventName, callback);
    window.removeEventListener('storage', storageChanged);
    window.removeEventListener('focus', refresh);
    window.removeEventListener('pageshow', refresh);
  };
}
