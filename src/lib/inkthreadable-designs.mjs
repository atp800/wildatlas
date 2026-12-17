// A separate Stripe metadata value snapshots the print files per paid line.
// Twenty cart lines use at most forty metadata keys, plus the tracker key.
export function printDesigns(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Enter Inkthreadable print placements and artwork URLs.');
  const entries = Object.entries(value);
  if (!entries.length) throw new Error('Enter at least one Inkthreadable print placement.');
  for (const [placement, address] of entries) {
    let url;
    if (typeof address === 'string') {
      try { url = new URL(address); } catch { /* Report the field without echoing its value. */ }
    }
    if (!/^[a-z][a-z0-9_-]{0,31}$/.test(placement) || !url || url.protocol !== 'https:' || url.username || url.password) {
      throw new Error('Use Inkthreadable placement names and public HTTPS artwork URLs.');
    }
  }
  const snapshot = JSON.stringify(Object.fromEntries(entries));
  if (snapshot.length > 500) throw new Error('Inkthreadable artwork URLs exceed Stripe’s 500-character metadata limit. Use shorter URLs.');
  return snapshot;
}
