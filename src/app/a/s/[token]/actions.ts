'use server';

import { SHARE_TOKEN, withFreshImages, type SettleLink } from './data';

/**
 * The friend says they paid, on a settle up link: one item, or everything
 * open in a currency. The Worker records it (pennywise-worker
 * src/groupShareLinks.ts) and returns the page as it now stands.
 */
export type PaidResult =
  | { status: 'paid'; link: SettleLink }
  /** The amount changed since the page was read: nothing was recorded. */
  | { status: 'changed'; link: SettleLink }
  | null;

export async function markSettleUpPaid(
  token: string,
  request: (
    | { itemIndex: number }
    | { itemId: string }
    | { currency: string }
  ) & {
    /** The amount the page showed; the Worker refuses if it has changed. */
    expected?: number;
  }
): Promise<PaidResult> {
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
  if (response.status === 409 && json?.data?.code === 'AMOUNT_CHANGED')
    return {
      status: 'changed',
      link: await withFreshImages(json.data.data as SettleLink),
    };
  if (!response.ok || !json?.success) {
    console.error('Unable to mark settle up link paid', response.status, json);
    return null;
  }
  return {
    status: 'paid',
    link: await withFreshImages(json.data as SettleLink),
  };
}
