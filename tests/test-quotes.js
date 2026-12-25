// Run with: gjs -m tests/test-quotes.js
import Gio from 'gi://Gio';
import System from 'system';

import {
    LANGUAGES, formatQuote, formatReference, loadQuotes, parseArabic, parseQuranEnc,
    parseSelection, parseTanzil, pickFitting, pickQuote,
} from '../extension/quotes.js';

const dataDir = Gio.File.new_for_uri(import.meta.url)
    .get_parent().get_parent().resolve_relative_path('extension/data');

let failures = 0;
async function test(name, fn) {
    try {
        await fn();
        print(`ok   ${name}`);
    } catch (e) {
        failures++;
        print(`FAIL ${name}\n     ${e.message}`);
    }
}
function equal(actual, expected) {
    const [a, b] = [JSON.stringify(actual), JSON.stringify(expected)];
    if (a !== b)
        throw new Error(`expected ${b}, got ${a}`);
}

const quote = (length, ayah = 1) =>
    ({surah: 1, ayah, arabic: 'x', translation: 'y'.repeat(length)});

await test('Arabic parser keeps the bismillah out of the first ayah', () => {
    const xml = '<sura index="2" name="n">\n<aya index="1" text="A" bismillah="B" />\n' +
        '<aya index="2" text="C" />\n</sura>\n<sura index="3" name="m"><aya index="1" text="D" /></sura>';
    equal(parseArabic(xml), [
        {surah: 2, ayah: 1, arabic: 'A'},
        {surah: 2, ayah: 2, arabic: 'C'},
        {surah: 3, ayah: 1, arabic: 'D'},
    ]);
});

await test('Tanzil parser skips comments and blank lines', () => {
    equal([...parseTanzil('1|1|Hello | there\r\n\n# note\n1|2|Bye')],
        [['1:1', 'Hello | there'], ['1:2', 'Bye']]);
});

await test('QuranEnc parser keeps the text as published, with its footnote marks', () => {
    const aya = (number, text, note = '') => `<aya number="${number}">\r\n<translation><![CDATA[${text}]]>` +
        `</translation>\r\n<footnotes>${note}</footnotes>\r\n</aya>\r\n`;
    const xml = `<sura number="1">\n${aya(1, 'One [really] (1).')}${aya(2, 'Two.[1]', '<![CDATA[[1] Note]]>')}</sura>\n` +
        `<sura number="2">\n${aya(1, 'Three')}</sura>`;
    equal([...parseQuranEnc(xml)],
        [['1:1', 'One [really] (1).'], ['1:2', 'Two.[1]'], ['2:1', 'Three']]);
});

for (const language of Object.keys(LANGUAGES)) {
    // eslint-disable-next-line no-await-in-loop
    await test(`${language}: every one of the 6236 ayat has Arabic and a translation`, async () => {
        const quotes = await loadQuotes(dataDir, language, 'whole-quran');
        equal(quotes.length, 6236);
        equal(quotes.filter(q => !q.arabic || !q.translation), []);
        equal(new Set(quotes.map(q => q.surah)).size, 114);
    });
}

await test('each language loads its own translation of the same ayah', async () => {
    const find = async language =>
        (await loadQuotes(dataDir, language, 'whole-quran')).find(q => q.surah === 94 && q.ayah === 6);
    equal((await find('english')).translation, 'Indeed, with hardship [will be] ease.');
    equal((await find('indonesian')).translation, 'sesungguhnya bersama kesulitan ada kemudahan.');
    equal((await find('malay')).translation,
        '(Sekali lagi ditegaskan): bahawa sesungguhnya tiap-tiap kesukaran disertai kemudahan.');
    equal((await find('french')).translation, 'A côté de la difficulté est, certes, une facilité!');
    equal((await find('turkish')).translation, 'Gerçekten, zorlukla beraber bir kolaylık daha vardır.');
    equal((await find('bengali')).translation.normalize('NFC'),
        'নিশ্চয় কষ্টের সাথেই রয়েছে সহজতা ও প্রশস্ততা (স্বস্তি)।'.normalize('NFC'));
    equal((await find('urdu')).translation, '(اور) بے شک مشکل کے ساتھ آسانی ہے');
    equal((await find('english')).arabic.normalize('NFC'), 'إِنَّ مَعَ ٱلْعُسْرِ يُسْرًا'.normalize('NFC'));
});

await test('selection parser reads references and skips comments', () => {
    equal(parseSelection('# Theme 9:9\n2:255 94:6\n\n1:5 # see 3:3\n'), ['2:255', '94:6', '1:5']);
});

const selection = parseSelection(new TextDecoder().decode(
    dataDir.get_child('selected.txt').load_contents(null)[1]));

await test('the selected list has no duplicates', () => {
    equal(selection.length > 100, true);
    equal(selection.filter((key, i) => selection.indexOf(key) !== i), []);
});

for (const language of Object.keys(LANGUAGES)) {
    // eslint-disable-next-line no-await-in-loop
    await test(`${language}: the selected collection is exactly the selected list`, async () => {
        const quotes = await loadQuotes(dataDir, language, 'selected');
        equal(quotes.map(q => `${q.surah}:${q.ayah}`).sort(), [...selection].sort());
    });
}

await test('pickQuote can return the first and the last eligible quote', () => {
    const quotes = [quote(5, 1), quote(5, 2), quote(5, 3)];
    equal(pickQuote(quotes, 10, () => 0).ayah, 1);
    equal(pickQuote(quotes, 10, () => 0.9999).ayah, 3);
});

await test('pickQuote never returns a quote over the length limit', () => {
    const quotes = [quote(50, 1), quote(5, 2), quote(50, 3)];
    for (const r of [0, 0.5, 0.9999])
        equal(pickQuote(quotes, 10, () => r).ayah, 2);
});

await test('pickQuote returns null when nothing is short enough', () => {
    equal(pickQuote([quote(50)], 10), null);
});

await test('pickFitting moves to shorter quotes until one fits', () => {
    const quotes = [quote(500, 1), quote(40, 2)];
    equal(pickFitting(quotes, q => q.translation.length < 100, () => 0).ayah, 2);
});

await test('pickFitting can return any quote that fits, however long or short', () => {
    for (const length of [1, 5000])
        equal(pickFitting([quote(length)], () => true)?.translation.length, length);
});

await test('pickFitting returns null when no quote fits', () => {
    equal(pickFitting([quote(5)], () => false), null);
});

await test('references follow the convention of each language', () => {
    equal(formatReference(2, 255, 'english'), 'Al-Baqara 2:255');
    equal(formatReference(2, 255, 'indonesian'), 'QS. Al-Baqarah [2]: 255');
    equal(formatReference(114, 1, 'indonesian'), 'QS. An-Nas [114]: 1');
    equal(formatReference(2, 255, 'malay'), 'Surah Al-Baqarah 2:255');
    equal(formatReference(114, 1, 'malay'), 'Surah An-Nas 114:1');
    equal(formatReference(2, 255, 'french'), 'Sourate Al-Baqara, 2:255');
    equal(formatReference(114, 1, 'french'), 'Sourate An-Nas, 114:1');
    equal(formatReference(2, 255, 'turkish'), 'Bakara, 2/255');
    equal(formatReference(114, 1, 'turkish'), 'Nas, 114/1');
    equal(formatReference(2, 255, 'bengali'), 'সূরা আল-বাকারা ২:২৫৫');
    equal(formatReference(114, 1, 'bengali'), 'সূরা আন-নাস ১১৪:১');
    equal(formatReference(2, 255, 'urdu'), 'سورہ البقرہ 2:255');
    equal(formatReference(114, 1, 'urdu'), 'سورہ الناس 114:1');
});

await test('a copied quote has the Arabic, the translation and the reference', () => {
    const copied = {surah: 94, ayah: 6, arabic: 'ARABIC', translation: 'Translation.'};
    equal(formatQuote(copied, {language: 'indonesian', showArabic: true}),
        'ARABIC\n\nTranslation.\n\nQS. Asy-Syarh [94]: 6');
    equal(formatQuote(copied, {language: 'english', showArabic: false}),
        'Translation.\n\nAsh-Sharh 94:6');
});

await test('the settings know the same languages', () => {
    const [, schema] = dataDir.resolve_relative_path(
        '../schemas/org.gnome.shell.extensions.quran-quotes.gschema.xml').load_contents(null);
    const [languages] = new TextDecoder().decode(schema).match(/<enum id="[^"]*language">[^]*?<\/enum>/);
    equal([...languages.matchAll(/nick="([^"]+)"/g)].map(([, nick]) => nick), Object.keys(LANGUAGES));
});

await test('every surah has a name in every language', () => {
    for (const {surahNames} of Object.values(LANGUAGES)) {
        equal(surahNames.length, 114);
        equal(new Set(surahNames).size, 114);
    }
});

print(failures ? `${failures} failed` : 'all passed');
System.exit(failures ? 1 : 0);
