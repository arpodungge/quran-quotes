# Quran Quotes

A GNOME Shell extension that shows a random ayah from the Quran on the desktop and the
lock screen, with a translation in English, Indonesian, Malay, French, Turkish, Bengali or Urdu. It works
offline.

Works on GNOME 48, 49, 50 and 51.

## Install

    ./install.sh

Then log out and back in.

![A quote on the desktop, and the menu](screenshots/desktop.png)

## Menu

The book icon in the panel has a menu with the quote that is on the desktop. If the desktop quote
is turned off, the menu has one of its own. A long ayah scrolls.

From the menu you can show the next quote, copy the quote and open the settings. The menu stays
open when you go to the next quote. The quote is above the menu items if your panel is at the
bottom of the screen, and below them if it is at the top.

## Settings

Open them from the menu, from the Extensions app, or with:

    gnome-extensions prefs quran-quotes@local

You can choose the translation, pick from the selected ayat or the whole Quran, turn the
Arabic text off, and set how often the quote changes, the text size and the position on the
desktop. The desktop and lock screen can be turned off separately.

A long ayah gets smaller text if it needs that to fit, down to 70% of the size you chose. If
it still does not fit, a shorter one is shown. This happens mostly on the lock screen, where
the space above the clock is small. On a very low screen there may be no room at all: on GNOME 51,
a 1080p screen at 200% scaling shows no quote on the lock screen.

A number like `[96]` in an Indonesian or Bengali ayah, and in English in the store version, is a
footnote mark. It is part of the
published text, which may not be changed. The footnotes are in `indonesian_affairs.xml` and
`bengali_rwwad.xml`, in `extension/data`.

## The selected ayat

The list is in `extension/data/selected.txt`, by theme. It holds ayat that make sense when
read on their own. To change it, add or remove references, then install again.

`selected-ayat.md` has the full text of the list, for reviewing. To update it:

    gjs -m tools/list-selected.js > selected-ayat.md

## Remove

    ./install.sh remove

## The version for extensions.gnome.org

    tools/build-store.sh

This makes `build/quran-quotes@arpodungge.github.io.zip`, to upload at
[extensions.gnome.org/upload](https://extensions.gnome.org/upload/). It has only English and
Indonesian, because the site takes at most 5 MB and wants texts that may clearly be
republished. The code is the same. What differs is in `store`: the ID and description, the list
of languages, and QuranEnc's edition of the English text.

It has its own ID, so it can be installed next to this version. Turn on only one of them, or you
get two quotes.

## Tests

    gjs -m tests/test-quotes.js    # choosing and reading quotes
    tests/test-install.sh          # the installer, in a temporary folder
    tests/test-shell.sh            # the real screens, on your GNOME version
    tests/test-versions.sh         # the same on GNOME 48, 49 and 50, in podman containers
    tests/test-store.sh            # builds the store version and checks the site's rules

Put `QQ_EXTENSION=build/store` in front of the others to test the store version.

The screen tests run apart from your own session and save screenshots. `QQ_SIZE=1366x768`
tries another screen size. They draw on the CPU on purpose: many test shells on the graphics
card at once can hang it, and your desktop with it.

`test-versions.sh` builds an image of about 1.2 GB for each version the first time, named
`localhost/quran-quotes-test:gnome48` and so on. It never removes them.

## Sources

- Quran text: [Tanzil Project](https://tanzil.net), Uthmani text, version 1.1, CC BY 3.0.
  The text must not be changed.
- From [Tanzil](https://tanzil.net/trans/), for non-commercial use only:
  - English: Saheeh International (`en.sahih`)
  - Malay: Abdullah Muhammad Basmeih (`ms.basmeih`)
  - French: Muhammad Hamidullah (`fr.hamidullah`)
  - Urdu: Fateh Muhammad Jalandhry (`ur.jalandhry`)
- From [QuranEnc.com](https://quranenc.com):
  - Indonesian: Indonesian Ministry of Religious Affairs (`indonesian_affairs`, version 1.0.1)
  - Turkish: Ali Özek and others (`turkish_shahin`, version 1.0.1)
  - Bengali: Rowwad Translation Center (`bengali_rwwad`, version 1.1.4)
  - English, in the store version: Saheeh International (`english_saheeh`, version 1.1.2)

QuranEnc allows republishing if the text is not changed, the publisher, QuranEnc.com and the
version number are named, and the text is kept up to date. To update one, download its XML file
from `https://quranenc.com/en/browse/` followed by the name above, save it in `extension/data`,
and change the version number here, in `extension/languages.js`, in `store/languages.js` and in
`store/data/LICENSES.txt`. That last file goes into the store version, with these terms.

## Licence

The code is under the GNU General Public License, version 2 or later: see `LICENSE`. The Quran
text and the translations are not part of that. They stay under the terms of their publishers,
described above.
