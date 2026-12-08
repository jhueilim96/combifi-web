'use client';

import { useState, useTransition } from 'react';
import { Check, Receipt } from 'lucide-react';

import { formatCurrencyAmount } from '@/lib/currencyUtils';
import { customAssetUrl } from '@/lib/customAssets';
import { markSettleUpPaid } from './actions';
import type { SettleItem, SettleLink } from './data';
import PaymentMethodList from './PaymentMethodList';

const card = 'rounded-2xl border border-gray-200 bg-white dark:bg-gray-100';

type PayRequest = { itemIndex: number } | { currency: string };

/** Marks paid locally, for the dev-only mock pages. */
function simulatePaid(link: SettleLink, request: PayRequest): SettleLink {
  const items = link.items.map((item) =>
    !item.settled &&
    ('itemIndex' in request
      ? item.index === request.itemIndex
      : item.currency === request.currency)
      ? { ...item, remaining: 0, settled: true }
      : item
  );
  const totals = link.totals
    .map((total) => ({
      ...total,
      amount: items
        .filter((item) => item.currency === total.currency)
        .reduce((sum, item) => sum + item.remaining, 0),
    }))
    .filter((total) => total.amount > 0.0001);
  return { ...link, items, totals, changed: true };
}

/**
 * Everything one friend owes the sharer, live: the total per currency first,
 * how to pay, one "I've paid" per currency, then the groups and splits behind
 * it, each payable on its own.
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
  const [confirming, setConfirming] = useState<PayRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const sharer = link.sharedBy.name;
  const credits = link.credits ?? [];
  const owesYou = (item: SettleItem) => item.direction === 'owe';
  const open = link.items.filter((item) => !item.settled);
  const settled = link.items.filter((item) => item.settled);

  const pay = (request: PayRequest) => {
    setError(null);
    // What the confirm sheet showed: the Worker refuses if it has changed.
    const expected = shownAmount(request);
    startTransition(async () => {
      // Pay by the item's stable id: on a link to a person the list is live,
      // so a position could point at another item by the time it's tapped.
      const itemId =
        'itemIndex' in request ? link.items[request.itemIndex]?.id : undefined;
      const result = token
        ? await markSettleUpPaid(
            token,
            itemId ? { itemId, expected } : { ...request, expected }
          )
        : { status: 'paid' as const, link: simulatePaid(link, request) };
      if (!result) setError('That didn’t go through. Please try again.');
      else {
        setLink(result.link);
        if (result.status === 'changed')
          setError(
            `${sharer} updated what you owe, so nothing was marked paid. Check the new amount and try again.`
          );
      }
      setConfirming(null);
    });
  };

  // Paying a currency settles both ways: say what it covers.
  const nettedWith =
    confirming && 'currency' in confirming
      ? open.filter(
          (item) => item.currency === confirming.currency && owesYou(item)
        )
      : [];
  const shownAmount = (request: PayRequest) =>
    'itemIndex' in request
      ? (link.items[request.itemIndex]?.remaining ?? 0)
      : (link.totals.find((total) => total.currency === request.currency)
          ?.amount ?? 0);
  const confirmLabel = confirming
    ? 'itemIndex' in confirming
      ? `${formatCurrencyAmount(shownAmount(confirming), link.items[confirming.itemIndex].currency)} for ${link.items[confirming.itemIndex].label}`
      : formatCurrencyAmount(shownAmount(confirming), confirming.currency)
    : '';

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

  return (
    <>
      {/* Total first: what is still owed, per currency. */}
      <section className={`${card} p-5`} aria-live="polite">
        {link.totals.length === 0 && credits.length > 0 ? (
          <div className="flex flex-col items-center gap-1 py-2 text-center">
            <p className="text-sm text-gray-600">
              Hi {link.friendName}, {sharer} owes you
            </p>
            {credits.map((credit) => (
              <p
                key={credit.currency}
                className="text-3xl font-semibold tabular-nums text-gray-900"
              >
                {formatCurrencyAmount(credit.amount, credit.currency)}
              </p>
            ))}
            <p className="text-sm text-gray-500">Nothing for you to pay.</p>
          </div>
        ) : link.totals.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-2 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Check size={24} />
            </span>
            <p className="text-lg font-semibold text-gray-900">
              All settled with {sharer}
            </p>
            <p className="text-sm text-gray-500">Nothing left to pay.</p>
          </div>
        ) : (
          <>
            <p className="text-sm text-gray-600">
              Hi {link.friendName}, you owe {sharer}
            </p>
            <div className="mt-1 space-y-0.5">
              {link.totals.map((total) => (
                <p
                  key={total.currency}
                  className="text-4xl font-semibold tabular-nums text-gray-900"
                >
                  {formatCurrencyAmount(total.amount, total.currency)}
                </p>
              ))}
            </div>
            {open.some(owesYou) ? (
              <p className="mt-1 text-xs text-gray-500">
                After what {sharer} owes you
                {credits.length > 0
                  ? ` (and ${sharer} owes you ${credits.map((c) => formatCurrencyAmount(c.amount, c.currency)).join(' + ')})`
                  : ''}
              </p>
            ) : null}
            <p className="mt-2 text-xs text-gray-500">
              {link.changed
                ? `Updated since ${sharer} sent this on ${formatDate(link.sharedAt)}`
                : `Sent ${formatDate(link.sharedAt)}`}
            </p>
          </>
        )}
      </section>

      {link.totals.length > 0 ? (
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
          <div className="space-y-2">
            {link.totals.map((total) => (
              <button
                key={total.currency}
                type="button"
                disabled={pending}
                onClick={() => setConfirming({ currency: total.currency })}
                className="w-full rounded-xl bg-brand border border-brand-border px-4 py-3 text-base font-semibold text-ink shadow-sm transition hover:bg-brand-hover disabled:opacity-50"
              >
                I&apos;ve paid{' '}
                {formatCurrencyAmount(total.amount, total.currency)}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {error ? (
        <p role="alert" className="px-1 text-sm text-red-600">
          {error}
        </p>
      ) : null}

      {/* What it is made of. */}
      {link.items.length > 0 ? (
        <section className="space-y-2">
          <h2 className="px-1 text-sm font-semibold text-gray-700">
            What it&apos;s for
          </h2>
          <ul className={`${card} divide-y divide-gray-100`}>
            {[...open, ...settled].map((item) => (
              <ItemRow
                key={item.index}
                item={item}
                sharer={sharer}
                disabled={pending}
                onPay={() => setConfirming({ itemIndex: item.index })}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {children}

      {confirming ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          onClick={() => (pending ? null : setConfirming(null))}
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
                Mark {confirmLabel} as paid?
              </p>
              <p className="text-sm text-gray-500">
                {nettedWith.length > 0
                  ? `This settles everything in ${confirming && 'currency' in confirming ? confirming.currency : ''}: what you owe ${sharer}, less what ${sharer} owes you (${nettedWith.map((item) => item.label).join(', ')}). `
                  : ''}
                {sharer} will see it as settled. Only do this once the money has
                been sent.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => setConfirming(null)}
                className="flex-1 rounded-xl border border-gray-300 px-4 py-3 font-medium text-gray-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => pay(confirming)}
                className="flex-1 rounded-xl bg-brand border border-brand-border px-4 py-3 font-semibold text-ink disabled:opacity-50"
              >
                {pending ? 'Saving…' : 'Yes, I paid'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function ItemRow({
  item,
  sharer,
  disabled,
  onPay,
}: {
  item: SettleItem;
  sharer: string;
  disabled: boolean;
  onPay: () => void;
}) {
  const owesYou = item.direction === 'owe';
  const changed = !item.settled && item.remaining !== item.sharedAmount;
  return (
    <li
      className={`flex items-start gap-3 px-4 py-3 ${item.settled ? 'opacity-50' : ''}`}
    >
      <span className="relative mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center text-gray-400">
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
        {item.settled ? (
          <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white">
            <Check size={11} strokeWidth={3} />
          </span>
        ) : null}
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={`truncate text-sm text-gray-900 ${item.settled ? 'line-through' : ''}`}
        >
          {item.label}
        </p>
        <p className="text-xs text-gray-500">
          {[
            item.kind === 'group' ? 'Group' : 'Split',
            item.date ? formatDate(item.date) : null,
            owesYou ? `${sharer} owes you` : null,
            item.settled ? 'Settled' : null,
            changed
              ? `was ${formatCurrencyAmount(item.sharedAmount, item.currency)}`
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <span
          className={`text-sm font-semibold tabular-nums ${owesYou ? 'text-emerald-700' : 'text-gray-900'}`}
        >
          {owesYou ? '−' : ''}
          {formatCurrencyAmount(
            item.settled ? item.sharedAmount : item.remaining,
            item.currency
          )}
        </span>
        {item.settled || owesYou ? null : (
          <button
            type="button"
            disabled={disabled}
            onClick={onPay}
            className="text-xs font-medium text-primary-600 underline-offset-2 hover:underline disabled:opacity-50"
          >
            Paid this
          </button>
        )}
      </div>
    </li>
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
