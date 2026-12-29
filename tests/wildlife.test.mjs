import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const animals = read('../src/data/wildlife.json');
const icons = read('../src/assets/travel/wildlife-symbols/manifest.json');
const events = 'Events and phenomena';

test('Wildlife records use the Atlas taxonomy and have a photo or type icon', () => {
  const names = new Set();
  const subtypes = new Map();
  for (const a of animals) {
    assert.ok(a.name.trim() && !names.has(a.name) && a.sites.length, a.name);
    names.add(a.name);
    assert.ok(['Mammal', 'Bird', 'Reptile', 'Amphibian', 'Fish', 'Invertebrate', 'Protist'].includes(a.group), a.name);
    assert.ok(['Terrestrial', 'Marine', 'Freshwater', 'Semi-aquatic'].includes(a.habitat), a.name);
    assert.ok(icons[a.type], a.type);
    for (const path of ['wildlife-symbols/' + icons[a.type], a.image].filter(Boolean)) {
      assert.ok(existsSync(new URL('../src/assets/travel/' + path, import.meta.url)), path);
    }
    if (a.subtype === null || a.type === events) continue;
    assert.ok(a.subtype?.trim(), a.name);
    const key = a.type + ' / ' + a.subtype;
    subtypes.set(key, (subtypes.get(key) ?? 0) + 1);
  }
  for (const [key, n] of subtypes) assert.ok(n >= 2, key);
  for (const a of animals.filter(a => a.type === events && a.subtype)) {
    assert.ok(animals.some(b => b.type !== events && b.subtype === a.subtype), a.name);
  }
});

test('Wildlife locations have distinct pins, meaningful descriptions and consistent fields', () => {
  const centres = new Map();
  for (const a of animals) {
    const places = new Set();
    const pins = new Set();
    for (const s of a.sites) {
      const key = [a.name, s.location, s.country].join(' / ');
      const pin = [s.latitude, s.longitude].join(',');
      assert.ok(s.location.trim() && s.country.trim() && s.description.trim(), key);
      assert.ok(!places.has(key) && !pins.has(pin), key);
      places.add(key);
      pins.add(pin);
      assert.ok(Number.isFinite(s.latitude) && Math.abs(s.latitude) <= 90, key);
      assert.ok(Number.isFinite(s.longitude) && Math.abs(s.longitude) <= 180, key);
      assert.ok(s.countrywide === undefined || typeof s.countrywide === 'boolean', key);
      if (s.countrywide) {
        assert.equal(s.location, s.country, key);
        if (centres.has(s.country)) assert.equal(pin, centres.get(s.country), key);
        centres.set(s.country, pin);
      }
      assert.ok([null, 'Very Unlikely', 'Unlikely', 'Reasonable', 'Likely', 'Very Likely'].includes(s.likelihood), key);
      if (s.ethics !== undefined) {
        assert.ok(['ethical-concerns', 'unethical'].includes(s.ethics) && s.ethicsNote?.trim(), key);
      }
      for (const link of s.links ?? []) assert.ok(link.label.trim() && /^\/(?!\/)/.test(link.url), key);
    }
  }
});

test('Viewing months form ordered windows and every peak is possible', () => {
  for (const a of animals) for (const s of a.sites) {
    const key = [a.name, s.location, s.country].join(' / ');
    for (const months of [s.possibleMonths, s.bestMonths]) {
      assert.ok(Array.isArray(months), key);
      assert.ok(months.every(m => Number.isInteger(m) && m >= 1 && m <= 12), key);
      assert.equal(new Set(months).size, months.length, key);
      const offsets = months.map(m => (m - months[0] + 12) % 12);
      assert.deepEqual(offsets, [...offsets].sort((a, b) => a - b), key);
      if (months.length < 12) assert.ok(!(months.includes(12) && months[0] === 1), key);
    }
    assert.ok(s.bestMonths.every(m => s.possibleMonths.includes(m)), key);
  }
});
