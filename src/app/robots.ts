import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://findora.niat.edu';
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/about', '/how-it-works', '/login', '/register'],
        disallow: ['/dashboard', '/admin', '/items/', '/verification/', '/recovery', '/my-reports'],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
