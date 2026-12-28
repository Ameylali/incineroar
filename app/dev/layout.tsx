import { Metadata } from 'next';
import { ReactNode } from 'react';

import { privateMetadata } from '@/src/utils/seo';

export const metadata: Metadata = {
  ...privateMetadata,
  title: 'Developer tools',
};

export default function DevLayout({ children }: { children: ReactNode }) {
  return children;
}
