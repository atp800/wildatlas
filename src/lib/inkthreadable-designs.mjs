function validArtworkUrl(address) {
  if (typeof address !== 'string') return false;
  try {
    const url = new URL(address);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}

function artwork(value) {
  if (Array.isArray(value)) {
    if (!value.length) throw new Error('Enter at least one Inkthreadable decoration.');
    const titles = new Set();
    return value.map(entry => {
      const title = typeof entry?.title === 'string' ? entry.title.trim() : '';
      if (!title || /[\u0000-\u001f\u007f]/.test(title) || !validArtworkUrl(entry?.src)) {
        throw new Error('Use the exact Inkthreadable decoration title and a public HTTPS artwork URL.');
      }
      const key = title.toLowerCase();
      if (titles.has(key)) throw new Error('Each Inkthreadable decoration must have a unique title.');
      titles.add(key);
      const palette = entry.palette ?? [];
      if (!Array.isArray(palette) || palette.length > 6 ||
          !palette.every(colour => typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour)) ||
          (/\bembroidery\b/i.test(title) && !palette.length)) {
        throw new Error('For embroidery, enter one to six Inkthreadable thread colours as #RRGGBB hex values.');
      }
      return { title, src: entry.src, ...(palette.length ? { palette } : {}) };
    });
  }
  if (!value || typeof value !== 'object') throw new Error('Enter Inkthreadable print placements and artwork URLs.');
  const entries = Object.entries(value);
  if (!entries.length) throw new Error('Enter at least one Inkthreadable print placement.');
  for (const [placement, address] of entries) {
    if (/(^|[-_])embroidery(?=$|[-_])/i.test(placement)) {
      throw new Error('Use exact Inkthreadable decorations with a thread palette for embroidery.');
    }
    if (!/^[a-z][a-z0-9_-]{0,31}$/.test(placement) || !validArtworkUrl(address)) {
      throw new Error('Use Inkthreadable placement names and public HTTPS artwork URLs.');
    }
  }
  return Object.fromEntries(entries);
}

export function artworkSnapshot({ designs, decorations }) {
  // Optional CMS fields may be written as an empty map or an empty list.
  if (designs && typeof designs === 'object' && !Array.isArray(designs) && !Object.keys(designs).length) designs = undefined;
  if (Array.isArray(decorations) && !decorations.length) decorations = undefined;
  if (designs !== undefined && decorations !== undefined) throw new Error('Choose either simple Inkthreadable designs or exact decorations at each product or variant.');
  if (designs === undefined && decorations === undefined) return undefined;
  if (decorations !== undefined && !Array.isArray(decorations)) throw new Error('Enter Inkthreadable decorations as a list.');
  if (Array.isArray(designs)) throw new Error('Use decorations for a list of exact Inkthreadable placements.');
  // One separate Stripe metadata value per order line. Preserve the configured thread order.
  const snapshot = JSON.stringify(artwork(decorations ?? designs));
  if (snapshot.length > 500) throw new Error('Inkthreadable artwork settings exceed Stripe’s 500-character metadata limit. Use shorter URLs.');
  return snapshot;
}

export function inkthreadableOrderDesigns(snapshot) {
  const saved = artwork(JSON.parse(snapshot));
  if (!Array.isArray(saved)) return saved;
  return saved.map(({ title, src, palette }) => ({ title, src, ...(palette ? { decoration: { palette } } : {}) }));
}
