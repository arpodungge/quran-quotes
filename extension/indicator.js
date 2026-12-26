// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.

import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {QuoteBox} from './quoteBox.js';

// 'Next Quote' leaves the menu open, so that the new quote can be read there. GNOME closes the
// menu when an item emits its 'activate' signal, so this one calls back without it.
const NextQuoteItem = GObject.registerClass(
class NextQuoteItem extends PopupMenu.PopupMenuItem {
    constructor(callback) {
        super('Next Quote');
        this._callback = callback;
    }

    activate() {
        this._callback();
    }
});

// Like GNOME's own menu items with an icon, but with the icon on the right.
function addIcon(item, iconName) {
    item.label.x_expand = true;
    item.add_child(new St.Icon({icon_name: iconName, style_class: 'popup-menu-icon'}));
}

// The icon in the panel, with its menu.
export const QuoteIndicator = GObject.registerClass(
class QuoteIndicator extends PanelMenu.Button {
    constructor(name, icon, {showNext, copy, openSettings}) {
        super(0.5, name);
        this.add_child(new St.Icon({gicon: icon, style_class: 'system-status-icon'}));

        this.quote = null;
        this._quoteBox = new QuoteBox({style_class: 'quran-quotes-in-menu'});
        // A long ayah scrolls. It has to be reactive to get the scrolling of the mouse.
        this._quoteView = new St.ScrollView({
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

        const next = new NextQuoteItem(showNext);
        this.menu.addMenuItem(next);
        addIcon(next, 'media-skip-forward-symbolic');
        addIcon(this.menu.addAction('Copy Quote', copy), 'edit-copy-symbolic');

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        addIcon(this.menu.addAction('Settings', openSettings), 'preferences-system-symbolic');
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

    setQuote(quote, options) {
        if (quote !== this.quote)
            this._quoteView.vadjustment.value = 0;
        this.quote = quote;
        this._quoteBox.setQuote(quote, options);
        this._quoteView.show();
    }
});
