import './globals.css';

import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { Metadata } from 'next';
import { ReactNode } from 'react';

import {
  canIndexSite,
  getSiteUrl,
  SITE_DESCRIPTION,
  SITE_NAME,
} from '@/src/utils/seo';

import Providers from './Providers';

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  applicationName: SITE_NAME,
  title: {
    default: `${SITE_NAME} - Pokémon VGC Tools`,
    template: `%s - ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  robots: { index: canIndexSite(), follow: true },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: SITE_NAME,
    title: `${SITE_NAME} - Pokémon VGC Tools`,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_NAME} - Pokémon VGC Tools`,
    description: SITE_DESCRIPTION,
  },
};

const RootLayout = ({
  children,
}: Readonly<{
  children: ReactNode;
}>) => {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
};

export default RootLayout;
