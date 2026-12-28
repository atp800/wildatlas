export type ConsentChoices = {
  analytics: boolean;
  marketing: boolean;
  affiliate: boolean;
};

const storageKey = 'wildatlas:consent:v1';
const measurementId = 'G-K0SDBE463E';

type GoogleConsent = Record<
  'analytics_storage' | 'ad_storage' | 'ad_user_data' | 'ad_personalization',
  'granted' | 'denied'
>;

const google = window as Window & {
  dataLayer?: unknown[];
  'ga-disable-G-K0SDBE463E'?: boolean;
};

export function readConsent(): ConsentChoices | null {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (
      saved && typeof saved.analytics === 'boolean' &&
      typeof saved.marketing === 'boolean' && typeof saved.affiliate === 'boolean'
    ) {
      return { analytics: saved.analytics, marketing: saved.marketing, affiliate: saved.affiliate };
    }
  } catch { /* A fresh opt-in is required if storage is unavailable. */ }
  return null;
}

export function saveConsent(choices: ConsentChoices): boolean {
  try {
    localStorage.setItem(storageKey, JSON.stringify(choices));
    return true;
  } catch {
    return false;
  }
}

export function onConsentStorageChange(callback: () => void) {
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) callback();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) callback();
  });
}

function googleConsent(choices: ConsentChoices | null): GoogleConsent {
  const advertising = choices?.marketing ? 'granted' : 'denied';
  return {
    analytics_storage: choices?.analytics ? 'granted' : 'denied',
    ad_storage: advertising,
    ad_user_data: advertising,
    ad_personalization: advertising,
  };
}

function queueGoogleConsent(command: 'default' | 'update', state: GoogleConsent) {
  // Google consumes the arguments object used by its standard gtag wrapper.
  function gtag(_command: 'consent', _mode: typeof command, _state: GoogleConsent) {
    (google.dataLayer ??= []).push(arguments);
  }
  gtag('consent', command, state);
}

let gtmStarted = false;

export function applyGoogleConsent(choices: ConsentChoices | null) {
  google['ga-disable-G-K0SDBE463E'] = !choices?.analytics;
  if (gtmStarted) {
    queueGoogleConsent('update', googleConsent(choices));
    return;
  }
  // The existing web container's destination is GA4. The confirmation URL
  // contains a Stripe Checkout session ID, so it is excluded from tracking.
  if (!choices?.analytics || /^\/success\/?$/.test(location.pathname)) return;

  gtmStarted = true;
  queueGoogleConsent('default', googleConsent(null));
  queueGoogleConsent('update', googleConsent(choices));
  google.dataLayer!.push(
    { 'gtm.start': Date.now(), event: 'gtm.js' },
    { event: 'wildatlas_analytics_granted' },
  );

  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-NVLX56RN';
  document.head.append(script);
}

export function clearGoogleCookies(choices: ConsentChoices | null) {
  const domains = location.hostname === 'wildatlas.org' || location.hostname.endsWith('.wildatlas.org')
    ? ['', 'wildatlas.org', location.hostname]
    : [''];

  for (const entry of document.cookie.split(';')) {
    const name = entry.trim().split('=', 1)[0];
    const analytics = name === '_ga' || name === `_ga_${measurementId.slice(2)}`;
    const advertising = name.startsWith('_gcl_');
    if ((!choices?.analytics && analytics) || (!choices?.marketing && advertising)) {
      for (const domain of new Set(domains)) {
        document.cookie = `${name}=; Max-Age=0; Path=/${domain ? `; Domain=${domain}` : ''}`;
      }
    }
  }
}

export function applyAffiliateConsent(allowed: boolean) {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href*="awin1.com/"]')) {
    const url = new URL(link.href);
    if (url.hostname !== 'www.awin1.com' && url.hostname !== 'awin1.com') continue;
    url.searchParams.set('cons', allowed ? '1' : '0');
    link.href = url.href;
  }
}
