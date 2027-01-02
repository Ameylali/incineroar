import { Metadata } from 'next';
import { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Metagame' };

export default function MetagameLayout({ children }: { children: ReactNode }) {
  return children;
}
