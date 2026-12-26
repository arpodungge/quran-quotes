// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.

import {parseQuranEnc} from './parsers.js';
import bengali from './surahNames/bengali.js';
import english from './surahNames/english.js';
import french from './surahNames/french.js';
import indonesian from './surahNames/indonesian.js';
import malay from './surahNames/malay.js';
import turkish from './surahNames/turkish.js';
import urdu from './surahNames/urdu.js';
import {parseTanzil} from './tanzil.js';

// The keys are also the values of the language setting.
export const LANGUAGES = {
    english: {
        label: 'English',
        source: 'Saheeh International, from <a href="https://tanzil.net">tanzil.net</a>',
        file: 'en.sahih.txt',
        parse: parseTanzil,
        surahNames: english,
        format: (name, surah, ayah) => `${name} ${surah}:${ayah}`,
    },
    indonesian: {
        label: 'Bahasa Indonesia',
        source: 'Indonesian Ministry of Religious Affairs, ' +
            'from <a href="https://quranenc.com">QuranEnc.com</a>, version 1.0.1',
        file: 'indonesian_affairs.xml',
        parse: parseQuranEnc,
        surahNames: indonesian,
        format: (name, surah, ayah) => `QS. ${name} [${surah}]: ${ayah}`,
    },
    malay: {
        label: 'Bahasa Melayu',
        source: 'Abdullah Muhammad Basmeih, ' +
            'from <a href="https://tanzil.net">tanzil.net</a>',
        file: 'ms.basmeih.txt',
        parse: parseTanzil,
        surahNames: malay,
        format: (name, surah, ayah) => `Surah ${name} ${surah}:${ayah}`,
    },
    french: {
        label: 'Français',
        source: 'Muhammad Hamidullah, from <a href="https://tanzil.net">tanzil.net</a>',
        file: 'fr.hamidullah.txt',
        parse: parseTanzil,
        surahNames: french,
        format: (name, surah, ayah) => `Sourate ${name}, ${surah}:${ayah}`,
    },
    turkish: {
        label: 'Türkçe',
        source: 'Ali Özek and others, ' +
            'from <a href="https://quranenc.com">QuranEnc.com</a>, version 1.0.1',
        file: 'turkish_shahin.xml',
        parse: parseQuranEnc,
        surahNames: turkish,
        format: (name, surah, ayah) => `${name}, ${surah}/${ayah}`,
    },
    bengali: {
        label: 'বাংলা',
        source: 'Rowwad Translation Center, ' +
            'from <a href="https://quranenc.com">QuranEnc.com</a>, version 1.1.4',
        file: 'bengali_rwwad.xml',
        parse: parseQuranEnc,
        surahNames: bengali,
        format: (name, surah, ayah) =>
            `সূরা ${name} ${surah.toLocaleString('bn')}:${ayah.toLocaleString('bn')}`,
    },
    urdu: {
        label: 'اردو',
        source: 'Fateh Muhammad Jalandhry, from <a href="https://tanzil.net">tanzil.net</a>',
        file: 'ur.jalandhry.txt',
        parse: parseTanzil,
        surahNames: urdu,
        format: (name, surah, ayah) => `سورہ ${name} ${surah}:${ayah}`,
    },
};
