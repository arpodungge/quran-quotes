// SPDX-License-Identifier: GPL-2.0-or-later
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

/**
 * The icon in the panel, with its menu.
 */
export const QuoteIndicator = GObject.registerClass(
class QuranQuoteIndicator extends PanelMenu.Button {
    constructor(name, icon, settings, {showNext, copy, openSettings}) {
        super(0.5, name);
        this.add_child(new St.Icon({gicon: icon, style_class: 'system-status-icon'}));

        const quoteItems = [
            this._addAction('Next Quote', 'media-skip-forward-symbolic', showNext),
            this._addAction('Copy Quote', 'edit-copy-symbolic', copy),
        ];
        // Both actions are about the quote on the desktop, so they need one to be there.
        const update = () => {
            const shown = settings.get_boolean('show-on-desktop');
            quoteItems.forEach(item => item.setSensitive(shown));
        };
        settings.connectObject('changed::show-on-desktop', update, this);
        update();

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

    setShown(shown) {
        if (!shown)
            this.menu.close();
        this.container.visible = shown;
    }
});
