// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.

export function parseTanzil(txt) {
    const translation = new Map();
    for (const [, surah, ayah, text] of txt.matchAll(/^(\d+)\|(\d+)\|(.*?)\r?$/gm))
        translation.set(`${surah}:${ayah}`, text);
    return translation;
}
