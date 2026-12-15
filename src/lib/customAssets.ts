import manifest from '../../public/custom-assets/manifest.json';

// Group and category images, exported from the app's registry by
// mobile-splitzy scripts/export-web-group-avatars.mjs. A key this site
// doesn't have yet (added in a newer app) shows the default group image.
const KEYS = new Set<string>(manifest.keys);

export const customAssetUrl = (key: string | null | undefined) =>
  `/custom-assets/${key && KEYS.has(key) ? key : manifest.fallback}.png`;
