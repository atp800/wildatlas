import { getImage } from 'astro:assets';
import type { APIRoute, ImageMetadata } from 'astro';
import { wildlifeSites, type WildlifeImages, type WildlifeSite } from '../../data/wildlifeSites';

const images = import.meta.glob<ImageMetadata>('../../assets/travel/**/*.{jpeg,jpg,png,webp,avif}', { import: 'default' });

export const GET: APIRoute = async () => {
  const paths = new Set(wildlifeSites.flatMap(site => site.image ? [site.image] : []));
  const media = new Map<string, WildlifeImages>(await Promise.all([...paths].map(async path => {
    const load = images['../../assets/travel/' + path];
    if (!load) throw new Error('Unknown wildlife image: ' + path);
    const src = await load();
    const [pin, card, details] = await Promise.all([
      getImage({ src, width: 96, height: 96 }),
      getImage({ src, width: 180, height: 180 }),
      getImage({ src, width: 640, height: 290 }),
    ]);
    return [path, { pin: pin.src, card: card.src, details: details.src }] as const;
  })));
  const sites: WildlifeSite[] = wildlifeSites.map(({ image, ethicsStatus, ...site }) => ({
    ...site,
    images: image ? media.get(image) : undefined,
    ethicsLabel: ethicsStatus?.label,
  }));
  return new Response(JSON.stringify(sites), { headers: { 'Content-Type': 'application/json' } });
};
