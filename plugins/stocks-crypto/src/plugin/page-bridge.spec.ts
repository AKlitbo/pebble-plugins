/**
 * Specs for the plugin's answers to its settings page, in front of the framework's settings handler.
 *
 * The page opens on whatever the load hands it and saves whatever it shows, so a load that handed it
 * the default over a list saved as the two comma lists would lose that list on the first Save. Adding
 * is checked here, so the page shows the plugin's own reason when a ticker is turned away, and a good
 * add comes back as the ticker alone for the page to put on the list as it stands. Every other
 * message has to reach the framework's handler as it would without this in front.
 */

import { describe, test, expect } from 'vitest';
import { LOAD_MESSAGE, SETTINGS_KEY } from '../../paf/ts/plugin-app/settings';
import type { PluginPebble } from '../../paf/ts/plugin-app/runtime';
import { saveLedger, keyPrint } from '../../paf/ts/stock/ledger';
import { SETTINGS_OPTIONS } from '../settings';
import { ADD_MESSAGE, STATUS_MESSAGE, serializeWatchlist } from '../watchlist';
import { COPY_KEY } from './copies';
import { handlePage } from './page-bridge';

// Wednesday 2 December 2026, 14:35 UTC
const NOW = Date.UTC(2026, 11, 2, 14, 35);

/** A plugin runtime holding these saved settings and secrets, and the handler the page talks to. */
function pageWith(saved: Record<string, unknown>, secrets: Record<string, string> = {}, prepare: (storage: { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void }) => void = () => undefined) {
  const items = new Map<string, string>([[SETTINGS_KEY, JSON.stringify(saved)]]);
  const storage = { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) };
  let handler: ((message: unknown, respond: (reply: unknown) => void) => void | Promise<void>) | null = null;
  const pebble = {
    registerConfigHandler: (registered: typeof handler) => void (handler = registered),
    refreshSources: () => undefined,
    secureStorage: { getItem: async (key: string) => secrets[key] ?? null, setItem: async () => undefined, removeItem: async () => undefined },
  } as unknown as PluginPebble;

  prepare(storage);
  handlePage(SETTINGS_OPTIONS, pebble, storage, () => NOW);

  return async (message: unknown): Promise<Record<string, unknown>> => {
    let reply: unknown = null;

    await handler!(message, (answer) => void (reply = answer));

    return reply as Record<string, unknown>;
  };
}

describe('handlePage', () => {
  /** The page saves what it opens on, so it has to open on the list the old comma lists hold. */
  test('opens the page on a list saved as the two comma lists, stocks first', async () => {
    const ask = pageWith({ TICKERS: 'AAPL', CRYPTO_TICKERS: 'BTC-USD' });

    const reply = await ask({ type: LOAD_MESSAGE });
    const result = (reply.settings as Record<string, unknown>).WATCHLIST;

    expect(result).toBe(serializeWatchlist([{ ticker: 'AAPL', kind: 'stock' }, { ticker: 'BTC-USD', kind: 'crypto' }]));
  });

  /** The wearer has to see why a ticker did not go on, in the plugin's words. */
  test('answers an add of a ticker already on the list with the reason', async () => {
    const ask = pageWith({});

    const result = await ask({ type: ADD_MESSAGE, watchlist: serializeWatchlist([{ ticker: 'AAPL', kind: 'stock' }]), ticker: 'aapl', kind: 'stock' });

    expect(result).toEqual({ error: 'AAPL is already on the list.' });
  });

  /** The page adds the ticker to the list as it stands when the answer lands, so the answer is the cleaned ticker alone. */
  test('answers a good add with the cleaned ticker and its kind', async () => {
    const ask = pageWith({});

    const reply = await ask({ type: ADD_MESSAGE, watchlist: serializeWatchlist([{ ticker: 'AAPL', kind: 'stock' }]), ticker: ' btc-usd ', kind: 'crypto' });
    const result = [reply.ticker, reply.kind, reply.watchlist];

    expect(result).toEqual(['BTC-USD', 'crypto', undefined]);
  });

  /** The count a free Alpha Vantage key has left is the number the wearer needs before adding a ticker, and it is kept per key. */
  test('answers the status with each ticker\'s line and the day\'s count for the key in use', async () => {
    const copy = { id: 'x', lists: '', roundMs: NOW, retryAtMs: 0, saved: '', order: ['IBM'], entries: { IBM: { quote: { symbol: 'IBM', price: 0, change: 0, changePercent: 0, asOf: '', ok: false, status: 'NO SYMBOL' }, source: 'Alpha Vantage' } } };
    const ask = pageWith({ PROVIDER: 'alphavantage' }, { ALPHAVANTAGE_KEY: 'free-key' }, (storage) => {
      storage.setItem(COPY_KEY, JSON.stringify(copy));
      saveLedger(storage, 'alphavantage', { keyPrint: keyPrint('free-key'), sentMs: [NOW - 60 * 60 * 1000, NOW - 1000] }, NOW);
      saveLedger(storage, 'alphavantage', { keyPrint: keyPrint('other-key'), sentMs: [NOW - 1000] }, NOW);
    });

    const reply = await ask({ type: STATUS_MESSAGE });
    const result = [(reply.lines as Record<string, string>).IBM, String(reply.summary).includes('has had 2 of the 25 calls')];

    expect(result).toEqual(["NO SYMBOL · The provider doesn't know this ticker. Check how it spells it.", true]);
  });
});
