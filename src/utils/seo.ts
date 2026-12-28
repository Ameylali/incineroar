import { Metadata } from 'next';

export const SITE_NAME = 'FakeOut Labs';
export const SITE_DESCRIPTION =
  'Tools for competitive Pokémon VGC: manage teams, track training battles, and explore tournament results and metagame analysis with FakeOut Labs.';

export const getSiteUrl = () => {
  const url = new URL(
    process.env.NEXT_PUBLIC_APP_URL ??
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : 'http://localhost:3000'),
  );
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error('NEXT_PUBLIC_APP_URL must be an HTTP(S) site origin');
  }
  return url;
};

export const canIndexSite = () => {
  const url = getSiteUrl();
  if (
    url.protocol !== 'https:' ||
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  )
    return false;
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') {
    return false;
  }
  if (
    process.env.NEXT_PUBLIC_ENVIRONMENT &&
    !['production', 'prod'].includes(process.env.NEXT_PUBLIC_ENVIRONMENT)
  )
    return false;
  return (
    process.env.VERCEL_ENV === 'production' ||
    ['production', 'prod'].includes(
      process.env.NEXT_PUBLIC_ENVIRONMENT ?? '',
    ) ||
    process.env.NODE_ENV === 'production'
  );
};

export const privateMetadata: Metadata = {
  robots: { index: false, follow: false },
};
