// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.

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
    return txt.replace(/#.*/g, '').match(/\d+:\d+/g);
}
