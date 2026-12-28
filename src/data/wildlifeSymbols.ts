import manifest from '../assets/travel/wildlife-symbols/manifest.json';
import sprite from '../assets/travel/wildlife-symbols/sprite.svg?url';

export function wildlifeSymbolHref(type: string) {
  if (!Object.hasOwn(manifest, type)) return undefined;
  const path = manifest[type as keyof typeof manifest];
  return sprite + '#' + path.slice('icons/'.length, -'.svg'.length);
}
