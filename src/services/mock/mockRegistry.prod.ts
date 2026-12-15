import type { MockServiceBundle } from './mockRegistry';

// Excluded from production bundles so mock data and dev helpers are never shipped in dist/
export const mockRegistry: MockServiceBundle | null = null;
