import type { Metadata, Viewport } from 'next';
import { BRAND } from '@arenaverse/config';
import { PwaRegistrar } from '@/components/PwaRegistrar';
import { SessionProvider } from '@/lib/session';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#120D0A',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
  title: `${BRAND.name} — ${BRAND.tagline.id}`,
  description:
    'Platform game web terpadu: card game, board game, party game, dan game 3D. Main solo melawan bot atau mabar multiplayer via kode room & room publik.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700;9..144,800&family=JetBrains+Mono:wght@500;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <SessionProvider>
          <PwaRegistrar />
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}
