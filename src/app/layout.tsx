import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { AuthProvider } from '@/context/AuthContext';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' });

const campusName = process.env.NEXT_PUBLIC_CAMPUS_NAME || 'NIAT';
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://findora.niat.edu';

export const viewport: Viewport = {
  themeColor: '#1e3a8a',
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `FINDORA (${campusName}) – AI-Powered Lost & Found Detective`,
    template: `%s | FINDORA (${campusName})`,
  },
  description: `Every Lost Item Has a Way Back. Privacy-first, AI-powered Lost & Found platform for campus-wide and multi-event recovery at ${campusName}.`,
  keywords: [
    'FINDORA',
    'lost and found',
    'AI lost and found',
    'campus lost and found',
    `${campusName} lost and found`,
    'item recovery',
    'ownership verification',
  ],
  icons: {
    icon: '/favicon.svg',
  },
  openGraph: {
    type: 'website',
    siteName: 'FINDORA',
    title: `FINDORA (${campusName}) – AI-Powered Lost & Found Detective`,
    description: `Pre-register belongings, report lost or found items across events and campus, and verify ownership securely at ${campusName}.`,
    locale: 'en_US',
  },
  twitter: {
    card: 'summary',
    title: `FINDORA (${campusName}) – AI-Powered Lost & Found Detective`,
    description:
      'Every Lost Item Has a Way Back. Unified AI investigation, multi-factor ownership verification, and safe campus handoffs.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'FINDORA – AI-Powered Lost & Found Detective',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Web',
    description:
      'Hybrid AI Lost & Found platform supporting pre-loss registration, lost reporting, found reporting, ownership verification, and safe handoffs across campuses and events.',
    provider: {
      '@type': 'Organization',
      name: campusName,
    },
  };

  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body className="bg-slate-50 text-slate-900 antialiased selection:bg-indigo-100 selection:text-indigo-900">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
