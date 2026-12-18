import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // TalkieJS ships prebuilt ESM, CJS, and TypeScript declarations.
  // The `talkiejs/react` entry starts with a 'use client' directive, so it can
  // be imported from Server Components (e.g. app/layout.tsx) and used in
  // Client Components without any extra transpilation configuration.
};

export default nextConfig;
