import CurrencyList from 'currency-list';
import * as dineroCurrencies from 'dinero.js/currencies';

const exponents = new Map<string, number>(
  Object.values(dineroCurrencies).map(({ code, exponent }) => [code, exponent])
);

/**
 * The same sources as the app's money/currencyCatalog.ts: decimal places from
 * dinero.js, symbols from currency-list. A currency without a symbol shows
 * its code, never another currency's symbol.
 */
const currencyInfo = (currency: string) => {
  const code = currency.trim().toUpperCase();
  return {
    symbol: CurrencyList.get(code, 'en_US')?.symbol ?? code,
    decimal_digits: exponents.get(code) ?? 2,
  };
};

export const formatCurrencyAmount = (
  amount: number | string,
  currency: string
) => {
  if (typeof amount === 'string') {
    amount = parseFloat(amount);
  }
  const selectedCurrency = currencyInfo(currency);
  const formattedCurrencyAmount = `${selectedCurrency.symbol} ${amount.toFixed(selectedCurrency.decimal_digits)}`;
  return formattedCurrencyAmount;
};

export const formatCurrency = (currencyCode: string) => {
  const selectedCurrency = currencyInfo(currencyCode);
  return selectedCurrency.symbol;
};

export const formatAmountOnly = (amount: number | string, currency: string) => {
  if (typeof amount === 'string') {
    amount = parseFloat(amount);
  }
  const selectedCurrency = currencyInfo(currency);
  return amount.toFixed(selectedCurrency.decimal_digits);
};
