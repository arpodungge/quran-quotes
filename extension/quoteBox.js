// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {formatReference} from './quotes.js';

// The texts of a quote, below each other: Arabic, translation and reference.
export const QuoteBox = GObject.registerClass(
class QuoteBox extends St.BoxLayout {
    constructor(params) {
        super({orientation: Clutter.Orientation.VERTICAL, ...params});
        this.arabic = this._addLabel('quran-quotes-arabic');
        this.translation = this._addLabel('quran-quotes-translation');
        this.reference = this._addLabel('quran-quotes-reference');
    }

    _addLabel(styleClass) {
        const label = new St.Label({style_class: styleClass});
        label.clutter_text.set({line_wrap: true, ellipsize: Pango.EllipsizeMode.NONE});
        this.add_child(label);
        return label;
    }

    setQuote(quote, {language, showArabic}) {
        this.arabic.visible = showArabic;
        this.arabic.text = quote.arabic;
        this.translation.text = quote.translation;
        this.reference.text = formatReference(quote.surah, quote.ayah, language);
    }
});
