import { Metadata } from 'next';
import { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Other tools' };

export default function ToolsLayout({ children }: { children: ReactNode }) {
  return children;
}
