'use server';

import { SHARE_TOKEN, withFreshImages, type SettleLink } from './data';

/**
 * The friend says they paid, on a settle up link: one item, or everything
 * open in a currency. The Worker records it (pennywise-worker
 * src/groupShareLinks.ts) and returns the page as it now stands.
 */
export async function markSettleUpPaid(
  token: string,
  request: { itemIndex: number } | { itemId: string } | { currency: string }
): Promise<SettleLink | null> {
  if (!SHARE_TOKEN.test(token)) return null;
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_WORKER_BASE_URL}/group-share-links/${token}/paid`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      cache: 'no-store',
    }
  );
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    console.error('Unable to mark settle up link paid', response.status, json);
    return null;
  }
  return withFreshImages(json.data as SettleLink);
}
