import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

Gio._promisify(Shell.Screenshot.prototype, 'screenshot', 'screenshot_finish');

const UUID = GLib.getenv('QQ_UUID');
const OUT = GLib.getenv('QQ_OUT');
const lines = [];

const sleep = ms => new Promise(resolve => {
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        resolve();
        return GLib.SOURCE_REMOVE;
    });
});

function check(name, passed, detail = '') {
    lines.push(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ` ${detail}`}`);
}

async function until(condition, ms = 3000) {
    for (let waited = 0; waited < ms; waited += 50) {
        if (condition())
            return true;
        // eslint-disable-next-line no-await-in-loop
        await sleep(50);
    }
    return false;
}

async function shoot(name) {
    const stream = Gio.File.new_for_path(`${OUT}/${name}.png`)
        .replace(null, false, Gio.FileCreateFlags.NONE, null);
    await new Shell.Screenshot().screenshot(false, stream);
    stream.close(null);
}

function find(root, styleClass) {
    if (root.has_style_class_name?.(styleClass))
        return root;
    for (const child of root.get_children()) {
        const found = find(child, styleClass);
        if (found)
            return found;
    }
    return null;
}

// What a person would see: the texts of a quote and the box around them.
function look(styleClass) {
    const card = find(Main.layoutManager.uiGroup, styleClass) ??
        find(global.window_group, styleClass);
    if (!card?.mapped || !card.has_allocation() || !card.get_paint_opacity())
        return null;
    const text = id => {
        const label = find(card, `quran-quotes-${id}`);
        return label.visible ? label.text : null;
    };
    const [x, y] = card.get_transformed_position();
    return {
        arabic: text('arabic'), translation: text('translation'), reference: text('reference'),
        x, y, right: x + card.width, bottom: y + card.height,
    };
}
const desktop = () => look('quran-quotes-on-wallpaper');
const shield = () => look('quran-quotes-on-shield');
const inMenu = () => look('quran-quotes-in-menu');
const show = seen => JSON.stringify(seen);

function inside(seen, area) {
    return seen && seen.x >= area.x && seen.y >= area.y &&
        seen.right <= area.x + area.width && seen.bottom <= area.y + area.height;
}

const sameQuote = (a, b) => a && b &&
    ['arabic', 'translation', 'reference'].every(part => a[part] === b[part]);

// A mouse of our own, to click and scroll like a person does.
let mouse = null;
async function pointAt(actor) {
    mouse ??= global.stage.get_context().get_backend().get_default_seat()
        .create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
    const [x, y] = actor.get_transformed_position();
    mouse.notify_absolute_motion(GLib.get_monotonic_time(),
        x + actor.width / 2, y + actor.height / 2);
    await sleep(50);
}

async function press() {
    for (const state of [Clutter.ButtonState.PRESSED, Clutter.ButtonState.RELEASED]) {
        mouse.notify_button(GLib.get_monotonic_time(), Clutter.BUTTON_PRIMARY, state);
        // eslint-disable-next-line no-await-in-loop
        await sleep(50);
    }
}

async function click(actor) {
    // Let the layout settle after a change, so that the actor is where it seems to be.
    await sleep(150);
    await pointAt(actor);
    await press();
}

const readClipboard = () => new Promise(resolve => St.Clipboard.get_default().get_text(
    St.ClipboardType.CLIPBOARD, (clipboard, text) => resolve(text)));

const top = actor => actor.get_transformed_position()[1];

async function lock() {
    Main.screenShield.lock(false);
    // Undo the fade to black, like moving the mouse does.
    Main.screenShield._longLightbox.lightOff();
    Main.screenShield._shortLightbox.lightOff();
    await until(() => shield()?.translation);
    await sleep(1000);
    return Main.screenShield._dialog;
}

const extension = () => Main.extensionManager.lookup(UUID).stateObj;

const scenarios = {
    async desktop(settings) {
        const getArea = () =>
            Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
        const centered = seen => {
            const {x, y, width, height} = getArea();
            return Math.abs(seen.y + seen.bottom - 2 * y - height) <= 4 &&
                Math.abs(seen.x + seen.right - 2 * x - width) <= 4;
        };

        check('a quote appears on the desktop', await until(() => desktop()?.translation));
        // GNOME reserves the space for the top bar a moment after it starts.
        await until(() => getArea().y > 0);
        const area = getArea();
        const first = desktop();
        check('it shows Arabic, a translation and an English reference',
            first?.arabic && /^[A-Z].* \d+:\d+$/.test(first.reference), show(first));
        check('it stays inside the work area', inside(first, area), show(first));
        await sleep(1000);
        check('the first quote is in the center', centered(desktop()), show(desktop()));

        // Like Dash to Panel, or any other dock that shows up later.
        const panel = new St.Widget({
            x: 0, y: global.screen_height - 200, width: global.screen_width, height: 200,
        });
        Main.layoutManager.addChrome(panel, {affectsStruts: true});
        check('the quote moves when a panel takes up space',
            await until(() => getArea().height < area.height && centered(desktop())),
            `${show(desktop())} in ${JSON.stringify(getArea())}`);
        Main.layoutManager.removeChrome(panel);
        panel.destroy();
        check('and moves back when the panel is gone',
            await until(() => getArea().height === area.height && centered(desktop())),
            show(desktop()));
        await shoot('desktop-english');

        settings.set_boolean('show-arabic', false);
        check('the Arabic text can be turned off',
            await until(() => desktop() && desktop().arabic === null), show(desktop()));
        settings.set_boolean('show-arabic', true);

        const margin = 32;
        const corners = {
            'top-left': s => s.x === area.x + margin && s.y === area.y + margin,
            'bottom-right': s => s.right === area.x + area.width - margin &&
                s.bottom === area.y + area.height - margin,
        };
        for (const [position, test] of Object.entries(corners)) {
            settings.set_string('position', position);
            // eslint-disable-next-line no-await-in-loop
            check(`the quote moves to the ${position}`,
                await until(() => desktop() && test(desktop())), show(desktop()));
        }
        settings.reset('position');

        settings.set_double('text-size', 2);
        await sleep(500);
        let fitting = 0;
        for (let i = 0; i < 25; i++) {
            if (extension()?._quotes)
                extension()._overlays().forEach(overlay => extension()._drawNew(overlay));
            // eslint-disable-next-line no-await-in-loop
            await sleep(60);
            fitting += inside(desktop(), area) ? 1 : 0;
        }
        check('quotes always fit the screen at double text size', fitting === 25, `${fitting}/25`);
        await sleep(1000);
        await shoot('desktop-double-size');
        settings.reset('text-size');

        settings.set_boolean('show-on-desktop', false);
        check('the desktop quote can be turned off', await until(() => !desktop()));
        settings.set_boolean('show-on-desktop', true);
        check('and back on', await until(() => desktop()?.translation));

        Main.extensionManager.disableExtension(UUID);
        check('disabling the extension removes everything',
            await until(() => !find(global.stage, 'quran-quotes-on-wallpaper')));

        // There is no quote to remove then. An error would keep GNOME from turning it on again.
        Main.extensionManager.enableExtension(UUID);
        await until(() => desktop()?.translation);
        settings.set_boolean('show-on-desktop', false);
        await until(() => !desktop());
        Main.extensionManager.disableExtension(UUID);
        await until(() => !Main.panel.statusArea[UUID]);
        Main.extensionManager.enableExtension(UUID);
        check('it can be turned off and on again while the desktop quote is hidden',
            await until(() => Main.panel.statusArea[UUID]));
    },

    async languages(settings) {
        await until(() => desktop()?.translation);
        const overlay = extension()._desktop;
        const showAyah = (surah, ayah) => {
            extension()._fit(overlay,
                extension()._quotes.find(quote => quote.surah === surah && quote.ayah === ayah));
            return until(desktop);
        };

        await showAyah(13, 28);
        const {arabic, translation} = desktop();
        const translations = new Set([translation]);
        const [, available] = settings.settings_schema.get_key('language').get_range().recursiveUnpack();
        const references = {
            indonesian: "QS. Ar-Ra'd [13]: 28",
            malay: "Surah Ar-Ra'd 13:28",
            french: "Sourate Ar-Ra'd, 13:28",
            turkish: "Ra'd, 13/28",
            bengali: 'সূরা আর-রাদ ১৩:২৮',
            urdu: 'سورہ الرعد 13:28',
        };
        for (const language of available.filter(name => name !== 'english')) {
            settings.set_string('language', language);
            // eslint-disable-next-line no-await-in-loop
            check(`switching to ${language} keeps the ayah and changes the rest`,
                await until(() => desktop()?.reference === references[language]) &&
                desktop().arabic === arabic && !translations.has(desktop().translation),
                show(desktop()));
            translations.add(desktop()?.translation);
            // eslint-disable-next-line no-await-in-loop
            await sleep(600);
            // eslint-disable-next-line no-await-in-loop
            await shoot(language);

            const {_quotes: quotes} = extension();
            const tooLong = quotes.filter(quote => !extension()._fit(overlay, quote));
            check(`every selected ayah fits on the desktop in ${language}`,
                quotes.length > 100 && !tooLong.length, show(tooLong.map(q => [q.surah, q.ayah])));
            // eslint-disable-next-line no-await-in-loop
            await showAyah(13, 28);
        }

        settings.set_string('language', 'indonesian');
        await until(() => /^QS\. /.test(desktop()?.reference));
        await showAyah(2, 255);
        check('footnote marks are shown as published', desktop()?.translation.includes('[96]'),
            show(desktop()));
        await sleep(600);
        await shoot('throne-verse');
    },

    async lock(settings) {
        await until(() => desktop()?.translation);
        check('nothing is on the lock screen before locking', !shield());

        const dialog = await lock();
        check('a quote appears on the lock screen', shield()?.translation);
        await sleep(500);
        await shoot('lock-clock');

        const panelBottom = Main.layoutManager.panelBox.height;
        const {y, bottom} = shield() ?? {};
        // Since GNOME 51 the prompt reaches higher than the clock; before, they start together.
        const promptTop = dialog._stack.getYAlignmentOffset
            ? Main.layoutManager.primaryMonitor.height / 2 - 245 : top(dialog._stack);
        check('the first quote is centered in the space above the password prompt',
            Math.abs(y - panelBottom - (promptTop - bottom)) <= 16,
            `${show(shield())} prompt at ${promptTop}`);
        let clear = 0;
        for (let i = 0; i < 25; i++) {
            if (extension()?._quotes)
                extension()._overlays().forEach(overlay => extension()._drawNew(overlay));
            // eslint-disable-next-line no-await-in-loop
            await sleep(60);
            const seen = shield();
            clear += seen && seen.y >= panelBottom && seen.bottom <= top(dialog._clock) ? 1 : 0;
        }
        check('quotes stay between the top bar and the clock', clear === 25, `${clear}/25`);

        const {_quotes: quotes, _shield: overlay} = extension();
        const fits = (quote, textSize) => overlay.setQuote(quote,
            {language: 'english', showArabic: true, textSize, xAlign: Clutter.ActorAlign.CENTER, yAlign: 0.5});
        const long = quotes.find(quote => !fits(quote, 1) && fits(quote, 0.7));
        extension()._quotes = [long, ...quotes.filter(q => q.translation.length < 60).slice(0, 2)];
        let shown = 0;
        for (let i = 0; i < 25; i++) {
            extension()._drawNew(overlay);
            // eslint-disable-next-line no-await-in-loop
            await sleep(60);
            shown += overlay.quote === long && shield()?.bottom <= top(dialog._clock) ? 1 : 0;
        }
        check('a long ayah gets smaller text instead of being left out', long && shown > 0, shown);
        extension()._fit(overlay, long);
        await sleep(600);
        await shoot('lock-long');
        extension()._quotes = quotes;

        dialog._showPrompt();
        await sleep(1500);
        await shoot('lock-password');
        check('the quote does not cover the password prompt',
            shield()?.bottom <= top(dialog._promptBox),
            `${show(shield())} prompt at ${top(dialog._promptBox)}`);

        Main.screenShield.deactivate(false);
        check('unlocking removes the lock screen quote', await until(() => !shield()));
        check('the desktop quote is still there', await until(() => desktop()?.translation));

        settings.set_boolean('show-on-lock-screen', false);
        await lock();
        check('the lock screen quote can be turned off', !shield());
    },

    async notifications() {
        await until(() => desktop()?.translation);
        const dialog = await lock();
        const content = () => dialog._clock.visible ? dialog._clock : dialog._promptBox;
        const overlaps = [];
        const look = when => {
            if (shield() && shield().bottom > top(content()))
                overlaps.push(`${when}: ${shield().bottom} > ${top(content())}`);
        };

        const sources = [];
        for (let i = 1; i <= 12; i++) {
            const source = new MessageTray.Source({title: `App ${i}`, iconName: 'mail-unread'});
            Main.messageTray.add(source);
            source.addNotification(new MessageTray.Notification(
                {source, title: `Message ${i}`, body: 'Hello'}));
            sources.push(source);
            // eslint-disable-next-line no-await-in-loop
            await sleep(150);
            look(`${i} notifications`);
            if (i === 1)
                check('one notification leaves room for a quote', shield()?.translation);
            if (i === 4)
                // eslint-disable-next-line no-await-in-loop
                await shoot('lock-4-notifications');
        }
        check('the notifications are on the lock screen',
            dialog._notificationsBox.visible && dialog._notificationsBox.height > 100);
        await sleep(600);
        await shoot('lock-12-notifications');

        dialog._showPrompt();
        await sleep(1000);
        look('password prompt');
        await shoot('lock-12-notifications-password');
        check('the quote never covers the clock or the password prompt', !overlaps.length,
            overlaps.join(', '));

        sources.forEach(source => source.destroy());
        check('a quote is shown when the notifications are gone',
            await until(() => shield()?.translation && shield().bottom <= top(content())));
    },

    async menu(settings) {
        await until(() => desktop()?.translation);
        const indicator = Main.panel.statusArea[UUID];
        check('there is an icon in the panel', indicator?.container.mapped && indicator.width > 0);
        if (!indicator)
            return;

        const items = indicator.menu._getMenuItems().filter(item => item.label?.text);
        check('the menu has the three items', show(items.map(item => item.label.text)) ===
            show(['Next Quote', 'Copy Quote', 'Settings']),
        show(items.map(item => item.label.text)));
        const [next, copy, openSettings] = items;

        await click(indicator);
        await sleep(600);
        await shoot('menu');
        check('the menu shows the quote that is on the desktop', sameQuote(inMenu(), desktop()),
            `${show(inMenu())} and ${show(desktop())}`);
        // The panel can be at the bottom, for example with Dash to Panel.
        const panelAtTop = top(indicator) < global.screen_height / 2;
        check('the items are next to the icon, and the quote is behind them', panelAtTop
            ? inMenu()?.y >= top(openSettings) + openSettings.height
            : inMenu()?.bottom <= top(next), show(inMenu()));
        const right = actor => actor.get_transformed_position()[0] + actor.width;
        for (const [item, name] of [[next, 'media-skip-forward'], [copy, 'edit-copy'],
            [openSettings, 'preferences-system']]) {
            const icon = item.get_children().find(
                child => child.icon_name === `${name}-symbolic`);
            check(`${item.label.text} has its icon at the right edge of the menu`,
                icon?.width > 0 &&
                icon.get_transformed_position()[0] >= right(item.label) &&
                right(icon) <= right(item) && right(icon) > right(item) - 16,
                icon ? `ends at ${right(icon)}, item ends at ${right(item)}` : 'no icon');
        }

        // With only two quotes to pick from, a repeat would show up quickly.
        const {_quotes: quotes} = extension();
        // They differ in length, and the mouse stays where it is, like with quick clicks.
        const byLength = quotes.toSorted((a, b) => a.translation.length - b.translation.length);
        extension()._quotes = [byLength.at(0), byLength.at(-1)];
        extension()._drawNew(extension()._desktop);
        await sleep(150);
        await pointAt(next);
        let changes = 0;
        for (let i = 0; i < 8; i++) {
            const before = desktop()?.reference;
            // eslint-disable-next-line no-await-in-loop
            await press();
            // eslint-disable-next-line no-await-in-loop
            changes += await until(() => desktop() && desktop().reference !== before &&
                sameQuote(inMenu(), desktop())) ? 1 : 0;
        }
        check('Next Quote always shows a different quote, in the menu and on the desktop',
            changes === 8, `${changes}/8`);
        check('and keeps the menu open to read it', indicator.menu.isOpen);
        extension()._quotes = quotes;

        const source = id => GLib.MainContext.default().find_source_by_id(id);
        source(extension()._timer).set_ready_time(GLib.get_monotonic_time() + 5e6);
        await click(next);
        const due = (source(extension()._timer).get_ready_time() - GLib.get_monotonic_time()) / 1e6;
        check('Next Quote gives the new quote its full time', due > 1700, due);
        await sleep(1000);

        await click(copy);
        const copied = await readClipboard();
        const {arabic, translation, reference} = desktop();
        check('Copy Quote copies what is on the desktop',
            copied === `${arabic}\n\n${translation}\n\n${reference}`, copied);
        check('and closes the menu', !indicator.menu.isOpen);

        indicator.menu.open();
        settings.set_boolean('show-arabic', false);
        check('without the Arabic text, the menu leaves it out too',
            await until(() => inMenu() && inMenu().arabic === null), show(inMenu()));
        settings.set_boolean('show-arabic', true);
        settings.set_string('language', 'indonesian');
        check('the menu follows the language',
            await until(() => /^QS\. /.test(inMenu()?.reference) && sameQuote(inMenu(), desktop())),
            show(inMenu()));
        settings.set_string('language', 'english');
        await until(() => /^[A-Z].* \d+:\d+$/.test(inMenu()?.reference));

        source(extension()._timer).set_ready_time(0);
        const old = inMenu()?.reference;
        check('the menu changes together with the desktop when the time comes',
            await until(() => inMenu() && inMenu().reference !== old && sameQuote(inMenu(), desktop())),
            `${show(inMenu())} and ${show(desktop())}`);

        settings.set_boolean('show-on-desktop', false);
        await until(() => !desktop());
        check('with no quote on the desktop, the menu still has one', inMenu()?.translation);
        await sleep(600);
        await shoot('menu-desktop-hidden');
        const last = inMenu()?.reference;
        await click(next);
        check('and Next Quote changes it',
            await until(() => inMenu() && inMenu().reference !== last), show(inMenu()));
        const alone = inMenu();
        await click(copy);
        check('and Copy Quote copies it', await readClipboard() ===
            `${alone?.arabic}\n\n${alone?.translation}\n\n${alone?.reference}`);
        settings.set_boolean('show-on-desktop', true);
        await until(() => desktop()?.translation);
        indicator.menu.open();
        check('the menu follows the desktop again when that is back',
            await until(() => sameQuote(inMenu(), desktop())),
            `${show(inMenu())} and ${show(desktop())}`);

        indicator.menu.open();
        await lock();
        check('the icon and its menu are not on the lock screen',
            !indicator.container.visible && !indicator.menu.isOpen);
        await shoot('lock-panel');
        Main.screenShield.deactivate(false);
        check('the icon comes back after unlocking', await until(() => indicator.container.mapped));

        Main.extensionManager.disableExtension(UUID);
        check('disabling the extension removes the icon',
            await until(() => !Main.panel.statusArea[UUID]));
    },

    // The longest ayah of the Quran, in a menu that has to stay on the screen.
    async 'menu-long'(settings) {
        await until(() => desktop()?.translation);
        settings.set_boolean('show-on-desktop', false);
        settings.set_string('collection', 'whole-quran');
        await until(() => extension()._quotes.length === 6236);
        const indicator = Main.panel.statusArea[UUID];
        const {menu} = indicator;
        const showAyah = async (surah, ayah) => {
            extension()._quotes = all.filter(quote => quote.surah === surah && quote.ayah === ayah);
            extension()._redrawAll();
            await until(() => inMenu()?.reference.endsWith(` ${surah}:${ayah}`));
            await sleep(600);
        };
        const {_quotes: all} = extension();
        await click(indicator);
        const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
        const box = actor => {
            const [x, y] = actor.get_transformed_position();
            return {x, y, right: x + actor.width, bottom: y + actor.height};
        };

        await showAyah(2, 282);
        await shoot('menu-long');
        check('the menu stays on the screen with the longest ayah', inside(box(menu.actor), area),
            show(box(menu.actor)));
        const items = menu._getMenuItems().filter(item => item.label?.text);
        check('and its items stay visible',
            items.every(item => item.height > 20 && inside(box(item), area)));
        const view = find(menu.actor, 'quran-quotes-menu');
        const label = id => box(find(view, `quran-quotes-${id}`));
        const hidden = () => label('reference').bottom - box(view).bottom;
        check('the end of the ayah is out of sight at first', view && hidden() > 0);
        if (!view)
            return;
        await pointAt(view);
        for (let i = 0; i < 100 && hidden() > 0; i++) {
            mouse.notify_discrete_scroll(GLib.get_monotonic_time(),
                Clutter.ScrollDirection.DOWN, Clutter.ScrollSource.WHEEL);
            // eslint-disable-next-line no-await-in-loop
            await sleep(30);
        }
        await sleep(300);
        check('the mouse wheel scrolls to the end of it', hidden() <= 0, hidden());
        await shoot('menu-long-scrolled');

        await showAyah(2, 255);
        check('the next quote starts at its beginning', label('arabic').y >= box(view).y,
            `${show(label('arabic'))} in ${show(box(view))}`);
        await shoot('menu-throne-verse');
        await showAyah(94, 5);
        await shoot('menu-short');
        check('a short ayah needs no scrolling', hidden() <= 0, hidden());
    },

    // GNOME does not disable extensions when it shuts down. It destroys the panel, and the work
    // area can still change after that. The errors would be in the log, see test-shell.sh.
    async shutdown() {
        await until(() => desktop()?.translation);
        Main.panel.statusArea[UUID].destroy();
        global.display.emit('workareas-changed');
        await sleep(300);
        check('the panel is gone', !Main.panel.statusArea[UUID]);
    },

    async timer(settings) {
        settings.set_int('interval-minutes', 3);
        await until(() => desktop()?.translation);
        const before = desktop()?.arabic;

        // Check when the real timer is due, then make it due now instead of waiting.
        const source = GLib.MainContext.default().find_source_by_id(extension()._timer);
        const due = (source.get_ready_time() - GLib.get_monotonic_time()) / 1e6;
        check('the next quote is due after the chosen interval', due > 170 && due <= 181, due);
        check('the quote stays put before that', before && desktop().arabic === before);
        source.set_ready_time(0);
        check('the quote changes when the time comes',
            before && await until(() => desktop() && desktop().arabic !== before));
        const next = (source.get_ready_time() - GLib.get_monotonic_time()) / 1e6;
        check('and the timer starts over', next > 170 && next <= 181, next);
    },

    async collection(settings) {
        const [, bytes] = GLib.file_get_contents(
            `${GLib.getenv('QQ_ROOT')}/extension/data/selected.txt`);
        const selected = new TextDecoder().decode(bytes).replace(/#.*/g, '').match(/\d+:\d+/g);
        const isSelected = () => selected.includes(desktop()?.reference.match(/\d+/g).join(':'));
        const draw = async () => {
            let count = 0;
            for (let i = 0; i < 25; i++) {
                extension()._drawNew(extension()._desktop);
                // eslint-disable-next-line no-await-in-loop
                await sleep(20);
                // eslint-disable-next-line no-await-in-loop
                await until(desktop);
                count += isSelected() ? 1 : 0;
            }
            return count;
        };

        await until(() => desktop()?.translation);
        const byDefault = await draw();
        check('quotes come from the selected list by default', byDefault === 25, `${byDefault}/25`);

        const before = desktop().reference;
        settings.set_string('collection', 'whole-quran');
        await sleep(1000);
        check('switching to the whole Quran keeps the current ayah', desktop().reference === before);
        const whole = await draw();
        check('the whole Quran goes beyond the selected list', whole < 25, `${whole}/25`);

        await until(() => {
            extension()._drawNew(extension()._desktop);
            return !isSelected();
        });
        settings.set_string('collection', 'selected');
        check('switching back replaces an ayah that is not on the list',
            await until(isSelected), show(desktop()));
    },

    async prefs() {
        await until(() => Main.panel.statusArea[UUID]);
        Main.panel.statusArea[UUID].menu._getMenuItems()
            .find(item => item.label?.text === 'Settings')?.emit('activate', null);
        check('Settings in the menu opens the settings window',
            await until(() => global.get_window_actors().some(
                a => a.meta_window.title === 'Quran Quotes'), 10000));
        await sleep(2000);
        await shoot('prefs');
    },
};

export default class Driver extends Extension {
    enable() {
        if (this._started)
            return;
        this._started = true;
        this._run().catch(e => check('scenario ran to the end', false, `${e.message}\n${e.stack}`))
            .finally(() => {
                GLib.file_set_contents(`${OUT}/result.txt`, `${lines.join('\n')}\n`);
                global.context.terminate();
            });
    }

    disable() {}

    async _run() {
        if (Main.layoutManager._startingUp)
            await new Promise(resolve => Main.layoutManager.connect('startup-complete', resolve));
        Main.overview.hide();
        await until(() => Main.extensionManager.lookup(UUID)?.stateObj);
        await scenarios[GLib.getenv('QQ_SCENARIO')](extension().getSettings());
    }
}
