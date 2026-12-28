import { Metadata } from 'next';
import { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Training' };

export default function TrainingLayout({ children }: { children: ReactNode }) {
  return children;
}
