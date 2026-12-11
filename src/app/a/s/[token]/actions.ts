'use server';

import { SHARE_TOKEN, withFreshImages, type SettleLink } from './data';

export type PaidResult =
  | { status: 'paid'; link: SettleLink }
  /** The amount changed since the page was read: nothing was recorded. */
  | { status: 'changed'; link: SettleLink }
  | null;

/**
 * Records the items the friend ticked on a settle up link as settled. The
 * Worker does it (pennywise-worker src/groupShareLinks.ts) and returns the
 * page as it now stands. `expected` is the signed amount the page showed
 * (negative when the sharer owes it); the Worker refuses if one has changed.
 */
export async function markSettleUpPaid(
  token: string,
  items: { id: string; expected: number }[]
): Promise<PaidResult> {
  if (!SHARE_TOKEN.test(token)) return null;
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_WORKER_BASE_URL}/group-share-links/${token}/paid`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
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
