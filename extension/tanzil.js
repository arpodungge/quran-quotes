// SPDX-License-Identifier: GPL-2.0-or-later

export function parseTanzil(txt) {
    const translation = new Map();
    for (const [, surah, ayah, text] of txt.matchAll(/^(\d+)\|(\d+)\|(.*?)\r?$/gm))
        translation.set(`${surah}:${ayah}`, text);
    return translation;
}
