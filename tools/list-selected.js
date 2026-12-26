// Prints the selected ayat with their full text, as Markdown.
// Run with: gjs -m tools/list-selected.js > selected-ayat.md
import Gio from 'gi://Gio';

import {LANGUAGES} from '../extension/languages.js';
import {parseSelection} from '../extension/parsers.js';
import {formatReference, loadQuotes} from '../extension/quotes.js';

const dataDir = Gio.File.new_for_uri(import.meta.url)
    .get_parent().get_parent().resolve_relative_path('extension/data');
const {english, ...others} = Object.fromEntries(await Promise.all(
    Object.keys(LANGUAGES).map(async language => {
        const quotes = await loadQuotes(dataDir, language, 'selected', null);
        return [language, new Map(quotes.map(q => [`${q.surah}:${q.ayah}`, q]))];
    })));

const [, bytes] = dataDir.get_child('selected.txt').load_contents(null);
const [, ...themes] = new TextDecoder().decode(bytes).split(/\n\n# /);

print(`# Selected ayat (${english.size})`);
for (const theme of themes) {
    const title = theme.split('\n', 1)[0];
    const keys = parseSelection(theme.slice(title.length));
    print(`\n## ${title} (${keys.length})`);
    for (const key of keys) {
        const {surah, ayah, arabic, translation} = english.get(key);
        print(`\n### ${formatReference(surah, ayah, 'english')}\n`);
        print(`${arabic}\n\n${translation}`);
        for (const [language, quotes] of Object.entries(others))
            print(`\n${LANGUAGES[language].label}: *${quotes.get(key).translation}*`);
    }
}
