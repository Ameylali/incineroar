import { Metadata } from 'next';
import { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Teams' };

export default function TeamsLayout({ children }: { children: ReactNode }) {
  return children;
}
