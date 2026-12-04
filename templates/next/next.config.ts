import type { NextConfig } from 'next';

// Cache Components: the page data is cached by the 'use cache' function of src/app/[[...path]]/page.tsx and tagged
// with the purge tags of Exponential's answer; /api/revalidate drops exactly those tags when content changes.
const config: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
};

export default config;
