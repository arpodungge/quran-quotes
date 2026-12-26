// SPDX-License-Identifier: GPL-2.0-or-later
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {QuoteIndicator} from './indicator.js';
import {QuoteOverlay} from './overlay.js';
import {formatQuote, loadQuotes, pickFitting} from './quotes.js';

const {START, CENTER, END} = Clutter.ActorAlign;

// Horizontal alignment, and vertical position from 0 (top) to 1 (bottom).
const POSITIONS = {
    'top-left': [START, 0],
    'top': [CENTER, 0],
    'top-right': [END, 0],
    'left': [START, 0.5],
    'center': [CENTER, 0.5],
    'right': [END, 0.5],
    'bottom-left': [START, 1],
    'bottom': [CENTER, 1],
    'bottom-right': [END, 1],
};

// There is little room above the clock, so a long ayah may need smaller text there.
const SHRINK_STEPS = [1, 0.85, 0.7];

// Since GNOME 51 the password prompt has a fixed place around the center of the screen.
// This is how far it reaches up from there.
const PROMPT_REACH = 245;

// Space between the quote and the clock before GNOME 51.
const CLOCK_GAP = 12;

/**
 * Before GNOME 51, the clock and the password prompt move up to make room for notifications.
 *
 * @returns {?Clutter.Actor} the actor that holds both, or null if they don't move
 */
function getMovingContent() {
    const content = Main.screenShield?._dialog?._stack;
    return content && !content.getYAlignmentOffset ? content : null;
}

function getContentTop(monitor, scaleFactor) {
    const content = getMovingContent();
    if (!content)
        return monitor.height / 2 - PROMPT_REACH * scaleFactor;
    const top = content.has_allocation() ? content.get_allocation_box().y1 : monitor.height / 3;
    return top - CLOCK_GAP * scaleFactor;
}

function heightAboveContent(monitor, area) {
    const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
    return monitor.y + getContentTop(monitor, scaleFactor) - area.y;
}

export default class QuranQuotesExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._quotes = [];
        this._desktop = null;
        this._shield = null;

        const icon = new Gio.FileIcon({
            file: this.dir.resolve_relative_path('icons/quran-quotes-symbolic.svg'),
        });
        this._indicator = new QuoteIndicator(this.metadata.name, icon, {
            showNext: () => {
                // Without fading out first, so that the menu answers a click right away.
                for (const overlay of this._overlays()) {
                    overlay.hideNow();
                    this._drawNew(overlay);
                }
                // Give the new quote its full time.
                this._startTimer();
            },
            copy: () => this._copyQuote(),
            openSettings: () => this.openPreferences(),
        });
        Main.panel.addToStatusArea(this.uuid, this._indicator);

        this._settings.connectObject(
            'changed::language', () => this._load(),
            'changed::collection', () => this._load(),
            'changed::show-arabic', () => this._redrawAll(),
            'changed::text-size', () => this._redrawAll(),
            'changed::position', () => this._redrawAll(),
            'changed::show-on-desktop', () => this._sync(),
            'changed::show-on-lock-screen', () => this._sync(),
            'changed::interval-minutes', () => this._startTimer(),
            this);
        Main.sessionMode.connectObject('updated', () => this._sync(), this);
        Main.layoutManager.connectObject('monitors-changed', () => this._redrawAll(), this);
        global.display.connectObject('workareas-changed', () => this._redrawAll(), this);

        this._sync();
        this._load();
        this._startTimer();
    }

    // The unlock-dialog session mode is used because this extension draws a quote on the lock
    // screen. It listens to no keys there, and hides its panel icon.
    disable() {
        this._settings.disconnectObject(this);
        Main.sessionMode.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        global.display.disconnectObject(this);

        this._cancellable?.cancel();
        this._cancellable = null;
        if (this._timer)
            GLib.source_remove(this._timer);
        this._timer = 0;
        if (this._refit)
            GLib.source_remove(this._refit);
        this._refit = 0;

        this._indicator.destroy();
        this._indicator = null;
        this._desktop?.destroy();
        this._desktop = null;
        this._shield?.destroy();
        this._shield = null;

        this._quotes = null;
        this._settings = null;
    }

    async _load() {
        this._cancellable?.cancel();
        const cancellable = this._cancellable = new Gio.Cancellable();
        const language = this._settings.get_string('language');
        const collection = this._settings.get_string('collection');
        try {
            const quotes = await loadQuotes(
                this.dir.get_child('data'), language, collection, cancellable);
            if (cancellable.is_cancelled())
                return;
            this._quotes = quotes;
            this._language = language;
            this._redrawAll();
            this._sync();
        } catch (e) {
            if (!cancellable.is_cancelled())
                this.getLogger().error(e);
        }
    }

    _startTimer() {
        if (this._timer)
            GLib.source_remove(this._timer);
        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT,
            this._settings.get_int('interval-minutes') * 60, () => {
                this.showNextQuotes();
                return GLib.SOURCE_CONTINUE;
            });
    }

    // Create and remove the overlays to match the current screen and the settings.
    _sync() {
        // GNOME only hides its own icons on the lock screen.
        this._indicator.setShown(!Main.sessionMode.isLocked);

        if (!this._quotes.length)
            return;

        const onDesktop = this._settings.get_boolean('show-on-desktop');
        if (onDesktop && !this._desktop) {
            this._desktop = new QuoteOverlay('quran-quotes-desktop', 'quran-quotes-on-wallpaper',
                (monitor, area) => area.height);
            Main.layoutManager._backgroundGroup.add_child(this._desktop);
            this._drawNew(this._desktop);
        } else if (!onDesktop && this._desktop) {
            this._desktop.destroy();
            this._desktop = null;
        }

        const onShield = Main.sessionMode.isLocked &&
            this._settings.get_boolean('show-on-lock-screen');
        if (onShield && !this._shield) {
            this._shield = new QuoteOverlay('quran-quotes-shield', 'quran-quotes-on-shield',
                heightAboveContent);
            Main.layoutManager.screenShieldGroup.add_child(this._shield);
            getMovingContent()?.connectObject(
                'notify::allocation', () => this._queueRefit(), this._shield);
            this._drawNew(this._shield);
        } else if (!onShield && this._shield) {
            this._shield.destroy();
            this._shield = null;
        }
    }

    // The menu shows the quote on the desktop, and has one of its own if there is none.
    _overlays() {
        return [this._desktop ?? this._indicator, this._shield].filter(overlay => overlay);
    }

    showNextQuotes() {
        for (const overlay of this._overlays())
            overlay.fadeOut(() => this._drawNew(overlay));
    }

    // Copy the quote in the menu, the way it is shown there.
    _copyQuote() {
        if (!this._indicator.quote)
            return;
        St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD,
            formatQuote(this._indicator.quote, this._options(this._indicator)));
    }

    // The clock moved. Wait until the layout is done before fitting the quote again.
    _queueRefit() {
        this._refit ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._refit = 0;
            if (this._shield)
                this._redraw(this._shield);
            return GLib.SOURCE_REMOVE;
        });
    }

    _drawNew(overlay) {
        const others = this._quotes.filter(quote => quote !== overlay.quote);
        if (pickFitting(others, quote => this._fit(overlay, quote)))
            overlay.fadeIn();
        else
            overlay.hideNow();
    }

    // Draw again after a change, keeping the same ayah if it still fits.
    _redraw(overlay) {
        const {surah, ayah} = overlay.quote ?? {};
        const same = this._quotes.find(q => q.surah === surah && q.ayah === ayah);
        if (same && this._fit(overlay, same))
            overlay.fadeIn();
        else
            this._drawNew(overlay);
    }

    _redrawAll() {
        this._overlays().forEach(overlay => this._redraw(overlay));
    }

    // Put a quote in the overlay, with smaller text if needed. Returns whether it fits.
    _fit(overlay, quote) {
        const options = this._options(overlay);
        if (overlay === this._desktop)
            this._indicator.setQuote(quote, options);
        return SHRINK_STEPS.some(shrink =>
            overlay.setQuote(quote, {...options, textSize: options.textSize * shrink}));
    }

    _options(overlay) {
        const [xAlign, yAlign] = overlay === this._desktop
            ? POSITIONS[this._settings.get_string('position')]
            : POSITIONS['center'];
        return {
            language: this._language,
            showArabic: this._settings.get_boolean('show-arabic'),
            textSize: this._settings.get_double('text-size'),
            xAlign,
            yAlign,
        };
    }
}
