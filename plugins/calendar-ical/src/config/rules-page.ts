/**
 * The page code on Calendar Enhanced + iCal's settings page that lists the text rules, each one a few
 * pickers and a text box that read "If the Title Has the Word Lunch, then Hide the Event".
 *
 * The page asks the plugin for the rules once the plugin says it is ready, since settings saved before
 * the list existed carry Hide Events Titled, and only the plugin turns its words into rules. The list
 * lives in the framework's hidden Text Rules store as JSON, so the framework loads and saves it with
 * the rest. Hide Events Titled sits in a hidden store too, and rides through every save as it loaded
 * until this writes a list.
 *
 * The list is written as soon as the plugin answers, so a save carries Hide Events Titled's words over
 * even when the wearer changed nothing, and Hide Events Titled is emptied with it. An ask that fails,
 * answers an error, or never answers leaves both stores as they loaded and shows no list, so a save
 * then keeps the wearer's rules rather than wiping them. Adding waits for the answer for the same reason.
 *
 * Clay writes this into the page as text and runs it there, so it reaches nothing outside itself: no
 * imports but its types, which compile away, and no module-scope constants. The message, the store
 * keys, the caps, and the pickers' choices ride in on the list row's `moduleOptions`.
 */

import type { ClayPage, PluginPageBridge } from '../../paf/ts/plugin-app/page-types';

/** One picker's choice, as the page shows it and saves it. */
export interface RuleChoice {
  value: string;
  label: string;
}

/** What the list row hands the page code. */
export interface RulesOptions {
  /** The plugin's text rules message. */
  rulesMessage: string;
  /** The hidden store that holds the list. */
  storeKey: string;
  /** The hidden store that holds Hide Events Titled until a list is written. */
  oldKey: string;
  /** The Clay button row that adds a rule. */
  addId: string;
  /** The most rules the list takes. */
  most: number;
  /** The most characters a rule's text takes. */
  textMax: number;
  /** The fields a rule reads. */
  fields: RuleChoice[];
  /** How a rule matches. */
  matches: RuleChoice[];
  /** What a rule does. */
  actions: RuleChoice[];
}

/** One rule as the page holds it while the wearer edits. */
interface EditedRule {
  field: string;
  match: string;
  text: string;
  action: string;
}

/** The page code Clay runs with the page as `this`. */
export default function rulesPage(this: ClayPage): void {
  this.on(this.EVENTS.AFTER_BUILD, () => {
    const holder = this.getItemById('cei-rules');
    const options = holder && (holder.config.moduleOptions as RulesOptions | undefined);
    const store = options && this.getItemByMessageKey(options.storeKey);
    const oldStore = options && this.getItemByMessageKey(options.oldKey);
    const addButton = options && this.getItemById(options.addId);

    // the button shows once the rules load, and a page that never loads them keeps it hidden
    if (addButton) {
      addButton.$element[0].style.display = 'none';
    }

    const bridge = (window as unknown as { Pebble?: PluginPageBridge }).Pebble;

    if (!holder || !options || !store || !oldStore || !addButton || !bridge || typeof bridge.sendMessage !== 'function' || typeof bridge.addEventListener !== 'function') {
      return;
    }

    let rules: EditedRule[] = [];
    // what this last wrote to the list store, which tells its own writes from the framework's load
    let written: string | null = null;

    const make = (tag: string, className: string, text?: string): HTMLElement => {
      const element = document.createElement(tag);

      element.className = className;

      if (text !== undefined) {
        element.textContent = text;
      }

      return element;
    };

    const style = document.createElement('style');

    style.textContent = [
      '.cei-rules ol { list-style: none; padding: 0; margin: 0.6rem 0 0; display: flex; flex-direction: column; gap: 0.6rem; }',
      '.cei-rules li { border: 1px solid rgba(128,128,128,.35); border-radius: 0.4rem; padding: 0.6rem; display: flex; flex-direction: column; gap: 0.5rem; }',
      '.cei-rules .cei-line { display: flex; align-items: center; gap: 0.5rem; }',
      '.cei-rules .cei-word { flex: 0 0 auto; }',
      '.cei-rules select, .cei-rules input { flex: 1 1 auto; min-width: 0; min-height: 2.75rem; box-sizing: border-box; padding: 0 0.5rem; font: inherit; color: inherit; background: rgba(128,128,128,.15); border: 1px solid rgba(128,128,128,.4); border-radius: 0.3rem; }',
      '.cei-rules button { min-height: 2.75rem; min-width: 2.75rem; font: inherit; color: inherit; background: transparent; border: 1px solid rgba(128,128,128,.4); border-radius: 0.3rem; }',
      '.cei-rules .cei-note, .cei-rules .cei-count { font-size: 0.875rem; line-height: 1.3rem; color: #a4a4a4; margin: 0.6rem 0 0; }',
    ].join('\n');
    document.head.appendChild(style);

    const box = make('div', 'cei-rules');
    const list = make('ol', 'cei-list');
    const count = make('p', 'cei-count');
    const note = make('p', 'cei-note');

    box.appendChild(list);
    box.appendChild(count);
    box.appendChild(note);
    holder.$element[0].appendChild(box);

    const write = (): void => {
      written = JSON.stringify(rules.map((rule) => ({ field: rule.field, match: rule.match, text: rule.text, action: rule.action })));
      store.set(written);
      oldStore.set('');
    };

    const picker = (choices: RuleChoice[], value: string, label: string, pick: (picked: string) => void): HTMLElement => {
      const select = make('select', 'cei-pick') as HTMLSelectElement;

      choices.forEach((choice) => {
        const option = make('option', '', choice.label) as HTMLOptionElement;

        option.value = choice.value;
        select.appendChild(option);
      });
      select.value = value;
      select.setAttribute('aria-label', label);

      select.onchange = () => {
        pick(select.value);
        write();
      };

      return select;
    };

    const draw = (focusLast: boolean): void => {
      list.textContent = '';

      rules.forEach((rule, index) => {
        const row = make('li', 'cei-rule');
        const first = make('div', 'cei-line');
        const last = make('div', 'cei-line');
        const remove = make('button', 'cei-remove', '✕');
        const text = make('input', 'cei-text') as HTMLInputElement;

        remove.setAttribute('type', 'button');
        remove.setAttribute('aria-label', 'Remove this rule');

        remove.onclick = () => {
          rules = rules.filter((each) => each !== rule);
          write();
          draw(false);
        };

        text.type = 'text';
        text.value = rule.text;
        text.setAttribute('maxlength', String(options.textMax));
        text.setAttribute('autocapitalize', 'off');
        text.setAttribute('placeholder', 'Lunch');
        text.setAttribute('aria-label', 'Text to match');

        // typing writes as it goes, without drawing the list again, so the box keeps its focus
        text.oninput = () => {
          rule.text = text.value.slice(0, options.textMax);
          write();
        };

        first.appendChild(make('span', 'cei-word', 'If the'));
        first.appendChild(picker(options.fields, rule.field, 'Which text', (picked) => (rule.field = picked)));
        first.appendChild(remove);
        last.appendChild(make('span', 'cei-word', 'then'));
        last.appendChild(picker(options.actions, rule.action, 'What to do', (picked) => (rule.action = picked)));
        row.appendChild(first);
        row.appendChild(picker(options.matches, rule.match, 'How it matches', (picked) => (rule.match = picked)));
        row.appendChild(text);
        row.appendChild(last);
        list.appendChild(row);

        if (focusLast && index === rules.length - 1 && typeof text.focus === 'function') {
          text.focus();
        }
      });

      count.textContent = rules.length >= options.most ? rules.length + ' rules, the most there can be. Remove one to add another.' : rules.length + ' of ' + options.most + ' rules';
      // Clay's own button row, so it looks like every other button on the page. adding waits for the
      // rules to load, since adding to a list that has not loaded would save over the wearer's rules
      addButton.$element[0].style.display = rules.length < options.most ? '' : 'none';
    };

    addButton.on('click', () => {
      if (written === null || rules.length >= options.most) {
        return;
      }

      rules.push({ field: options.fields[0].value, match: options.matches[0].value, text: '', action: options.actions[0].value });
      write();
      draw(true);
    });

    // the framework sets both stores from the saved settings once they load, which can land after the
    // list was written. the answer came from those same settings, so the list goes back over them
    store.on('change', () => {
      if (written !== null && String(store.get()) !== written) {
        write();
      }
    });
    oldStore.on('change', () => {
      if (written !== null && String(oldStore.get()) !== '') {
        oldStore.set('');
      }
    });

    bridge.addEventListener('ready', (event) => {
      if (event.target !== 'plugin') {
        return;
      }

      bridge.sendMessage('plugin', { type: options.rulesMessage }).then((reply) => {
        const answer = reply && typeof reply === 'object' ? (reply as { rules?: unknown; error?: unknown }) : {};

        if (answer.error || !Array.isArray(answer.rules)) {
          note.textContent = "Couldn't read your rules, so they stay as they were saved. Go back and open the page again to change them.";
          return;
        }

        rules = answer.rules
          .filter((rule): rule is EditedRule => Boolean(rule) && typeof rule === 'object' && ['field', 'match', 'text', 'action'].every((key) => typeof (rule as Record<string, unknown>)[key] === 'string'))
          .map((rule) => ({ field: rule.field, match: rule.match, text: rule.text, action: rule.action }));
        write();
        draw(false);
      }).catch(() => undefined);
    });
  });
}
