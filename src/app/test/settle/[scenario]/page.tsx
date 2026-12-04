import { notFound } from 'next/navigation';

import SettleUpView from '@/app/a/s/[token]/SettleUpView';
import type { SettleLink } from '@/app/a/s/[token]/data';

// Dev-only previews of the settle up link page (/a/s/<token>, kind "settle")
// with made-up data. "I've paid" is simulated in the browser; nothing is sent.

const base: Omit<SettleLink, 'items' | 'totals' | 'changed'> = {
  kind: 'settle',
  status: 'active',
  sharedBy: { name: 'Mei Lin' },
  friendName: 'Daniel',
  sharedAt: '2026-11-24T09:30:00.000Z',
  expiresAt: '2026-12-24T09:30:00.000Z',
  paymentMethods: [
    {
      provider: 'PayNow',
      label: 'PayNow',
      type: 'TEXT',
      details: '+65 9123 4567',
      image_key: null,
      image_url: null,
      image_expired_at: null,
      is_primary: true,
    },
    {
      provider: 'Bank',
      label: 'DBS Savings',
      type: 'TEXT',
      details: '012-345678-9',
      image_key: null,
      image_url: null,
      image_expired_at: null,
      is_primary: false,
    },
  ],
};

// Group images (public/custom-assets); an unknown key shows the default.
const AVATARS: Record<string, string> = {
  'Penang weekend': 'vacation-island',
  'Flat 12B': 'suburban-house',
  'Tokyo trip': 'torii-gate',
};

const item = (
  index: number,
  kind: 'group' | 'split',
  label: string,
  currency: string,
  sharedAmount: number,
  remaining = sharedAmount,
  date: string | null = kind === 'split' ? '2026-11-18' : null
) => ({
  index,
  kind,
  label,
  date,
  avatarKey: kind === 'group' ? (AVATARS[label] ?? null) : null,
  currency,
  sharedAmount,
  remaining,
  settled: remaining === 0,
});

const SCENARIOS: Record<string, SettleLink> = {
  // Two groups and three splits, one currency, nothing changed.
  open: {
    ...base,
    changed: false,
    items: [
      item(0, 'group', 'Penang weekend', 'SGD', 86.4),
      item(1, 'group', 'Flat 12B', 'SGD', 42.15),
      item(2, 'split', 'Hotpot at Haidilao', 'SGD', 38.5, 38.5, '2026-11-20'),
      item(3, 'split', 'Grab to airport', 'SGD', 12.8, 12.8, '2026-11-16'),
      item(4, 'split', 'Concert tickets', 'SGD', 148, 148, '2026-11-02'),
    ],
    totals: [{ currency: 'SGD', amount: 327.85 }],
  },
  // Paid part since sending: one item settled, one reduced.
  changed: {
    ...base,
    changed: true,
    items: [
      item(0, 'group', 'Penang weekend', 'SGD', 86.4, 46.4),
      item(1, 'split', 'Hotpot at Haidilao', 'SGD', 38.5, 0, '2026-11-20'),
      item(2, 'split', 'Grab to airport', 'SGD', 12.8, 12.8, '2026-11-16'),
    ],
    totals: [{ currency: 'SGD', amount: 59.2 }],
  },
  // Two currencies: one total and one "I've paid" each.
  multi: {
    ...base,
    changed: false,
    items: [
      item(0, 'group', 'Tokyo trip', 'JPY', 18400),
      item(1, 'split', 'Omakase dinner', 'JPY', 9600, 9600, '2026-11-10'),
      item(2, 'group', 'Flat 12B', 'SGD', 42.15),
    ],
    totals: [
      { currency: 'JPY', amount: 28000 },
      { currency: 'SGD', amount: 42.15 },
    ],
  },
  settled: {
    ...base,
    changed: true,
    items: [
      item(0, 'group', 'Penang weekend', 'SGD', 86.4, 0),
      item(1, 'split', 'Grab to airport', 'SGD', 12.8, 0, '2026-11-16'),
    ],
    totals: [],
  },
  'no-methods': {
    ...base,
    paymentMethods: [],
    changed: false,
    items: [
      item(0, 'split', 'Hotpot at Haidilao', 'SGD', 38.5, 38.5, '2026-11-20'),
    ],
    totals: [{ currency: 'SGD', amount: 38.5 }],
  },
  expired: {
    ...base,
    status: 'expired',
    changed: false,
    items: [],
    totals: [],
  },
};

export default async function TestSettlePage({
  params,
}: {
  params: Promise<{ scenario: string }>;
}) {
  const { scenario } = await params;
  if (process.env.NODE_ENV !== 'development') notFound();
  const link = SCENARIOS[scenario];
  if (!link) notFound();
  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto w-full max-w-md space-y-4">
        <header className="space-y-1 text-center">
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Combifi · Settle up
          </p>
          <h1 className="text-2xl font-semibold text-gray-900">
            Settle up with {link.sharedBy.name}
          </h1>
          <p className="text-gray-600">
            Everything between the two of you, in one place
          </p>
        </header>
        <SettleUpView initial={link} token={null} />
      </div>
    </main>
  );
}
