// SPDX-License-Identifier: GPL-2.0-or-later
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {formatReference} from './quotes.js';

/**
 * The texts of a quote, below each other: Arabic, translation and reference.
 */
export const QuoteBox = GObject.registerClass(
class QuranQuoteBox extends St.BoxLayout {
    constructor(params) {
        super({
            name: 'quran-quotes-card',
            orientation: Clutter.Orientation.VERTICAL,
            ...params,
        });
        this.arabic = this._addLabel('arabic');
        this.translation = this._addLabel('translation');
        this.reference = this._addLabel('reference');
    }

    _addLabel(id) {
        const label = new St.Label({
            name: `quran-quotes-${id}`,
            style_class: `quran-quotes-${id}`,
        });
        label.clutter_text.set({
            line_wrap: true,
            line_wrap_mode: Pango.WrapMode.WORD,
            line_alignment: Pango.Alignment.CENTER,
            ellipsize: Pango.EllipsizeMode.NONE,
        });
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
