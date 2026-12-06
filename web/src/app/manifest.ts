import type { MetadataRoute } from 'next';

// Lets Chrome install Munim on the home screen ("Install app" / "Add to Home screen").
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Munim',
    short_name: 'Munim',
    description: 'Billing, stock and accounts',
    start_url: '/',
    display: 'standalone',
    background_color: '#0B0B0A',
    theme_color: '#0B0B0A',
    icons: [
      { src: '/app-icon/192', sizes: '192x192', type: 'image/png' },
      { src: '/app-icon/512', sizes: '512x512', type: 'image/png' },
      { src: '/app-icon/512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
