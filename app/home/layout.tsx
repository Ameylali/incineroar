import { Metadata } from 'next';
import { ReactNode } from 'react';

import { privateMetadata, SITE_NAME } from '@/src/utils/seo';

import AppLayout from './components/AppLayout';

export const metadata: Metadata = {
  ...privateMetadata,
  title: { absolute: SITE_NAME, template: `%s - ${SITE_NAME}` },
};

export default function HomeLayout({ children }: { children: ReactNode }) {
  return <AppLayout>{children}</AppLayout>;
}
