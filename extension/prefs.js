// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {LANGUAGES} from './languages.js';

const COLLECTIONS = [
    ['selected', 'Selected Ayat'],
    ['whole-quran', 'Whole Quran'],
];

const POSITIONS = [
    ['top-left', 'Top Left'],
    ['top', 'Top'],
    ['top-right', 'Top Right'],
    ['left', 'Left'],
    ['center', 'Center'],
    ['right', 'Right'],
    ['bottom-left', 'Bottom Left'],
    ['bottom', 'Bottom'],
    ['bottom-right', 'Bottom Right'],
];

function comboRow(settings, key, choices, properties) {
    const row = new Adw.ComboRow({
        model: Gtk.StringList.new(choices.map(([, label]) => label)),
        ...properties,
    });
    const update = () => {
        row.selected = choices.findIndex(([value]) => value === settings.get_string(key));
    };
    update();
    settings.connect(`changed::${key}`, update);
    row.connect('notify::selected', () => settings.set_string(key, choices[row.selected][0]));
    return row;
}

function boundRow(settings, key, property, row, flags = Gio.SettingsBindFlags.DEFAULT) {
    settings.bind(key, row, property, flags);
    return row;
}

function group(properties, rows) {
    const result = new Adw.PreferencesGroup(properties);
    rows.forEach(row => result.add(row));
    return result;
}

export default class QuranQuotesPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        // Keep the settings alive for as long as the window that uses them.
        window._settings = settings;

        const page = new Adw.PreferencesPage();
        page.add(group({title: 'Quote'}, [
            comboRow(settings, 'language',
                Object.entries(LANGUAGES).map(([language, {label}]) => [language, label]),
                {title: 'Translation'}),
            comboRow(settings, 'collection', COLLECTIONS, {title: 'Pick From'}),
            boundRow(settings, 'show-arabic', 'active',
                new Adw.SwitchRow({title: 'Show Arabic Text'})),
            boundRow(settings, 'interval-minutes', 'value', new Adw.SpinRow({
                title: 'New Quote Every',
                subtitle: 'Minutes',
                adjustment: new Gtk.Adjustment({
                    lower: 1, upper: 1440, step_increment: 5, page_increment: 30,
                }),
            })),
            boundRow(settings, 'text-size', 'value', new Adw.SpinRow({
                title: 'Text Size',
                subtitle: '1.0 is the normal size',
                digits: 1,
                adjustment: new Gtk.Adjustment({
                    lower: 0.5, upper: 2, step_increment: 0.1, page_increment: 0.5,
                }),
            })),
        ]));
        page.add(group({title: 'Desktop'}, [
            boundRow(settings, 'show-on-desktop', 'active',
                new Adw.SwitchRow({title: 'Show on Desktop'})),
            boundRow(settings, 'show-on-desktop', 'sensitive',
                comboRow(settings, 'position', POSITIONS, {title: 'Position'}),
                Gio.SettingsBindFlags.GET),
        ]));
        page.add(group({title: 'Lock Screen'}, [
            boundRow(settings, 'show-on-lock-screen', 'active',
                new Adw.SwitchRow({title: 'Show on Lock Screen'})),
        ]));
        page.add(group({title: 'Sources'}, [
            new Adw.ActionRow({
                title: 'Quran Text',
                subtitle: 'Tanzil Project, <a href="https://tanzil.net">tanzil.net</a>',
            }),
            ...Object.values(LANGUAGES).map(({label, source}) =>
                new Adw.ActionRow({title: label, subtitle: source})),
        ]));
        window.add(page);
    }
}
