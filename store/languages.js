// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.

import {parseQuranEnc} from './parsers.js';
import english from './surahNames/english.js';
import indonesian from './surahNames/indonesian.js';

// The keys are also the values of the language setting.
export const LANGUAGES = {
    english: {
        label: 'English',
        source: 'Saheeh International, ' +
            'from <a href="https://quranenc.com">QuranEnc.com</a>, version 1.1.2',
        file: 'english_saheeh.xml',
        parse: parseQuranEnc,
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
};
