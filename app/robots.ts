import { MetadataRoute } from 'next';

import { canIndexSite, getSiteUrl } from '@/src/utils/seo';

export default function robots(): MetadataRoute.Robots {
  if (!canIndexSite()) {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/home', '/dev'],
    },
    sitemap: new URL('/sitemap.xml', getSiteUrl()).href,
  };
}
