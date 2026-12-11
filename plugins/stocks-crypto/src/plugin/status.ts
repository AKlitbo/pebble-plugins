/**
 * What the settings page shows about the last prices: a line under each ticker, and one above the list.
 *
 * The line under a ticker is its last price and when that price is from, or the word the provider gave
 * in its place and what to do about it. The line above the list says when the prices were last fetched
 * and, for a free key the plugin counts, how much of the provider's day is used. Both read the copy of
 * the last prices, so the page shows what watchfaces are being served.
 */

import { clockLabel, stockInstance } from '../../paf/ts/plugin-app/stocks';
import type { PhoneOffset } from '../../paf/ts/pkjs/phone-clock';
import { phoneOffsetMinutes } from '../../paf/ts/pkjs/phone-clock';
import type { DayUse } from '../../paf/ts/stock/ledger';
import type { Copy, Entry } from './copies';

const DAY_MS = 24 * 60 * 60 * 1000;

/** What each status word means for the wearer, and what to do about it where there is something to do. */
const MEANINGS: Record<string, string> = {
  'NO API KEY': 'Add your API key above.',
  'INVALID KEY': 'The provider turned your key away. Check it, then save.',
  'NO ACCESS': "Your plan can't price this ticker.",
  'NO SYMBOL': "The provider doesn't know this ticker. Check how it spells it.",
  'RATE LIMIT': 'The provider asked for a wait. The plugin tries again on its own.',
  TIMEOUT: 'The provider took too long to answer.',
  'NET ERROR': "The provider couldn't be reached.",
  'NO PERMISSION': "Allow the provider's site for Stocks + Crypto in the Pebble app.",
  'NO DATA': 'No price yet.',
  ERR: "The provider's answer couldn't be read.",
};

/**
 * The line under one ticker: its price and change with the time the price is from, or its status word
 * and what it means.
 *
 * @param entry The ticker's entry in the copy.
 * @param offsetAt Reads the phone's offset, for the time. A spec stands the phone in another zone with it.
 * @return The line.
 */
export function tickerLine(entry: Entry, offsetAt: PhoneOffset = phoneOffsetMinutes): string {
  const quote = entry.quote;

  if (!quote.ok) {
    const word = quote.status || 'ERR';

    return MEANINGS[word] ? `${word} · ${MEANINGS[word]}` : word;
  }

  // the price and its time as watchfaces get them, so the page and the watch never disagree
  const properties = stockInstance(quote, quote.symbol, {}, offsetAt).properties || {};
  const price = properties.price?.longText?.text || '';
  const at = properties.updated?.shortText?.text;

  return at ? `${price} · ${at}` : price;
}

/**
 * The line under each ticker in the copy.
 *
 * @param copy The copy of the last prices, or null for none.
 * @param offsetAt Reads the phone's offset, for the times.
 * @return Each ticker's line.
 */
export function tickerLines(copy: Copy | null, offsetAt: PhoneOffset = phoneOffsetMinutes): Record<string, string> {
  const lines: Record<string, string> = {};

  Object.keys(copy ? copy.entries : {}).forEach((ticker) => {
    lines[ticker] = tickerLine((copy as Copy).entries[ticker], offsetAt);
  });

  return lines;
}

/**
 * The line above the list: when the prices were last fetched, and how much of a counted free key's day
 * is used.
 *
 * @param copy The copy of the last prices, or null for none.
 * @param use The provider's day, or null for a provider the plugin does not count.
 * @param providerLabel The provider's name, such as Alpha Vantage.
 * @param nowMs The time now.
 * @param offsetAt Reads the phone's offset, for the time.
 * @return The line.
 */
export function summaryLine(copy: Copy | null, use: DayUse | null, providerLabel: string, nowMs: number, offsetAt: PhoneOffset = phoneOffsetMinutes): string {
  const lines: string[] = [];

  if (!copy) {
    lines.push('No prices yet. They are fetched the next time a watchface shows them.');
  } else if (nowMs - copy.roundMs >= DAY_MS || copy.roundMs > nowMs) {
    lines.push('Last fetched more than a day ago, since no watchface has shown them since.');
  } else {
    lines.push(`Last fetched at ${clockLabel(Math.floor(copy.roundMs / 1000), offsetAt)}.`);
  }

  if (use) {
    const day = use.follows === 'clock' ? 'today, a day that starts at midnight UTC' : 'in the last 24 hours';

    lines.push(`${providerLabel} has had ${use.used} of the ${use.allowed} calls its free plan allows ${day}.`);
  }

  return lines.join(' ');
}
