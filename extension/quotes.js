// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.

import Gio from 'gi://Gio';

import {LANGUAGES} from './languages.js';
import {parseArabic, parseSelection} from './parsers.js';

Gio._promisify(Gio.File.prototype, 'load_contents_async', 'load_contents_finish');

const MIN_LENGTH = 40;

const ARABIC_FILE = 'quran-uthmani.xml';
const SELECTION_FILE = 'selected.txt';

// The language is a key of LANGUAGES, and the collection is 'selected' or 'whole-quran'.
export async function loadQuotes(dataDir, language, collection, cancellable) {
    const read = async name => {
        const [bytes] = await dataDir.get_child(name).load_contents_async(cancellable);
        return new TextDecoder().decode(bytes);
    };
    const {file, parse} = LANGUAGES[language];
    const [arabic, translation, selection] = await Promise.all(
        [read(ARABIC_FILE), read(file), read(SELECTION_FILE)]);

    const translations = parse(translation);
    const quotes = parseArabic(arabic).map(quote =>
        ({...quote, translation: translations.get(`${quote.surah}:${quote.ayah}`)}));
    if (collection === 'whole-quran')
        return quotes;

    const selected = new Set(parseSelection(selection));
    return quotes.filter(({surah, ayah}) => selected.has(`${surah}:${ayah}`));
}

const lengthOf = ({arabic, translation}) => Math.max(arabic.length, translation.length);
const upToLength = (quotes, maxLength) => quotes.filter(quote => lengthOf(quote) <= maxLength);

export function pickRandom(quotes) {
    return quotes[Math.floor(Math.random() * quotes.length)];
}

// Pick a random quote that fits() accepts, trying shorter ones each time it refuses.
export function pickFitting(quotes, fits) {
    let maxLength = Math.max(...quotes.map(lengthOf));
    do {
        const quote = pickRandom(upToLength(quotes, maxLength));
        if (quote && fits(quote))
            return quote;
        maxLength *= 0.75;
    } while (maxLength >= MIN_LENGTH);
    return null;
}

export function formatReference(surah, ayah, language) {
    const {surahNames, format} = LANGUAGES[language];
    return format(surahNames[surah - 1], surah, ayah);
}

export function formatQuote({surah, ayah, arabic, translation}, {language, showArabic}) {
    const parts = [translation, formatReference(surah, ayah, language)];
    if (showArabic)
        parts.unshift(arabic);
    return parts.join('\n\n');
}
