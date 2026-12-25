import Gio from 'gi://Gio';

import * as SurahNames from './surahNames.js';

Gio._promisify(Gio.File.prototype, 'load_contents_async', 'load_contents_finish');

const MIN_LENGTH = 40;

const ARABIC_FILE = 'quran-uthmani.xml';
const SELECTION_FILE = 'selected.txt';

// The keys are also the values of the language setting, in the same order as in its schema.
export const LANGUAGES = {
    english: {
        label: 'English',
        source: 'Saheeh International, from tanzil.net',
        file: 'en.sahih.txt',
        parse: parseTanzil,
        surahNames: SurahNames.ENGLISH,
        format: (name, surah, ayah) => `${name} ${surah}:${ayah}`,
    },
    indonesian: {
        label: 'Bahasa Indonesia',
        source: 'Indonesian Ministry of Religious Affairs, from QuranEnc.com, version 1.0.1',
        file: 'indonesian_affairs.xml',
        parse: parseQuranEnc,
        surahNames: SurahNames.INDONESIAN,
        format: (name, surah, ayah) => `QS. ${name} [${surah}]: ${ayah}`,
    },
    malay: {
        label: 'Bahasa Melayu',
        source: 'Abdullah Muhammad Basmeih, from tanzil.net',
        file: 'ms.basmeih.txt',
        parse: parseTanzil,
        surahNames: SurahNames.MALAY,
        format: (name, surah, ayah) => `Surah ${name} ${surah}:${ayah}`,
    },
    french: {
        label: 'Français',
        source: 'Muhammad Hamidullah, from tanzil.net',
        file: 'fr.hamidullah.txt',
        parse: parseTanzil,
        surahNames: SurahNames.FRENCH,
        format: (name, surah, ayah) => `Sourate ${name}, ${surah}:${ayah}`,
    },
    turkish: {
        label: 'Türkçe',
        source: 'Ali Özek and others, from QuranEnc.com, version 1.0.1',
        file: 'turkish_shahin.xml',
        parse: parseQuranEnc,
        surahNames: SurahNames.TURKISH,
        format: (name, surah, ayah) => `${name}, ${surah}/${ayah}`,
    },
    bengali: {
        label: 'বাংলা',
        source: 'Rowwad Translation Center, from QuranEnc.com, version 1.1.4',
        file: 'bengali_rwwad.xml',
        parse: parseQuranEnc,
        surahNames: SurahNames.BENGALI,
        format: (name, surah, ayah) =>
            `সূরা ${name} ${surah.toLocaleString('bn')}:${ayah.toLocaleString('bn')}`,
    },
    urdu: {
        label: 'اردو',
        source: 'Fateh Muhammad Jalandhry, from tanzil.net',
        file: 'ur.jalandhry.txt',
        parse: parseTanzil,
        surahNames: SurahNames.URDU,
        format: (name, surah, ayah) => `سورہ ${name} ${surah}:${ayah}`,
    },
};

export function parseArabic(xml) {
    const ayat = [];
    let surah = 0;
    for (const [, tag, index, text] of
        xml.matchAll(/<(sura|aya) index="(\d+)" (?:name|text)="([^"]*)"/g)) {
        if (tag === 'sura')
            surah = Number(index);
        else
            ayat.push({surah, ayah: Number(index), arabic: text});
    }
    return ayat;
}

export function parseTanzil(txt) {
    const translation = new Map();
    for (const [, surah, ayah, text] of txt.matchAll(/^(\d+)\|(\d+)\|(.*?)\r?$/gm))
        translation.set(`${surah}:${ayah}`, text);
    return translation;
}

// Footnote marks, like [96], stay in: QuranEnc does not allow changing the text.
export function parseQuranEnc(xml) {
    const translation = new Map();
    let surah;
    for (const [, newSurah, ayah, text] of xml.matchAll(
        /<sura number="(\d+)">|<aya number="(\d+)">\s*<translation><!\[CDATA\[(.*?)\]\]><\/translation>/g)) {
        if (newSurah)
            surah = newSurah;
        else
            translation.set(`${surah}:${ayah}`, text);
    }
    return translation;
}

export function parseSelection(txt) {
    return txt.replace(/#.*/g, '').match(/\d+:\d+/g) ?? [];
}

/**
 * @param {Gio.File} dataDir
 * @param {string} language a key of LANGUAGES
 * @param {string} collection 'selected' or 'whole-quran'
 * @param {?Gio.Cancellable} cancellable
 */
export async function loadQuotes(dataDir, language, collection, cancellable = null) {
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

export function pickQuote(quotes, maxLength, random = Math.random) {
    const eligible = quotes.filter(quote => lengthOf(quote) <= maxLength);
    return eligible[Math.floor(random() * eligible.length)] ?? null;
}

/**
 * Pick a random quote that `fits` accepts, trying shorter ones each time it refuses.
 */
export function pickFitting(quotes, fits, random = Math.random) {
    let maxLength = Math.max(...quotes.map(lengthOf));
    do {
        const quote = pickQuote(quotes, maxLength, random);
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
