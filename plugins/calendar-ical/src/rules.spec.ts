/**
 * Specs for Calendar Enhanced + iCal's Text Rules.
 *
 * A rule matching too much hides a meeting the wearer wanted, or cuts text they needed. One matching too
 * little leaves on show what they asked to lose. What is worth pinning is how each match reads a field,
 * what a remove leaves behind, and how saved settings read, since Hide Events Titled has to keep working
 * for a wearer who updates and never opens the page.
 */

import { describe, test, expect } from 'vitest';
import { MOST_RULES, savedRules, textRules } from './rules';
import type { TextRule } from './rules';

/** A rule, filled in with the most common choices. */
function rule(overrides: Partial<TextRule>): TextRule {
  return { field: 'title', match: 'word', text: '', action: 'hide', ...overrides };
}

describe('hiding', () => {
  /** Each match has its own reach, and a wrong one hides the wrong meetings. */
  test.each([
    ['word', 'Kokarn', 'Kokarn at Lunch', true],
    ['word', 'lunch', 'Team Lunch', true],
    ['word', 'Lunch', 'Brunch with Sam', false],
    ['starts', 'Canceled:', 'Canceled: Standup', true],
    ['starts', 'Canceled:', 'Standup Canceled:', false],
    ['exact', 'Busy', ' busy ', true],
    ['exact', 'Busy', 'Busy Season Kickoff', false],
  ] as const)('%s %s on %s hides it: %s', (match, text, title, expected) => {
    const { hides } = textRules([rule({ match, text })]);

    const result = hides({ title, location: '' });

    expect(result).toBe(expected);
  });

  /** A rule on the location hides by the room, so a title rule must not read the location or the other way round. */
  test('reads only the field the rule names', () => {
    const { hides } = textRules([rule({ field: 'location', text: 'Home' })]);

    const result = [hides({ title: 'Lunch', location: 'Home Office' }), hides({ title: 'Home', location: 'Office' })];

    expect(result).toEqual([true, false]);
  });

  /** A remove rule running first would change what a hide rule sees, so an event the wearer hid could come back. */
  test('checks hide rules against the text as sent, whatever the remove rules do', () => {
    const { hides } = textRules([rule({ match: 'starts', text: 'Kokarn', action: 'remove' }), rule({ text: 'Kokarn' })]);

    const result = hides({ title: 'Kokarn at Lunch', location: '' });

    expect(result).toBe(true);
  });
});

describe('removing', () => {
  /** The request this exists for. A room name opening with the office shows only the office on a narrow watchface. */
  test('cuts the office off every room in a location', () => {
    const { strip } = textRules([rule({ field: 'location', text: 'Stockholm HQ -', action: 'remove' })]);

    const result = strip({ title: 'Design Review', location: 'Stockholm HQ - Apollo; Stockholm HQ - Zeus' });

    expect(result).toEqual({ title: 'Design Review', location: 'Apollo; Zeus' });
  });

  /** Starts With only reaches the opening, so a second room keeps its office. */
  test('cuts only the opening for Starts With', () => {
    const { strip } = textRules([rule({ field: 'location', match: 'starts', text: 'Stockholm HQ -', action: 'remove' })]);

    const result = strip({ title: 'Design Review', location: 'Stockholm HQ - Apollo; Stockholm HQ - Zeus' });

    expect(result.location).toBe('Apollo; Stockholm HQ - Zeus');
  });

  /** A title cut to nothing would show a blank event on the watch, which is worse than the long title. */
  test('keeps the title when a rule would empty it', () => {
    const { strip } = textRules([rule({ match: 'exact', text: 'Busy', action: 'remove' })]);

    const result = strip({ title: 'Busy', location: '' });

    expect(result.title).toBe('Busy');
  });

  /** A location like an online meeting's name says nothing, so emptying it is the point. */
  test('lets a location end up empty', () => {
    const { strip } = textRules([rule({ field: 'location', match: 'exact', text: 'Microsoft Teams Meeting', action: 'remove' })]);

    const result = strip({ title: 'Standup', location: 'Microsoft Teams Meeting' });

    expect(result.location).toBe('');
  });

  /** A later rule that would empty the title is skipped on its own, so the cuts before it still show. */
  test('skips only the rule that would empty the title', () => {
    const { strip } = textRules([
      rule({ match: 'starts', text: 'Canceled:', action: 'remove' }),
      rule({ match: 'exact', text: 'Standup', action: 'remove' }),
    ]);

    const result = strip({ title: 'Canceled: Standup', location: '' });

    expect(result.title).toBe('Standup');
  });

  /** Cutting the opening of a longer word would leave half of it, such as "sgatan 5" from "Stockholmsgatan 5". */
  test('leaves a word that only starts with the text for Starts With', () => {
    const { strip } = textRules([rule({ field: 'location', match: 'starts', text: 'Stockholm', action: 'remove' })]);

    const result = [strip({ title: 'Fika', location: 'Stockholmsgatan 5' }).location, strip({ title: 'Fika', location: 'Stockholm Office' }).location];

    expect(result).toEqual(['Stockholmsgatan 5', 'Office']);
  });

  /** Each rule works on what the one before left, so the wearer can trim a field in steps. */
  test('runs remove rules top to bottom', () => {
    const { strip } = textRules([
      rule({ match: 'starts', text: 'Canceled:', action: 'remove' }),
      rule({ match: 'starts', text: 'Standup -', action: 'remove' }),
    ]);

    const result = strip({ title: 'Canceled: Standup - Team A', location: '' });

    expect(result.title).toBe('Team A');
  });

  /** Cutting the start of a longer word would leave half of it on the watch. */
  test('leaves a word that only starts with the text', () => {
    const { strip } = textRules([rule({ text: 'Lunch', action: 'remove' })]);

    const result = strip({ title: 'Lunchtime walk', location: '' });

    expect(result.title).toBe('Lunchtime walk');
  });
});

describe('savedRules', () => {
  /** A rule with no text would match every event, so Add a Rule then Save would hide the whole agenda. */
  test('drops a rule with no text', () => {
    const result = savedRules({ TEXT_RULES: JSON.stringify([rule({ match: 'starts', text: '   ' }), rule({ text: 'Lunch' })]) });

    expect(result).toEqual([rule({ text: 'Lunch' })]);
  });

  /** A rule whose choices the plugin does not know could match in a way the page never showed. */
  test('drops a rule that is not whole', () => {
    const result = savedRules({ TEXT_RULES: JSON.stringify([{ field: 'notes', match: 'word', text: 'x', action: 'hide' }, { text: 'Lunch' }, 'Lunch', null]) });

    expect(result).toEqual([]);
  });

  /** A wearer who updates and never opens the page has to keep hiding what Hide Events Titled hid. */
  test('reads Hide Events Titled as a hide rule for each word while no list is saved', () => {
    const result = savedRules({ TEXT_RULES: '', HIDE_TITLED: 'Lunch, , Focus Time' });

    expect(result).toEqual([rule({ text: 'Lunch' }), rule({ text: 'Focus Time' })]);
  });

  /** Once the page saves a list, an emptied one included, the old words must not come back. */
  test('takes a saved list over Hide Events Titled, an empty one too', () => {
    const result = savedRules({ TEXT_RULES: '[]', HIDE_TITLED: 'Lunch' });

    expect(result).toEqual([]);
  });

  /** The page writes the carried over list on the next save, so a word left behind here would stop hiding its events for good. */
  test('carries over every word of Hide Events Titled, however many and however long', () => {
    const long = 'Quarterly Planning Offsite for the Northern Region Leadership Team 2027';
    const words = [...Array(MOST_RULES + 5).keys()].map((index) => `Word${index}`);

    const result = savedRules({ HIDE_TITLED: [...words, long].join(', ') });

    expect([result.length, result[result.length - 1].text]).toEqual([MOST_RULES + 6, long]);
  });
});
