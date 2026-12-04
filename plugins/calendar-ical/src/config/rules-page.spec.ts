/**
 * Specs for the page code that lists the text rules, run against a stand-in for the Clay page, a small
 * stand-in for the page's document, and the plugin's real answer.
 *
 * What is pinned is what a save carries. Hide Events Titled's words have to come over as rules and the
 * old box be emptied with them, or the next save would hide those events twice over or not at all. An
 * ask that fails must leave both stores as they loaded, so a save then keeps the wearer's filter. The
 * framework's late load of the saved settings must not undo the list, and adding stops at the cap.
 */

import { describe, test, expect } from 'vitest';
import type { ClayConfigItem } from '../../paf/ts/clay/types';
import type { ClayPage, ClayPageRow } from '../../paf/ts/plugin-app/page-types';
import type { PluginPebble } from '../../paf/ts/plugin-app/runtime';
import { SETTINGS_KEY } from '../../paf/ts/plugin-app/settings';
import { handlePage } from '../plugin/page-bridge';
import { MOST_RULES } from '../rules';
import { clayConfig } from './index';
import rulesPage from './rules-page';

/** Just enough of an element for the page code: children, text, a class, a value, and its handlers. */
class FakeElement {
  children: FakeElement[] = [];
  className = '';
  type = '';
  value = '';
  disabled = false;
  onchange: (() => void) | null = null;
  oninput: (() => void) | null = null;
  onclick: (() => void) | null = null;
  attributes: Record<string, string> = {};
  private text = '';

  appendChild(child: FakeElement): FakeElement {
    this.children.push(child);

    return child;
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }

  get textContent(): string {
    return this.text + this.children.map((child) => child.textContent).join('');
  }

  set textContent(value: string) {
    this.text = value;
    this.children = [];
  }

  /** Every element under this one, this one first. */
  all(): FakeElement[] {
    return [this, ...this.children.flatMap((child) => child.all())];
  }
}

/** Every row on the page, sections opened up. */
function rows(items: ClayConfigItem[]): ClayConfigItem[] {
  return items.flatMap((item) => (item.items ? rows(item.items) : [item]));
}

/** A hidden store as Clay keeps one, firing change only when its value moves. */
function storeOf(start: string) {
  const changes: Array<() => void> = [];
  let value = start;

  return {
    get: () => value,
    set: (next: string) => {
      if (next !== value) {
        value = next;
        changes.forEach((run) => run());
      }
    },
    on: (name: string, run: () => void) => void (name === 'change' ? changes.push(run) : undefined),
  };
}

/**
 * Opens the page code with these settings saved, and the plugin answering or failing. Gives back the
 * two stores, the rules' text boxes, and the buttons.
 */
async function openPage(saved: Record<string, unknown>, failing = false) {
  const items = new Map<string, string>([[SETTINGS_KEY, JSON.stringify(saved)]]);
  const storage = { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value), removeItem: (key: string) => void items.delete(key) };
  let handler: ((message: unknown, respond: (reply: unknown) => void) => void | Promise<void>) | null = null;
  const pebble = {
    registerConfigHandler: (registered: typeof handler) => void (handler = registered),
    refreshSources: () => undefined,
    secureStorage: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
  } as unknown as PluginPebble;

  handlePage(pebble, storage, () => 0);

  const listRow = rows(clayConfig).find((item) => item.id === 'cei-rules') as ClayConfigItem;
  const holder = new FakeElement();
  const store = storeOf(String(saved.TEXT_RULES ?? ''));
  const oldStore = storeOf(String(saved.HIDE_TITLED ?? ''));
  const addClicks: Array<() => void> = [];
  const addRow = { $element: [{ style: { display: '' } }], on: (name: string, run: () => void) => void (name === 'click' ? addClicks.push(run) : undefined) };
  let built: () => void = () => undefined;
  let ready: (event: { target: string }) => void = () => undefined;
  const page = {
    EVENTS: { AFTER_BUILD: 'after-build' },
    on: (_event: string, run: () => void) => void (built = run),
    getItemById: (id: string) => (({ 'cei-rules': { config: { moduleOptions: listRow.moduleOptions }, $element: [holder] }, 'cei-rules-add': addRow }) as Record<string, unknown>)[id] as ClayPageRow | undefined,
    getItemByMessageKey: (key: string) => ({ TEXT_RULES: store, HIDE_TITLED: oldStore })[key] as unknown as ClayPageRow,
  };
  const ask = async (message: unknown) => {
    let reply: unknown = null;

    if (failing) {
      throw new Error('the plugin went away');
    }

    await handler!(message, (answer) => void (reply = answer));

    return reply;
  };

  (globalThis as unknown as { document: unknown }).document = { createElement: () => new FakeElement(), head: new FakeElement() };
  (globalThis as unknown as { window: unknown }).window = {
    Pebble: {
      addEventListener: (name: string, listener: typeof ready) => void (name === 'ready' ? (ready = listener) : undefined),
      sendMessage: (_target: string, message: unknown) => ask(message),
    },
  };

  // the stand-in has only the parts of the Clay page the page code reaches
  rulesPage.call(page as unknown as ClayPage);
  built();
  ready({ target: 'plugin' });

  for (let turn = 0; turn < 20; turn++) {
    await Promise.resolve();
  }

  return {
    store,
    oldStore,
    texts: () => holder.all().filter((element) => element.className === 'cei-text'),
    // the Add a Rule button row, and whether it shows
    add: () => addClicks.forEach((run) => run()),
    addShown: () => addRow.$element[0].style.display !== 'none',
    removes: () => holder.all().filter((element) => element.className === 'cei-remove'),
    saved: () => JSON.parse(store.get()),
  };
}

describe('the text rules list', () => {
  /** A wearer who saves after updating keeps their filter as rules, and the old words go so they are never read twice. */
  test('carries Hide Events Titled over as rules and empties it', async () => {
    const page = await openPage({ HIDE_TITLED: 'Lunch, Focus Time' });

    const result = [page.saved(), page.oldStore.get(), page.texts().map((input) => input.value)];

    expect(result).toEqual([
      [
        { field: 'title', match: 'word', text: 'Lunch', action: 'hide' },
        { field: 'title', match: 'word', text: 'Focus Time', action: 'hide' },
      ],
      '',
      ['Lunch', 'Focus Time'],
    ]);
  });

  /** A list written while the plugin never answered would save as empty and wipe the wearer's filter. */
  test('leaves both stores as they loaded and offers no list when the ask fails', async () => {
    const page = await openPage({ HIDE_TITLED: 'Lunch' }, true);

    const result = [page.store.get(), page.oldStore.get(), page.addShown()];

    expect(result).toEqual(['', 'Lunch', false]);
  });

  /** The framework's load can land after the answer, and putting the saved values back would undo the carry over. */
  test('puts the list back over the framework late load', async () => {
    const page = await openPage({ HIDE_TITLED: 'Lunch' });
    const written = page.store.get();

    page.store.set('');
    page.oldStore.set('Lunch');

    const result = [page.store.get() === written, page.oldStore.get()];

    expect(result).toEqual([true, '']);
  });

  /** A rule added and typed into has to reach the save, and one removed has to leave it. */
  test('writes an added rule as it is typed and drops a removed one', async () => {
    const page = await openPage({ TEXT_RULES: '[]' });

    page.add();
    const input = page.texts()[0];

    input.value = 'Stockholm HQ -';
    input.oninput!();
    const added = page.saved();

    page.removes()[0].onclick!();

    const result = [added, page.saved()];

    expect(result).toEqual([[{ field: 'title', match: 'word', text: 'Stockholm HQ -', action: 'hide' }], []]);
  });

  /** The plugin reads no more than the cap, so a rule added past it would sit on the page doing nothing. */
  test('stops adding at the cap', async () => {
    const page = await openPage({ TEXT_RULES: '[]' });

    for (let tap = 0; tap < MOST_RULES + 3; tap++) {
      page.add();
    }

    const result = [page.saved().length, page.addShown()];

    expect(result).toEqual([MOST_RULES, false]);
  });
});
