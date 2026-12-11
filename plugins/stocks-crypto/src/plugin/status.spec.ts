/**
 * Specs for the lines the settings page shows about the last prices.
 *
 * The page is the only place a wearer sees why a ticker has no price without looking at their watch,
 * so each status word has to come with what it means, and a price has to read the way the watch shows
 * it. The line above the list has to say when the prices were fetched in the phone's own time, and how
 * much of a counted free key's day is gone, in the window the provider counts.
 */

import { describe, test, expect } from 'vitest';
import type { StockQuote } from '../../paf/ts/stock/util';
import type { Copy } from './copies';
import { summaryLine, tickerLine } from './status';

// Wednesday 2 December 2026, 14:35 UTC
const NOW = Date.UTC(2026, 11, 2, 14, 35);

/** The phone set to UTC, so the times read the same on any machine. */
const utc = (): number => 0;

/** A good quote for AAPL, priced at 14:32 UTC. */
const GOOD: StockQuote = { symbol: 'AAPL', price: 187.42, change: 0.97, changePercent: 0.52, asOf: '2026-12-02', ok: true, currency: 'USD', asOfEpoch: Date.UTC(2026, 11, 2, 14, 32) / 1000 };

/** A copy fetched at a given moment. */
function copyAt(roundMs: number): Copy {
  return { id: 'yahoo-free-', lists: '', roundMs, retryAtMs: 0, saved: '', order: ['AAPL'], entries: { AAPL: { quote: GOOD, source: 'Yahoo' } } };
}

describe('tickerLine', () => {
  /** The page has to show the price as the watch does, with the time it is from on the phone's clock. */
  test('writes a price with its change and its time', () => {
    const result = tickerLine({ quote: GOOD, source: 'Yahoo' }, utc);

    expect(result).toBe('$187.42  +0.52% · 14:32');
  });

  /** NO ACCESS alone does not tell the wearer it is their plan rather than the ticker. */
  test('writes a status word with what it means', () => {
    const result = tickerLine({ quote: { symbol: 'AAPL', price: 0, change: 0, changePercent: 0, asOf: '', ok: false, status: 'NO ACCESS' }, source: 'Finnhub' }, utc);

    expect(result).toBe("NO ACCESS · Your plan can't price this ticker.");
  });
});

describe('summaryLine', () => {
  /** A count in the wrong window would tell an Alpha Vantage wearer they had calls left that they do not. */
  test('says when the prices were fetched and how much of a rolling day is used', () => {
    const result = summaryLine(copyAt(NOW), { used: 12, allowed: 25, follows: 'rolling' }, 'Alpha Vantage', NOW, utc);

    expect(result).toBe('Last fetched at 14:35. Alpha Vantage has had 12 of the 25 calls its free plan allows in the last 24 hours.');
  });

  /** Twelve Data's day starts at midnight UTC, which is not the wearer's midnight, so the line says whose day it is. */
  test('names midnight UTC for a day on the clock', () => {
    const result = summaryLine(copyAt(NOW), { used: 120, allowed: 800, follows: 'clock' }, 'Twelve Data', NOW, utc);

    expect(result).toBe('Last fetched at 14:35. Twelve Data has had 120 of the 800 calls its free plan allows today, a day that starts at midnight UTC.');
  });

  /** A bare time from two days ago reads as this afternoon, so an old copy has to say it is old. */
  test('says the prices are more than a day old rather than giving a time', () => {
    const result = summaryLine(copyAt(NOW - 2 * 24 * 60 * 60 * 1000), null, 'Yahoo', NOW, utc);

    expect(result).toBe('Last fetched more than a day ago, since no watchface has shown them since.');
  });

  /** The plugin only fetches for a face, so a new install has to say when its first prices come. */
  test('says when the first prices come before there are any', () => {
    const result = summaryLine(null, null, 'Yahoo', NOW, utc);

    expect(result).toBe('No prices yet. They are fetched the next time a watchface shows them.');
  });
});
