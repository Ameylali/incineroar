import { MetadataRoute } from 'next';

import { canIndexSite, getSiteUrl } from '@/src/utils/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  return canIndexSite() ? [{ url: getSiteUrl().href }] : [];
}
