import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { MotionProvider } from '../components/motion/MotionSystem';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'INNOVANTA 2.0 — Manifest. Build. Impact.',
  description: 'Innovation, collaboration, networking, and opportunity ecosystem.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-canvas font-sans text-slate-900 antialiased selection:bg-sky-100 selection:text-sky-900">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
