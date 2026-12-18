import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { TalkieProvider } from 'talkiejs/react';
import './globals.css';

export const metadata: Metadata = {
  title: 'TalkieJS · Next.js App Router sample',
  description:
    'Voice commands, speech synthesis, and a Server Component page using TalkieJS.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {/* TalkieProvider is a Client Component. Passing Server Component
            children through it keeps the page itself server-rendered. */}
        <TalkieProvider lang="en-US">{children}</TalkieProvider>
      </body>
    </html>
  );
}
