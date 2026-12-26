// SPDX-License-Identifier: GPL-2.0-or-later
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {QuoteBox} from './quoteBox.js';

/**
 * The icon in the panel, with its menu. The menu shows a quote, and like the overlays it has
 * setQuote(), fadeIn(), fadeOut() and hideNow().
 */
export const QuoteIndicator = GObject.registerClass(
class QuranQuoteIndicator extends PanelMenu.Button {
    constructor(name, icon, {showNext, copy, openSettings}) {
        super(0.5, name);
        this.add_child(new St.Icon({gicon: icon, style_class: 'system-status-icon'}));

        this.quote = null;
        this._quoteBox = new QuoteBox({style_class: 'quran-quotes-in-menu'});
        // A long ayah scrolls. It has to be reactive to get the scrolling of the mouse.
        this._quoteView = new St.ScrollView({
            name: 'quran-quotes-menu',
            style_class: 'quran-quotes-menu',
            hscrollbar_policy: St.PolicyType.NEVER,
            reactive: true,
            visible: false,
            child: this._quoteBox,
        });
        const section = new PopupMenu.PopupMenuSection();
        section.box.add_child(this._quoteView);
        const separator = new PopupMenu.PopupSeparatorMenuItem();
        this.menu.connect('open-state-changed', (menu, open) => {
            if (open)
                this._placeQuote(section.actor, separator);
        });
        this.menu.addMenuItem(section);
        this.menu.addMenuItem(separator);

        const next = this._addAction('Next Quote', 'media-skip-forward-symbolic', showNext);
        // Leave out the signal that closes the menu, so that the new quote can be read there.
        next.activate = showNext;
        this._addAction('Copy Quote', 'edit-copy-symbolic', copy);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._addAction('Settings', 'preferences-system-symbolic', openSettings);
    }

    // Like GNOME's own menu items with an icon, but with the icon on the right.
    _addAction(label, iconName, callback) {
        const item = this.menu.addAction(label, callback);
        item.label.x_expand = true;
        item.add_child(new St.Icon({icon_name: iconName, style_class: 'popup-menu-icon'}));
        return item;
    }

    // Keep the actions next to the panel and the quote behind them. Otherwise 'Next Quote' moves
    // away from the mouse when the next quote is longer or shorter.
    _placeQuote(quote, separator) {
        const {y, height} = Main.layoutManager.findMonitorForActor(this);
        const panelAtTop = this.get_transformed_position()[1] < y + height / 2;
        for (const actor of [separator, quote]) {
            if (panelAtTop)
                this.menu.box.set_child_above_sibling(actor, null);
            else
                this.menu.box.set_child_below_sibling(actor, null);
        }
    }

    /**
     * @returns {boolean} whether the quote fits, which is always so because it can scroll
     */
    setQuote(quote, options) {
        if (quote !== this.quote)
            this._quoteView.vadjustment.value = 0;
        this.quote = quote;
        this._quoteBox.setQuote(quote, options);
        this._quoteView.show();
        return true;
    }

    fadeIn() {}

    fadeOut(onComplete) {
        onComplete();
    }

    hideNow() {
        this._quoteView.hide();
    }

    setShown(shown) {
        if (!shown)
            this.menu.close();
        this.container.visible = shown;
    }
});
