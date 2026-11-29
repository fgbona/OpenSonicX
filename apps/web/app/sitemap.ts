import type { MetadataRoute } from 'next';
import { ABOUT_PATH, absoluteUrl } from '@/lib/seo';

// The static export writes it once, as sitemap.xml.
export const dynamic = 'force-static';

// The editor itself and the project page (/preview renders nothing in production).
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: absoluteUrl('/'), changeFrequency: 'monthly', priority: 1 },
    { url: absoluteUrl(ABOUT_PATH), changeFrequency: 'monthly', priority: 0.8 },
  ];
}
