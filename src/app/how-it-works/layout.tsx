import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'How FINDORA Works',
  description:
    'Step-by-step guide to pre-registering valuables, reporting lost or found items, passing ownership verification challenges, and confirming safe campus handoffs.',
};

export default function HowItWorksLayout({ children }: { children: ReactNode }) {
  return children;
}
