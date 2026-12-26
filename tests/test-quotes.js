// Run with: gjs -m tests/test-quotes.js
// QQ_EXTENSION=build/store tests another copy of the extension, by its folder in this project.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

const extensionDir = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent()
    .resolve_relative_path(GLib.getenv('QQ_EXTENSION') ?? 'extension');
const dataDir = extensionDir.get_child('data');
const load = name => import(extensionDir.get_child(name).get_uri());

const {LANGUAGES} = await load('languages.js');
const {parseArabic, parseQuranEnc, parseSelection} = await load('parsers.js');
const {formatQuote, formatReference, loadQuotes, pickFitting, pickQuote} = await load('quotes.js');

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

if (extensionDir.get_child('tanzil.js').query_exists(null)) {
    const {parseTanzil} = await load('tanzil.js');
    await test('Tanzil parser skips comments and blank lines', () => {
        equal([...parseTanzil('1|1|Hello | there\r\n\n# note\n1|2|Bye')],
            [['1:1', 'Hello | there'], ['1:2', 'Bye']]);
    });
}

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

const easeAfterHardship = {
    english: 'Indeed, with hardship [will be] ease.',
    indonesian: 'sesungguhnya bersama kesulitan ada kemudahan.',
    malay: '(Sekali lagi ditegaskan): bahawa sesungguhnya tiap-tiap kesukaran disertai kemudahan.',
    french: 'A côté de la difficulté est, certes, une facilité!',
    turkish: 'Gerçekten, zorlukla beraber bir kolaylık daha vardır.',
    bengali: 'নিশ্চয় কষ্টের সাথেই রয়েছে সহজতা ও প্রশস্ততা (স্বস্তি)।',
    urdu: '(اور) بے شک مشکل کے ساتھ آسانی ہے',
};
for (const language of Object.keys(LANGUAGES)) {
    // eslint-disable-next-line no-await-in-loop
    await test(`${language}: 94:6 has the right Arabic and translation`, async () => {
        const quotes = await loadQuotes(dataDir, language, 'whole-quran');
        const {arabic, translation} = quotes.find(q => q.surah === 94 && q.ayah === 6);
        equal(translation.normalize('NFC'), easeAfterHardship[language].normalize('NFC'));
        equal(arabic.normalize('NFC'), 'إِنَّ مَعَ ٱلْعُسْرِ يُسْرًا'.normalize('NFC'));
    });
}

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

const references = {
    english: ['Al-Baqara 2:255', 'An-Naas 114:1'],
    indonesian: ['QS. Al-Baqarah [2]: 255', 'QS. An-Nas [114]: 1'],
    malay: ['Surah Al-Baqarah 2:255', 'Surah An-Nas 114:1'],
    french: ['Sourate Al-Baqara, 2:255', 'Sourate An-Nas, 114:1'],
    turkish: ['Bakara, 2/255', 'Nas, 114/1'],
    bengali: ['সূরা আল-বাকারা ২:২৫৫', 'সূরা আন-নাস ১১৪:১'],
    urdu: ['سورہ البقرہ 2:255', 'سورہ الناس 114:1'],
};
for (const language of Object.keys(LANGUAGES)) {
    // eslint-disable-next-line no-await-in-loop
    await test(`${language}: references follow the convention of the language`, () => {
        equal([formatReference(2, 255, language), formatReference(114, 1, language)],
            references[language]);
    });
}

await test('a copied quote has the Arabic, the translation and the reference', () => {
    const copied = {surah: 94, ayah: 6, arabic: 'ARABIC', translation: 'Translation.'};
    equal(formatQuote(copied, {language: 'indonesian', showArabic: true}),
        'ARABIC\n\nTranslation.\n\nQS. Asy-Syarh [94]: 6');
    equal(formatQuote(copied, {language: 'english', showArabic: false}),
        'Translation.\n\nAsh-Sharh 94:6');
});

await test('the settings know the same languages', () => {
    const [, schema] = extensionDir.resolve_relative_path(
        'schemas/org.gnome.shell.extensions.quran-quotes.gschema.xml').load_contents(null);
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
