import {
  applyAffiliateConsent, applyGoogleConsent, clearGoogleCookies,
  onConsentStorageChange, readConsent, saveConsent,
  type ConsentChoices,
} from './consent';

const forms = document.querySelectorAll<HTMLFormElement>('[data-consent-form]');
const banner = document.querySelector<HTMLElement>('[data-consent-banner]')!;
const details = banner.querySelector<HTMLElement>('[data-consent-details]')!;
const expand = banner.querySelector<HTMLButtonElement>('[data-consent-expand]')!;
const opener = document.querySelector<HTMLButtonElement>('[data-consent-open]')!;
const fieldset = document.querySelector<HTMLFieldSetElement>('[data-consent-fields]');
const status = document.querySelector<HTMLElement>('[data-consent-status]');
const choices = ['analytics', 'marketing', 'affiliate'] as const;
let current = readConsent();
let openedFromFooter = false;

function showDetails(open: boolean) {
  details.hidden = !open;
  banner.toggleAttribute('data-expanded', open);
  expand.setAttribute('aria-expanded', String(open));
  expand.setAttribute('aria-label', open ? 'Collapse cookie settings' : 'Expand cookie settings');
  opener.setAttribute('aria-expanded', String(open));
  opener.setAttribute('aria-label', open ? 'Close cookie choices panel' : 'Open cookie choices panel');
}

function syncForm(form: HTMLFormElement) {
  for (const key of choices) {
    const control = form.elements.namedItem(key) as HTMLInputElement;
    control.checked = current?.[key] ?? false;
  }
}

function closeDetails(restoreFocus: boolean) {
  showDetails(false);
  banner.hidden = current !== null || fieldset !== null;
  if (restoreFocus && openedFromFooter) opener.focus({ preventScroll: true });
  else if (restoreFocus && !banner.hidden) expand.focus();
  openedFromFooter = false;
}

function apply(next: ConsentChoices | null, canReload: boolean) {
  const withdrawsGoogleConsent = current?.analytics && (!next?.analytics || (current.marketing && !next.marketing));
  current = next;
  applyAffiliateConsent(next?.affiliate ?? false);
  applyGoogleConsent(next);
  if (next || withdrawsGoogleConsent) clearGoogleCookies(next);
  if (canReload && withdrawsGoogleConsent) location.reload();
}

function commit(next: ConsentChoices) {
  const saved = saveConsent(next);
  apply(next, saved);
  forms.forEach(syncForm);
  closeDetails(true);
  if (status) {
    status.textContent = saved
      ? 'Cookie choices saved.'
      : 'Choices applied on this page. Your browser could not save them.';
  }
}

expand.addEventListener('click', () => {
  if (details.hidden) showDetails(true);
  else closeDetails(true);
});

opener.addEventListener('click', () => {
  if (!details.hidden) {
    closeDetails(true);
    return;
  }
  syncForm(banner.querySelector('form')!);
  openedFromFooter = true;
  banner.hidden = false;
  showDetails(true);
  expand.focus({ preventScroll: true });
});

banner.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeDetails(true);
});

for (const form of forms) {
  form.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const choice = event.target.closest<HTMLButtonElement>('[data-consent-choice]')?.dataset.consentChoice;
    if (!choice) return;
    const analyticsAndAffiliate = choice === 'accept' || choice === 'analytics-affiliate';
    commit({ analytics: analyticsAndAffiliate, marketing: choice === 'accept', affiliate: analyticsAndAffiliate });
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    commit({
      analytics: data.has('analytics'),
      marketing: data.has('marketing'),
      affiliate: data.has('affiliate'),
    });
  });
}

apply(current, false);
forms.forEach(syncForm);
banner.hidden = current !== null || fieldset !== null;
if (!banner.hidden) showDetails(true);
opener.hidden = false;
if (fieldset) fieldset.disabled = false;
onConsentStorageChange(() => {
  const saved = readConsent();
  if (JSON.stringify(saved) === JSON.stringify(current)) return;
  apply(saved, true);
  forms.forEach(syncForm);
  closeDetails(false);
  if (status) status.textContent = '';
});
