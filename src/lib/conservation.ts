// Share the profit pledge rate across the public tracker, reports and order records.
export const CONSERVATION_PERCENTAGE = 30;
export const CONSERVATION_PROGRAM = 'wildatlas-v1';

// Original Stripe sales calculation, retained for historical reconciliation.
export function contributionPence(productPence: number): number {
  if (!Number.isSafeInteger(productPence) || productPence < 0) {
    throw new Error('Invalid product amount');
  }
  return Math.round(productPence / 10);
}

export function conservationQuarter(now = new Date()) {
  const year = now.getUTCFullYear();
  const month = Math.floor(now.getUTCMonth() / 3) * 3;
  const start = new Date(Date.UTC(year, month, 1));
  const end = new Date(Date.UTC(year, month + 3, 1));
  const format = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });
  return {
    start: start.getTime() / 1000,
    end: end.getTime() / 1000,
    label: `${format.format(start)}–${format.format(new Date(Date.UTC(year, month + 2, 1)))} ${year}`,
  };
}
