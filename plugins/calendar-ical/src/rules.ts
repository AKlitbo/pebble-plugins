/**
 * Calendar Enhanced + iCal's Text Rules: each one hides an event, or removes text from its title or its
 * location, by what that text holds.
 *
 * A rule names the field it reads, how it matches, the text, and what it does. Has the Word matches
 * from the start of a word, so `Lunch` finds "Team Lunch" but not "Brunch". Starts With matches the
 * field's opening, and Is Exactly the whole field, spaces at the ends aside. Case is ignored by all three.
 *
 * Hide rules read the text as the calendar sent it. Remove rules run after, top to bottom, each on what
 * the one above left. A title a remove rule empties keeps its own text, since an event with no title on
 * the watch is worse than a long one, and a location can end up empty.
 *
 * The page saves the rules as a JSON list in Text Rules. Settings saved before the list existed carry
 * Hide Events Titled instead, a comma list of words, and each word reads as a Title Has the Word, Hide
 * the Event rule until the page saves a list.
 */

import { keywordMatcher, removeKeywords } from '../paf/ts/calendar/keywords';

/** The fields a rule reads, as the page saves them. */
export const RULE_FIELDS = ['title', 'location'] as const;

/** How a rule matches, as the page saves it: Has the Word, Starts With, and Is Exactly. */
export const RULE_MATCHES = ['word', 'starts', 'exact'] as const;

/** What a rule does, as the page saves it: Hide the Event and Remove the Text. */
export const RULE_ACTIONS = ['hide', 'remove'] as const;

/** The most rules the page keeps. */
export const MOST_RULES = 20;

/** The most characters a rule's text holds. */
export const RULE_TEXT_MAX = 64;

/** One rule, as the page saves it. */
export interface TextRule {
  field: (typeof RULE_FIELDS)[number];
  match: (typeof RULE_MATCHES)[number];
  text: string;
  action: (typeof RULE_ACTIONS)[number];
}

/** The two texts a rule can change, as an event carries them. */
export interface EventText {
  title: string;
  location: string;
}

/**
 * A saved rule that is whole, or null. Text with nothing but spaces in it would match every event. The
 * caps are left to the page, so words carried over from Hide Events Titled come through whole however
 * many there were.
 */
function readRule(value: unknown): TextRule | null {
  const rule = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const text = typeof rule.text === 'string' ? rule.text.trim() : '';
  const known = <T extends string>(choices: readonly T[], choice: unknown): choice is T => choices.includes(choice as T);

  if (!text || !known(RULE_FIELDS, rule.field) || !known(RULE_MATCHES, rule.match) || !known(RULE_ACTIONS, rule.action)) {
    return null;
  }

  return { field: rule.field, match: rule.match, text, action: rule.action };
}

/** The saved Text Rules list, or null when none is saved or it does not read as a list. */
function savedList(value: unknown): unknown[] | null {
  try {
    const list: unknown = typeof value === 'string' && value ? JSON.parse(value) : null;

    return Array.isArray(list) ? list : null;
  } catch {
    // a list that does not read leaves Hide Events Titled standing
    return null;
  }
}

/**
 * The rules from saved settings.
 *
 * A saved Text Rules list is read rule by rule, and one that is not whole, empty text included, is left
 * out. Settings with no list read Hide Events Titled as one Title Has the Word, Hide the Event rule for
 * each word, every word kept.
 *
 * @param settings The saved settings, over the defaults.
 * @return The rules, in the order saved.
 */
export function savedRules(settings: Record<string, unknown>): TextRule[] {
  const saved = savedList(settings.TEXT_RULES);
  const words = typeof settings.HIDE_TITLED === 'string' ? settings.HIDE_TITLED.split(',') : [];
  const list = saved || words.map((word) => ({ field: 'title', match: 'word', text: word, action: 'hide' }));

  return list.map(readRule).filter((rule): rule is TextRule => rule !== null);
}

/** One rule made ready to run: whether it matches a field's text, and that text with its match taken out. */
interface PreparedRule {
  rule: TextRule;
  matches: (value: string) => boolean;
  remove: (value: string) => string;
}

/** Makes a rule ready to run, so a Has the Word rule builds its matcher once a run rather than once an event. */
function prepare(rule: TextRule): PreparedRule {
  const key = rule.text.toLowerCase();

  if (rule.match === 'word') {
    return { rule, matches: keywordMatcher([rule.text]), remove: (value) => removeKeywords(value, [rule.text]) };
  }

  if (rule.match === 'exact') {
    const matches = (value: string): boolean => value.trim().toLowerCase() === key;

    return { rule, matches, remove: (value) => (matches(value) ? '' : value) };
  }

  // both sides are lowered at the rule's own length, so a letter whose lower case is longer still matches
  const matches = (value: string): boolean => value.trim().slice(0, rule.text.length).toLowerCase() === key;

  return {
    rule,
    matches,
    remove: (value) => {
      if (!matches(value)) {
        return value;
      }

      // the opening and the character after it go through removeKeywords, which cuts only where a word
      // ends, so Stockholm leaves "Stockholmsgatan 5" whole rather than "sgatan 5"
      const text = value.trim();
      const opening = text.slice(0, rule.text.length + 1);
      const cut = removeKeywords(opening, [rule.text]);

      return cut === opening ? value : `${cut}${text.slice(opening.length)}`.replace(/\s+/g, ' ').trim();
    },
  };
}

/**
 * Prepares the rules once a run, for a caller that checks every event against them.
 *
 * @param rules The rules, as `savedRules` read them.
 * @return `hides` says whether a hide rule matches an event's title or location as sent. `strip`
 *   gives an event's title and location after the remove rules. A remove rule that would empty the
 *   title is skipped, so the title keeps what the rules before it left.
 */
export function textRules(rules: readonly TextRule[]): { hides: (event: EventText) => boolean; strip: (event: EventText) => EventText } {
  const prepared = rules.map(prepare);
  const hiding = prepared.filter((each) => each.rule.action === 'hide');
  const removing = prepared.filter((each) => each.rule.action === 'remove');

  return {
    hides: (event) => hiding.some((each) => each.matches(event[each.rule.field] || '')),
    strip: (event) => {
      const text: EventText = { title: event.title || '', location: event.location || '' };

      removing.forEach((each) => {
        const left = each.remove(text[each.rule.field]);

        if (left || each.rule.field === 'location') {
          text[each.rule.field] = left;
        }
      });

      return text;
    },
  };
}
