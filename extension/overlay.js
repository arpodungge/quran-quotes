// SPDX-License-Identifier: GPL-2.0-or-later
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Layout from 'resource:///org/gnome/shell/ui/layout.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {formatReference} from './quotes.js';

const FADE_TIME = 400;

// Unscaled sizes, multiplied by the text-size setting.
const CARD_WIDTH = 800;
const ARABIC_SIZE = 21;
const TRANSLATION_SIZE = 13;
const REFERENCE_SIZE = 10.5;

/**
 * A quote drawn on the primary monitor. It never takes clicks or keys.
 */
export const QuoteOverlay = GObject.registerClass(
class QuranQuoteOverlay extends St.Widget {
    /**
     * @param {string} name
     * @param {string} styleClass
     * @param {(monitor: object, area: object) => number} getHeight how much of the
     *     work area, from its top edge, the quote may use
     */
    constructor(name, styleClass, getHeight) {
        super({
            name,
            opacity: 0,
            layout_manager: new Clutter.BinLayout(),
            constraints: new Layout.MonitorConstraint({primary: true, workArea: true}),
        });
        this.quote = null;
        this._getHeight = getHeight;

        this._card = new St.BoxLayout({
            name: 'quran-quotes-card',
            style_class: `quran-quotes-card ${styleClass}`,
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.START,
        });
        this.add_child(this._card);

        this._arabic = this._addLabel('arabic');
        this._translation = this._addLabel('translation');
        this._reference = this._addLabel('reference');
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
        this._card.add_child(label);
        return label;
    }

    /**
     * Put a quote on the card. The overlay must be on the stage already.
     *
     * @returns {boolean} whether the quote fits in the available space
     */
    setQuote(quote, {language, showArabic, textSize, xAlign, yAlign}) {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return false;
        const area = Main.layoutManager.getWorkAreaForMonitor(monitor.index);
        const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);

        this.quote = quote;
        this._arabic.visible = showArabic;
        this._arabic.text = quote.arabic;
        this._translation.text = quote.translation;
        this._reference.text = formatReference(quote.surah, quote.ayah, language);

        const width = Math.min(CARD_WIDTH * textSize, area.width / scaleFactor * 0.8);
        this._card.style = `max-width: ${Math.floor(width)}px;`;
        this._arabic.style = `font-size: ${ARABIC_SIZE * textSize}pt;`;
        this._translation.style = `font-size: ${TRANSLATION_SIZE * textSize}pt;`;
        this._reference.style = `font-size: ${REFERENCE_SIZE * textSize}pt;`;

        // Until it is first shown, the card has no fonts or margins to measure.
        for (const actor of [this._card, ...this._card.get_children()])
            actor.ensure_style();
        const available = this._getHeight(monitor, area);
        const [, , , height] = this._card.get_preferred_size();
        if (height > available)
            return false;

        this._card.x_align = xAlign;
        // Moved by hand, because the available space can be only part of the area.
        this._card.translation_y = Math.floor((available - height) * yAlign);
        return true;
    }

    fadeIn() {
        this._fadeTo(255);
    }

    fadeOut(onComplete) {
        this._fadeTo(0, onComplete);
    }

    hideNow() {
        this.remove_all_transitions();
        this.opacity = 0;
    }

    _fadeTo(opacity, onComplete = () => {}) {
        this.remove_all_transitions();
        this.ease({
            opacity,
            duration: FADE_TIME,
            mode: Clutter.AnimationMode.EASE_IN_OUT_QUAD,
            onComplete,
        });
    }
});
