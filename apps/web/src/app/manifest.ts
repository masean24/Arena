import type { MetadataRoute } from 'next';
import { BRAND } from '@arenaverse/config';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRAND.name} — Multi-Genre Party & Bot Arena`,
    short_name: BRAND.name,
    description: BRAND.tagline.id,
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#0a0e17',
    theme_color: '#0a0e17',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  };
}
