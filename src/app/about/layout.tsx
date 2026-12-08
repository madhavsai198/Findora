import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'About FINDORA',
  description:
    'Learn how FINDORA helps NIAT students and campus teams protect belongings, verify ownership with privacy-preserving AI, and coordinate safe returns.',
};

export default function AboutLayout({ children }: { children: ReactNode }) {
  return children;
}
