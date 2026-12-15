'use client';

import { useState, useTransition } from 'react';
import { Check, Receipt } from 'lucide-react';

import { formatCurrencyAmount } from '@/lib/currencyUtils';
import { customAssetUrl } from '@/lib/customAssets';
import { markSettleUpPaid } from './actions';
import type { SettleItem, SettleLink } from './data';
import PaymentMethodList from './PaymentMethodList';

const card = 'rounded-2xl border border-gray-200 bg-white dark:bg-gray-100';
const primaryButton =
  'rounded-xl bg-brand border border-brand-border px-4 py-3 font-semibold text-ink transition hover:bg-brand-hover disabled:opacity-50';
const secondaryButton =
  'rounded-xl border border-gray-300 px-4 py-3 font-medium text-gray-700 disabled:opacity-50';

type Amount = { currency: string; amount: number };

/** Positive when the friend owes the sharer, negative the other way. */
const signedAmount = (item: SettleItem) =>
  item.direction === 'owe' ? -item.remaining : item.remaining;

/**
 * The main currency first, then the largest first, as the app lists amounts.
 * Without a main currency (older Worker), largest first.
 */
export function mainCurrencyFirst(
  amounts: Amount[],
  mainCurrency: string | null | undefined
): Amount[] {
  return [...amounts].sort(
    (a, b) =>
      Number(b.currency === mainCurrency) -
        Number(a.currency === mainCurrency) || b.amount - a.amount
  );
}

/** Net per currency, split by who owes whom. Currencies never mix. */
function netByDirection(items: SettleItem[], mainCurrency?: string | null) {
  const net = new Map<string, number>();
  for (const item of items) {
    const sum = (net.get(item.currency) ?? 0) + signedAmount(item);
    // Drop float noise, so a currency that evens out is exactly 0.
    net.set(item.currency, Math.round(sum * 1000) / 1000);
  }
  const youOwe: Amount[] = [];
  const owesYou: Amount[] = [];
  for (const [currency, amount] of net) {
    if (amount > 0) youOwe.push({ currency, amount });
    if (amount < 0) owesYou.push({ currency, amount: -amount });
  }
  return {
    youOwe: mainCurrencyFirst(youOwe, mainCurrency),
    owesYou: mainCurrencyFirst(owesYou, mainCurrency),
  };
}

/**
 * Everything between one friend and the sharer, live, settled the way the
 * app's Person page does it: both directions in the headline, then "Settle
 * up" turns the rows into checkboxes (all ticked), the headline follows the
 * ticks, and the ticked items are recorded together.
 */
export default function SettleUpView({
  initial,
  token,
  children,
}: {
  initial: SettleLink;
  /** null on the dev-only mock pages: payments are simulated. */
  token: string | null;
  children?: React.ReactNode;
}) {
  const [link, setLink] = useState(initial);
  // Settling: the ids of the ticked rows.
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const sharer = link.sharedBy.name;
  const isSettling = selected !== null;

  const items = link.items.filter((item) => !item.settled);
  const chosen = items.filter((item) => selected?.has(item.id));
  const { youOwe, owesYou } = netByDirection(
    isSettling ? chosen : items,
    link.mainCurrency
  );
  const sections = [
    { title: 'Groups', items: items.filter((item) => item.kind === 'group') },
    { title: 'Splits', items: items.filter((item) => item.kind === 'split') },
  ].filter((section) => section.items.length > 0);

  const startSettling = () => {
    setError(null);
    setSelected(new Set(items.map((item) => item.id)));
  };

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const record = () => {
    setError(null);
    startTransition(async () => {
      const result = token
        ? await markSettleUpPaid(
            token,
            chosen.map((item) => ({
              id: item.id,
              expected: signedAmount(item),
            }))
          ).catch(() => null)
        : {
            status: 'paid' as const,
            link: {
              ...link,
              items: items.filter((item) => !selected?.has(item.id)),
            },
          };
      setConfirming(false);
      if (!result) {
        setError('That didn’t go through. Please try again.');
        return;
      }
      setLink(result.link);
      if (result.status === 'paid') setSelected(null);
      else
        setError(
          'The amounts changed since you opened this page, so nothing was recorded. Check them and try again.'
        );
    });
  };

  if (link.status === 'expired') {
    return (
      <>
        <Notice
          title="This link has expired"
          body={`Ask ${sharer} to send it again.`}
        />
        {children}
      </>
    );
  }

  if (items.length === 0) {
    return (
      <>
        <section className={`${card} p-5`} aria-live="polite">
          <div className="flex flex-col items-center gap-2 py-2 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Check size={24} />
            </span>
            <p className="text-lg font-semibold text-gray-900">
              All settled up
            </p>
            <p className="text-sm text-gray-500">
              Nothing is left to pay between you and {sharer}.
            </p>
          </div>
        </section>
        {children}
      </>
    );
  }

  return (
    <>
      <section
        className={`${card} space-y-3 p-5 text-center`}
        aria-live="polite"
      >
        <p className="text-sm text-gray-600">Hi {link.friendName}</p>
        {youOwe.length > 0 ? (
          <Headline
            label={`You owe ${sharer}`}
            amounts={youOwe}
            color="text-owe"
          />
        ) : null}
        {owesYou.length > 0 ? (
          <Headline
            label={`${sharer} owes you`}
            amounts={owesYou}
            color="text-get-back"
          />
        ) : null}
        {youOwe.length === 0 && owesYou.length === 0 ? (
          <p className="text-3xl font-semibold text-gray-400">—</p>
        ) : null}
      </section>

      {isSettling ? (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setSelected(null);
              setError(null);
            }}
            className={`${secondaryButton} flex-1`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending || chosen.length === 0}
            onClick={() => setConfirming(true)}
            className={`${primaryButton} flex-[2]`}
          >
            {chosen.length > 0
              ? `Record ${chosen.length} as settled`
              : 'Choose what to settle'}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={startSettling}
          className={`${primaryButton} w-full`}
        >
          Settle up
        </button>
      )}

      {error ? (
        <p role="alert" className="px-1 text-sm text-red-600">
          {error}
        </p>
      ) : null}

      {sections.map((section) => (
        <section key={section.title} className="space-y-2">
          <h2 className="px-1 text-sm font-semibold text-gray-700">
            {section.title}
          </h2>
          <ul className={`${card} divide-y divide-gray-100`}>
            {section.items.map((item) => (
              <li key={item.id}>
                {isSettling ? (
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center">
                      <input
                        type="checkbox"
                        checked={selected.has(item.id)}
                        disabled={pending}
                        onChange={() => toggle(item.id)}
                        className="h-5 w-5 accent-primary-600"
                      />
                    </span>
                    <ItemText item={item} />
                  </label>
                ) : (
                  <div className="flex items-center gap-3 px-4 py-3">
                    <ItemIcon item={item} />
                    <ItemText item={item} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {youOwe.length > 0 ? (
        <section className="space-y-3">
          <h2 className="px-1 text-sm font-semibold text-gray-700">
            How to pay {sharer}
          </h2>
          {link.paymentMethods.length > 0 ? (
            <PaymentMethodList methods={link.paymentMethods} />
          ) : (
            <p className={`${card} p-4 text-sm text-gray-500`}>
              {sharer} hasn&apos;t added payment details yet. Ask them how
              they&apos;d like to be paid.
            </p>
          )}
        </section>
      ) : null}

      {children}

      {confirming ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          onClick={() => (pending ? null : setConfirming(false))}
        >
          <div
            className={`${card} w-full max-w-md space-y-4 p-5`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="space-y-1">
              <p
                id="confirm-title"
                className="text-lg font-semibold text-gray-900"
              >
                Record as settled?
              </p>
              <p className="text-sm text-gray-500">
                {chosen.length} {chosen.length === 1 ? 'item' : 'items'} with{' '}
                {sharer} will be marked as paid. Group payments are added to
                each group&apos;s history.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => setConfirming(false)}
                className={`${secondaryButton} flex-1`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={record}
                className={`${primaryButton} flex-1`}
              >
                {pending ? 'Saving…' : 'Record'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function Headline({
  label,
  amounts,
  color,
}: {
  label: string;
  amounts: Amount[];
  color: string;
}) {
  return (
    <div>
      <p className="text-sm text-gray-500">{label}</p>
      {amounts.map(({ currency, amount }) => (
        <p
          key={currency}
          className={`text-3xl font-semibold tabular-nums ${color}`}
        >
          {formatCurrencyAmount(amount, currency)}
        </p>
      ))}
    </div>
  );
}

function ItemIcon({ item }: { item: SettleItem }) {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center text-gray-400">
      {item.kind === 'group' ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={customAssetUrl(item.avatarKey)}
          alt=""
          width={32}
          height={32}
          className="h-8 w-8 object-contain"
        />
      ) : (
        <Receipt size={18} />
      )}
    </span>
  );
}

function ItemText({ item }: { item: SettleItem }) {
  const direction = item.direction === 'owe' ? 'You get back' : 'You owe';
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-gray-900">
          {item.label}
        </span>
        <span className="block text-xs text-gray-500">
          {item.date
            ? `${formatDate(item.date)} · ${direction.toLowerCase()}`
            : direction}
        </span>
      </span>
      {/* Colour backs up the words beside it; it never stands alone. */}
      <span
        className={`text-base font-semibold tabular-nums ${
          item.direction === 'owe' ? 'text-get-back' : 'text-owe'
        }`}
      >
        {formatCurrencyAmount(item.remaining, item.currency)}
      </span>
    </>
  );
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <div className={`${card} space-y-2 p-4 text-center`}>
      <p className="font-medium text-gray-900">{title}</p>
      <p className="text-sm text-gray-500">{body}</p>
    </div>
  );
}
