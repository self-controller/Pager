# Design: a reading room in black and white

Pager is a personal reading environment: a library that is a folder, and chapters you either
scroll and turn like the pages of a book (the default Scroll layout) or read in pages. The palette is black and white with neutral greys between, plus one ink blue for
everything you can act on; the dark theme is a soft near-black, not pure black. Type is Spectral
for everything that is read or titled, and the system sans for controls. The layout measurements
(a 232px left nav, a 728px reading measure, 72px bars) began as a study of Substack's web reader and were kept; the look, the name and every colour are Pager's own.

Tokens live in `src/styles/tokens.css` (runtime CSS variables, light and dark). Tailwind utilities are
mapped onto them in `src/styles/globals.css`. Reading typography, pages and the title page are in
`src/styles/prose.css`.

## Palette

Black and white, neutral greys (no warm or sepia tints), and one blue. The blue marks only what you can
act on or where you are: buttons, links, the focus ring, progress fills, the reading-progress line,
the selection tint and the open highlight. Everything else is grey.

The focus ring is for a keyboard: it shows on the computer when you move with the Tab key. There is
none in the iPhone app or on a touch screen, where a tap on a field or a ✕ would draw it (WebKit
counts a focused field, and anything script focuses, as keyboard focus). `globals.css` redefines
Tailwind's `focus-visible:` variant for this, so a new field needs nothing more than that variant.

| Token | Light | Dark (soft) | Used for |
|---|---|---|---|
| `--bg-primary` | `#ffffff` | `#121212` | the page |
| `--bg-primary-hover` | `#f5f5f5` | `#1a1a1a` | rows under the pointer |
| `--bg-secondary` / `--bg-tertiary` / `--bg-quaternary` | `#ebebeb` / `#dbdbdb` / `#bdbdbd` | `#242424` / `#303030` / `#4a4a4a` | buttons, progress tracks, folder cards, dashed borders, the blockquote rule |
| `--bg-elevated` | `#ffffff` (set apart by the `.elevation` ring and shadow) | `#1e1e1e` | dialogs, popovers, context menus |
| `--fg-primary` | `#111111` | `#e5e5e5` | text |
| `--fg-secondary` | `#616161` | `#a3a3a3` | meta, inactive nav |
| `--fg-tertiary` | `#858585` | `#737373` | placeholders, hints, hairline icons |
| `--accent` / `--accent-hover` | `#1d4ed8` / `#1e40af` | `#60a5fa` / `#93c5fd` | primary buttons, links, progress fills, the reading-progress line, the focus ring |
| `--accent-bg` | `rgb(29 78 216 / .16)` | `rgb(96 165 250 / .24)` | text selection, search marks, drop zones |
| `--on-accent` | `#ffffff` | `#121212` (the light blue needs dark text) | text on the accent |
| `--detail` | `rgb(0 0 0 / .12)` | `rgb(255 255 255 / .12)` | hairlines |
| `--modal-scrim` | `rgb(0 0 0 / .4)` | `rgb(0 0 0 / .6)` | behind desktop dialogs |
| `--sheet-scrim` | `rgb(0 0 0 / .15)` | `rgb(0 0 0 / .3)` | behind a content-sized phone sheet: light, so the page it acts on still reads |
| `--sheet-scrim-tall` | `rgb(0 0 0 / .2)` | `rgb(0 0 0 / .35)` | behind a tall phone sheet (Contents, Tools) |
| `--tooltip-bg` / `--tooltip-fg` | `#111111` / `#ffffff` | `#e5e5e5` / `#121212` | toasts, the selection menu (the page inverted) |
| `--tooltip-accent` | `#60a5fa` | `#1d4ed8` | the accent on a tooltip surface (toast actions) |
| `--error` | `#b91c1c` | `#f87171` | errors, danger buttons |
| highlights | yellow, green, blue, pink, purple at 24–40 % | the same, 24–28 % | the CSS Custom Highlight API, `prose.css` |
| `--hl-active` | `rgb(29 78 216 / .26)` | `rgb(96 165 250 / .3)` | the highlight open in the popover |

Contrast (WCAG): on white, text 18.9:1, secondary 6.2:1 (5.2:1 on `--bg-secondary`), tertiary 3.7:1,
accent links 6.7:1, white on the accent 6.7:1, error 6.5:1. On `#121212`: text 14.9:1, secondary
7.4:1 (6.2:1 on `--bg-secondary`), tertiary 4.0:1, accent links 7.4:1, `#121212` on the accent 7.4:1,
error 6.8:1. Text on every highlight is 12:1 or better in light and 8.6:1 or better in dark. There is
no paper grain or texture: the page is flat.

## Type

| Variable | Value | Where |
|---|---|---|
| `--font-spectral` | Spectral (bundled via `@fontsource`), Georgia | reading text, titles, book names, the wordmark |
| `--font-title` | = Spectral | the title page, chapter headings, dialog titles |
| `--font-ui` / `--font-meta` | system sans | controls, breadcrumbs, meta lines, "p. 4 of 17" |
| body size | 19px, 17px under 768px, plus the reader's offset (−3 … +9), never below 16px; Reading settings shows the size the text really has, and "Smaller" stops at the floor | `--font-size-body`, `reader/textSize.ts` |

## Layout

| Element | Measurement | Where |
|---|---|---|
| Left nav | 232px fixed, 80px icon rail between 768 and 1023px, hidden under 768px; wordmark "Pager" at the top (no logo) | `components/shell/SideNav.tsx` |
| Mobile bar | below 768px in a browser, a floating pill of frosted glass with five items and a bubble that slides to the current one; in the iPhone app, the system Liquid Glass tab bar instead. Both hide with the reader's chrome and under an open sheet or tray: gone in 70 ms, back in the last 90 ms of the bars' return ("Chrome", below) | `shell/BottomTabBar.tsx`, `.glass-tab-bar`, `ios/Sources/Pager/TabsController.swift` |
| Library column | 1040px (`--size-library`) inside 20px gutters. Under 768px no column gutter: every content edge (header title, toolbar, breadcrumbs, row thumbnails, card covers, search results, section headings) sits 16px from the screen edge | `shell/Page.tsx` `WideColumn` |
| Toolbar | search bar (always), view toggle (compact / detailed), sort | `library/LibraryToolbar.tsx` |
| Compact row | 40px: 20×28 cover, title, author, 96px progress bar + label, date, `⋯` | `library/items.tsx` |
| Detailed card | `minmax(150px, 1fr)` grid: full-width 5:7 cover, title (2 lines), author, progress bar; `⋯` at the card's top right, 8px in | `library/items.tsx` |
| Context menu | 220px min, fixed at the pointer, clamped to the viewport; it grows from the pointer, and Esc or a press outside lets it shrink away ("Popovers", below) | `ui/ContextMenu.tsx` |
| Reading settings | a popup under the Aa button on every screen, 300px wide. From 768px in a browser its right edge is the button's and it grows from that corner. On phones (`useIsPhone`) it is `min(300px, 100vw − 16px)` wide, ends 8px from the screen's edge, grows from the button's centre and scrolls inside if the screen is short. Not modal: the page behind stays live and scrolls, the tab bar stays, and the bars hold as they are while it is open, so it never loses its button. Closes on a tap outside (which does nothing else; a touch that becomes a scroll doesn't close it), a tap on its button or Esc | `ui/Popover.tsx`, `.settings-pop`, `ReaderTopBar.tsx` |
| Sheet | phones only (below 768px, and always in the iPhone app): every menu, panel and dialog (Contents, Tools, the library's menus, every dialog but a full-window view) rises from the bottom edge over the tab bar; Reading settings alone is a popup under its button (below). Full width, `--radius-lg` top corners, `bg-elevated` on a light scrim (`--sheet-scrim`, `--sheet-scrim-tall` behind a tall one); a 36×5 grip in a 28px band, then a title row with ✕ (none for Tools): 48px, taller when a 13px/18px grey subtitle sits under the title, and with room for one action before ✕. 92dvh tall for Contents and Tools, as tall as its content otherwise (92dvh at most); only its body scrolls. In on a spring, 440ms (480ms tall); out 230ms after a tap (300ms tall), 250ms after a drag ("Sheets", below). Closes with a swipe down on the grip or title row (past 30% of its height, or a flick), ✕, Esc or a tap on the scrim | `ui/Sheet.tsx`, `ui/sheetDrag.ts`, `.sheet` |
| Tray | the sheet for what you watch take effect (a highlight's editor on phones): not modal, no scrim and no title row (the grip only), at most 46dvh tall, `z-index` 45 (over the bars and popovers, under the toast). The page behind stays live and scrolls; the tab bar still hides. Closes with a tap anywhere outside it (which does nothing else), a tap on its own button, Esc or a swipe down on the grip; scrolling the page does not close it. As it opens the tray itself takes focus, never a field in it (the keyboard stays down) | `ui/Sheet.tsx` `modal={false}`, `ui/Popover.tsx` `tray`, `.sheet[data-tray]` |
| Highlight colours | five swatches (yellow, green, blue, pink, purple): each a 36px round target around a 28px dot in the colour's `--hl-*-line`, 8px between targets. The highlight's colour has a white check and a 2px `--fg-primary` ring 2px off the dot. A tap on another colour recolours (and becomes the last-used colour); a tap on the checked one removes the highlight, with the Undo toast, and its name says so ("green: remove highlight") | `reader/AnnotationPopover.tsx` `ColorSwatches` |
| Highlight editor | opens on a tap on painted text. From 768px: a 320px floating card at the tap (the swatches and a trash button, the fuzzy-anchor notice, the note or "Add a note" with its editor in place, the tags). On phones (`useIsPhone`): a tray, colours first, then a row of equal 56px tiles on `--bg-secondary`, each an icon over a 12px label: Note, Copy (the quoted words, with a "Copied" toast), Share (only where `navigator.share` exists) and Delete (in `--error`); then the fuzzy-anchor notice, the note's text (a tap edits it) and the tags; it scrolls inside when a long note needs it. In the Scroll layout, when the tray would cover the tapped words the chapter moves them to 24px above it over 320 ms (at once under reduced motion; never past the top of the reading box), as the app's own scroll, so the bars stay as they are. Pages: nothing moves | `reader/AnnotationEditors.tsx`, `reader/AnnotationPopover.tsx`, `useChapterScroll` `glideBy` |
| Note editor | from 768px: a floating card at the selection ("New note": the quote, a text area, Cancel and Save note), or in place in the highlight card. On phones: a content-height sheet titled "New note" or "Note": the quote (three lines at most, a 2px yellow rule), a four-row text area at 16px serif, and Save as the title row's action, where the keyboard can't cover it; ✕, Esc and the scrim cancel. The text area has focus before the tap that opened it ends (the iPhone keyboard rises only then); an empty note saved on a highlight clears its note. A sheet is never taller than 92dvh less the keyboard | `reader/AnnotationEditors.tsx` `NoteSheet`, `.sheet` |
| Floating sheet | in the iPhone app only: a content-sized sheet or a tray floats 8px (`--sheet-float-gap`) from the left, right and bottom edges (8px above the keyboard), all four corners `--sheet-float-radius` (44px), with a ring and a soft shadow all round (`--sheet-float-shadow`); its body keeps the home indicator's inset less the 8px, 12px at least. A tall sheet stays attached, with `--sheet-tall-radius` (38px) top corners. Phone browsers keep the attached shape | `:root[data-native-tabs] .sheet` |
| Menu sheet | a menu on a phone is titled with what it acts on (a book's title with its author, a folder's name with what it holds); rows that destroy go last, after one divider, in `--error`, icon included | `ui/ContextMenu.tsx` `sheetMenuOrder` |
| Reader | top bar 72px (56px on phones) with a 2px progress line: Back, the title block, then Contents (not on phones), Reading settings and Tools. For a book the title block is one button that opens Contents (`aria-haspopup="dialog"`, named "Contents: " and the chapter, 44px tall at least): the title (15px serif semibold) over the chapter as a pill, 24px tall, fully rounded, `bg-surface-2` (`bg-surface-3` pressed or hovered), 13px primary text cut with an ellipsis, a 12px chevron-down after it. Where popups are sheets (`useIsPhone`: under 768px and in the iPhone app) the pill is the only way to Contents and the icon button is gone; on larger screens both open it. A document with one section, and a book whose chapter is still loading, show a plain grey second line instead. The text sits `--reader-gutter` from the sides in both layouts: 24px under 768px, 32px from there. Hidden, the bar becomes a compact line under the status bar, 28px tall, 13px: the chapter's name where the pill's text was (the title for a one-section document) and, in Scroll, a thin rule and the progress readout, which a tap still cycles ("Chrome", below). Pages: hidden by a centre tap with its space kept; the page box fills the rest minus a 44px footer; the page is 728px wide at most, 20/32px of vertical breathing room, 64px between pages. Scroll: the bars float over the chapter, which runs under them and under the tab bar; the column is 728px at most, 20/32px below the bar, 84px of room past the footer for the chapter buttons | `reader/ReaderTopBar.tsx`, `reader/PagedView.tsx`, `reader/ScrollView.tsx`, `--size-page-footer`, `--reader-gutter` |
| Toast | one at a time, bottom centre, 12px above the tab bar (24px from the bottom from 768px in a browser), in the tooltip colours, 14/20px, at most 480px wide, with one optional action (Undo). A plain notice stays 3s, one with an action 5s; a new toast replaces the current one at once. In: 150ms fade and an 8px rise, ease-out; out: 200ms fade, then removed (the fades alone under reduced motion). In a polite live region (`role="status"`) | `ui/Toast.tsx`, `.toast` |
| Chapter buttons (Scroll) | 44px circles filled `--bg-secondary` (`--bg-tertiary` pressed), no ring and no shadow, in both themes; 16px chevrons. Under 768px their side inset is `--reader-gutter`, so each circle's outer edge sits on the text column's edge; from 768px they sit 24px in from the bottom corners of the reading area. Above the footer, the back pill between them; none on a side with no chapter. They show with the chrome, so also at a chapter's end; they hide with it and while a selection, popover, note or footnote is open: an 80ms fade. Back with the chrome they wait 180ms, to arrive at the end of its return; back after a popover or selection closes, at once | `reader/ScrollView.tsx`, `.chapter-button` |
| Page footer | 44px: ‹ and › at the sides (Pages only; Scroll has the chapter buttons, and its footer is opaque and rides down with the tab bar); between them one full-height button (13px meta, chapter title first on md+) that cycles on tap, instantly: "p. 4 of 17" ("Chapter 3 of 12" in Scroll) → "6 min left in chapter" → "3 h 12 min left in book" (books only) → "42%" → hidden; the choice is the `footerFormat` setting. Times use a reading speed learned from page dwell (median of the last 30 pages read at 4 s–3 min and 60–1000 wpm); until 5 samples, an average 238 wpm marked "~" ("~6 min left in chapter"; "< 1 min left" takes no mark) | `reader/PageFooter.tsx`, `reader/readingSpeed.ts` |
| Title page | title at `clamp(30px, 4.5vw, 44px)`, subtitle italic, author 19px, meta 13px, a Contents button for books | `reader/TitlePage.tsx`, `.title-page` |
| Body | Spectral, line-height 1.6em, paragraph margin 20px; headings 2/1.625/1.375em; figures, code, tables and footnotes never split across pages; headings keep their next line | `prose.css` |
| Back pill | appears only after a jump (a link, a note's "Go to note", the contents): bottom-left on the page's lower edge, in line with the text; 44px hit area, 32px pill, 13px semibold accent on an opaque accent tint. "Back to p. 42" (page within its chapter, "· Chapter 3" when elsewhere), then "Return to p. 87" once used, and back again; in Scroll, with no page numbers, "Back" or "Back to Chapter 3". Gone after 3 page turns (screenfuls, in Scroll) away from both places or on leaving the document. Stays when the chrome hides. 150ms fade-and-rise | `reader/BackPill.tsx`, `reader/useJumpHistory.ts` |
| Footnote popover | a note reference opens its note beside it instead of jumping: `min(100vw − 2.5rem, 460px)` wide, at most 60vh tall (scrolls inside), 14/21px in the reading face, elevated surface; "Note 1" and ✕ at the top, "Go to note" at the bottom. Closes on a tap outside, ✕, Esc or a page turn. Arrives as every card over the text does ("Popovers", below): its shell grows from 78%, then its contents come into focus | `reader/FootnotePopover.tsx`, `reader/footnotes.ts` |
| Context card map | The Assistant page's Map, and every full-screen map from 768px (Phase 6): each node a card (`bg-elevated`, 1px detail ring, rounded) with what it is to the author over its name ("Concept:" 12px secondary, the name 14.5px semibold, two lines at most) and a 44px round picture on the right, the book's cover as a small portrait; the book's and the author's cards ringed darker. Laid on ovals filling the stage, overlaps pushed apart, lines routed round other cards. A tap rings the card in accent, lights its lines and relations and fades the unrelated cards' contents (the cards stay opaque); its details float over the map (360px, the footnote popover's entrance, own scroll) on the side away from it, closing with ✕, Esc or a tap on the map, so the page never moves. No key: the role says what each node is | `tools/context/CardMap.tsx`, `cardLayout`/`routeEdge` in `model.ts` |
| Context card | "Context for this" on a selection (web only): the footnote popover's box and entrance, beside the selection, at most as tall as the roomier side so it never covers the words; "Context" and ✕ at the top, "Open in Context →" at the bottom. Shows a focused briefing already made, else what the book's briefing says about the name (with "Go deeper"), else an offer with its cost. Closes on a tap outside, ✕, Esc, a page turn, a scroll or a resize. The selection menu stays 8px inside the viewport | `tools/context/ContextCard.tsx`, `reader/SelectionMenu.tsx` |
| Landing flash | the block a jump lands on: 20% accent wash with an 8px halo, held 2s then faded over 1s (`3s ease-out forwards`); a still wash for 3s under reduced motion. A class only, so text offsets hold | `.is-landing`, `flashLanding` |
| Tool panel | 360px, side by side at 1280px and up, a right drawer from 768px, a bottom sheet on phones | `ReaderPage.tsx` |

## Pages

The section's HTML flows into CSS multi-columns inside `.reader-columns`: `column-width` equals the
box's width, `column-fill: auto`. Its scroller, `.reader-scroller`, scrolls sideways with no scrollbar
and `scroll-snap-type: x mandatory`; one zero-content marker per page (outside the text, `aria-hidden`)
gives a snap point at N × (width + gap), with `scroll-snap-stop: always` so a fling moves one page.
The number of pages is `round((scrollWidth + gap) / (width + gap))`, taken from the columns (not the
scroller, whose markers trail a relayout) and measured again whenever the box resizes, the content or
type changes, fonts arrive or an image loads. The DOM is never split, so `textContent` offsets
(selections, highlights) are untouched; the reading place is the first block whose box touches the
visible page, plus the character under the page's top-left corner.

**Turning.** A swipe is the platform's own scroll: it follows the finger, carries momentum and snaps
to the next page, which becomes the page shown when the scroll settles (`scrollend`, or 120 ms without
a scroll event). A swipe past the last page opens the next section; past the first, the previous
section's last page. Taps, keys, the footer and a vertical wheel turn with the **Page turn** setting:
Slide (default: a smooth scroll to the next snap point), Fade (a cut, then the new page fades in over
150 ms ease-out) or None (a cut). Under `prefers-reduced-motion` every turn is a cut. Jumps (links,
contents, the back pill), relayouts and restoring a saved place are always cuts. While text is
selected the scroller stops scrolling (`overflow-x: hidden`), so a selection dragged to the edge never
turns the page; a selection can't run across a page boundary.

**One tap, one thing.** Every press on the page goes through one arbiter (`reader/gestures.ts`):
- A tap is a release within 15 px and under 500 ms. A long touch press never turns or toggles; a tap
  released while the pages moved, or within 150 ms of a scroll ending, does nothing.
- Links, buttons and highlights win over zones. A press that began with text selected only clears the
  selection; one that began with an overlay open (`[data-reader-overlay]`: popovers, menus, the
  footnote, the contents) only closes it. Neither also turns or toggles.
- Touch and pen: the left 37.5% turns back, the right 37.5% forward, the band between toggles the
  chrome. While the chrome shows, a tap outside the band only hides it. Mouse: the outer 18% on each
  side turns; the middle does nothing, and a mouse never hides the chrome.
- There is no double-tap action, so a tap never waits. Touches over the text are never
  `preventDefault`ed, so selection and its handles work as usual.

**Chrome.** The reader's top bar and, on phones, the tab bar. On a touch screen a book opens with them
hidden (a centre tap shows them); with a mouse they show. Their motion follows a frame-by-frame study
of YouVersion's reader: each part has its own time and curve (`tokens.css`, "Motion"), and only
transform, opacity and visibility move, so the page never changes size or reflows.
- *Leaving.* The tab bar is gone in 70 ms: down past the edge, `cubic-bezier(.4,0,1,1)`. In the iPhone
  app the system bar moves the same way (`TabsController.setBarHidden`). The chapter dock drops in
  180 ms, most of it at once (`cubic-bezier(.05,.7,.1,1)`). The top bar does not leave: over 320 ms it
  sheds its chrome. Back and the buttons on the right fade in 60 ms and the title in 120 ms; the
  bar's ground and edge fade over the 320 ms; the chapter pill loses its fill and chevron and glides
  up to the compact line under the status bar, where the same name fades in on the same path, so it
  reads as one label moving up (`.top-bar-glide`, `.top-bar-compact`). In Scroll the line rests on
  the progress line's strip, whose centred readout fades out as the readout beside the name fades in.
- *Coming back*, 260 ms on `cubic-bezier(.42,0,.58,1)`, a gentle start and stop: the chapter dock
  rises over all of it; the top bar is whole again in 250 ms, its buttons and title clear in the last
  120 ms; the tab bar and the chapter circles arrive in the last 90 ms, after a 170 ms wait. The
  screen builds itself around the dock.
- A change of mind half-way carries on from where things are (these are transitions, not
  animations). Hidden, the bar's controls are `inert` and the bar takes no presses, so text under it
  (Scroll) can be tapped and selected; only the compact readout takes a tap. Any mouse movement or
  the Tab key brings the bars back. Under reduced motion nothing moves: places cut, what fades takes
  150 ms, and the tab bar cuts. The page footer always stays.

**Sheets.** On phones a sheet rises on a spring (`--ease-spring`: response 0.42 s, damping 0.9,
written as a `linear()` curve and held at 1 so it never lifts off the bottom edge): 85% of the way in
the first 200 ms, then a long settle, 440 ms in all and 480 ms for a tall sheet. It leaves quicker:
closed by a tap (✕, the scrim, Esc, a menu pick, its owner) it falls away in 230 ms on
`cubic-bezier(.4,0,1,1)`, a tall one in 300 ms on `cubic-bezier(.42,0,.58,1)`; the scrim fades with
it. A drag on the grip or title row moves it with the finger (never up); let go past 30% of its
height, or flicked down at 0.5 px/ms over 40 px, it slides the rest of the way out from there in
250 ms on `cubic-bezier(.19,1,.22,1)`, otherwise back in 250 ms. A sheet closed, or caught by a
finger, while it is still rising carries on from where it is: one read of its place, then the exit
or the drag starts there (`risingOffset` in `Sheet.tsx`). A floating sheet travels its 8px gap as
well, so it starts and ends off screen. While a sheet is open the tab bar hides as with the chrome
and the page behind holds still; under a tray the bar hides but the page stays live. Under reduced
motion nothing slides: the sheet and its scrim fade in over 200 ms and out over 200 ms (a drag still
follows the finger, and the sheet fades where it was let go).

**Switching tabs** is a cut, in a browser and in the iPhone app, as the system's own tab bars
are: the new tab is live in the next frame, already at its remembered scroll. It used to crossfade
the whole screen for 100 ms, and everything the two tabs share flickered: an `animation` of our own
on `::view-transition-old/new` replaced the browser's `plus-lighter` blend, so a pixel the same in
both pictures drew at 75 % halfway through. The rules since (globals.css, "View transitions"; held
by `test/view-transitions.test.ts`): only a transition marked with `data-vt` moves, and every other
one is a cut; a view transition of the root is for a change of place, never a change of content;
and any rule that animates the old or new picture says how it blends. A change of place slides:

**Opening a book, and going back.** A book opened from a list (the library's rows and cards, its
menu's Open, Recent, search results, a new file, an added book's Open, a row of Highlights) slides in
from the right over the list, `translateX(100%)` to 0, while the list moves from 0 to
`translateX(-15%)`, undimmed: 260 ms, `ease`. The reader's Back button is the reverse, the book on
top: it slides out to `translateX(100%)` as the list comes back from `-15%`, 250 ms on
`cubic-bezier(.33,1,.68,1)`. Both are view transitions of the root;
`data-vt="push"` or `"pop"` on `<html>` (`src/lib/pageTransition.ts`) names it while it runs. Back
slides when the way in had a transition, and cuts otherwise; so does everything where the web view
has no View Transitions API. The tab bar's Book tab is a tab switch and cuts. From 768px in a
browser the side nav is on screen, so there both cut, as before. A Back the app didn't start (the
iPhone's swipe in from the left edge, a browser's Back button) is not marked and cuts: the phone has
already slid the old page away over a picture of the new one, and a transition after that showed the
old page again (`cutUnmarkedBack`). Under reduced motion nothing slides or fades. As a book opens,
its text is held back until it is at the saved place and then fades in over 100 ms (at once under
reduced motion, on an error, or after 500 ms); a chapter turn or a jump never fades.

**Back, in a book.** A visit to a book is one step in the browser's history, however many chapters
are turned or links followed: those moves replace the step (`src/components/reader/trail.ts`). So a
swipe in from the left edge always leaves the book, for the page it was opened from, in both
layouts; a swipe from anywhere else turns the page or the chapter as before. The Back arrow goes
back through the book first, a place at a time (the places are kept on a trail in the step's own
state), each a cut, and then leaves the book with the slide. In the iPhone app the swipe from the
right edge (forward) is off while a book is open, so it can't take the swipe to the next page.

**Popovers.** Every card that floats over the text (the selection menu, the highlight popover, the
new-note panel, a footnote, the Context card, the card map's details) and every popup on a button or
at the pointer (Reading settings, the right-click menu) arrives in two stages. The shell grows from
78% out of the side nearest its anchor over 300 ms on `cubic-bezier(.2,.9,.3,1)`, fading in over the
first 120 ms, so it is nearly full size by 200 ms. Its contents wait 70 ms and then come into focus
over 180 ms: opacity 0 to 1 and a 3px blur to none. It feels quick because the shape is there before
the words are (`.pop-in` and its direct children; the `scale` property, so the translate that places
a card is left alone). Once, when it appears: not when the selection changes and the menu moves.
Neither stage leaves a layer behind when it ends. Under reduced motion a 150 ms fade with no scale.
The popups on a button or at the pointer also leave: 180 ms on `cubic-bezier(.4,0,1,1)`, fading and
shrinking to 90% back into the anchor (`.pop-out`, `usePresence`); the right-click menu only after
Esc or a press outside, since a pick gives way at once to what it opens. The cards over the text
have no way out: they close on a scroll or a press outside, and a fixed card would drift from its
words while it faded. On phones the highlight's editor and the note editor are not cards: they are a
tray and a sheet, with the sheet's motion.

## Scroll

The default layout (Reading settings → Layout: Scroll | Pages). Each chapter is one page that
scrolls top to bottom, and a chapter changes with a sideways page turn. The model is YouVersion's
Bible reader (pager-notes/research_notes/iOS reading app UI patterns/youversion.md): its own open-source iOS
reader has floating ‹ › circles, chrome that follows the scroll, no auto-advance, and chapters that
open at the top; Pager adds a drag that follows the finger, as UIPageViewController's scroll style
does, opens the previous chapter at its end, and a chapter read before where the reader left it.

**Track.** `.chapter-stage` (`overflow: clip`, `touch-action: pan-y`) holds a track of up to three
panes: the previous chapter, the open one, the next. Only the middle pane scrolls
(`overflow-y: auto`, `overscroll-behavior: contain`); the next waits 24 px off the right edge at its
top, the previous off the left at its end; a chapter read before waits where the reader left it, so the
slide shows the very lines the turn opens on (ScrollView sets the neighbours' `scrollTop`; the chapter
just turned away from keeps its own). Panes are keyed by section, so when a turn lands the pane that slid in simply
becomes the open one: nothing is re-parsed or laid out again, and the swap can't flash. The
neighbours are fetched with the open chapter, and theirs are prefetched; highlights are painted in
all three. The bars float over the text: panes pad by the top bar, footer, tab bar and safe area, and
the same insets are their `scroll-padding`, which is how the reading box (and the browser's own
`scrollIntoView`) knows where text shows.

**Turning.** Touch and pen only: a press that has moved 10 px, at least twice as far sideways as up
or down, becomes a drag (`touch-action: pan-y` hands any vertical pan to the browser, which cancels
the pointer). Not when text is selected or an overlay is open, after a 500 ms hold (that is a
selection starting), on a pinch-zoomed page, or within 24 px of the left edge (the back swipe). The
track follows the finger one to one, at 0.35× toward a side with no chapter. Released past 30% of the
width, or flicked at 0.4 px/ms over 40 px, it slides the rest of the way in 220–320 ms (scaled to the
distance left), `cubic-bezier(.2,.8,.2,1)`; otherwise back in 250 ms, as does a quick flick back. The
‹ › circles, ← and →, and a sideways trackpad swipe (80 px, once per swipe) run the same slide in
280 ms. A turn fires one selection haptic. A chapter read before opens where the reader last was in
it; otherwise the next opens at its top, the previous at its end. The spots are kept per book on this
device (`chapterSpots.ts`, localStorage `pager.chapterSpots`, the latest 300 chapters of 100 books),
written with each progress save; the Pages layout's turns use them too. Contents, links and the back
pill still open where they point.
Under reduced motion nothing slides: the chapter opens and fades in over 150 ms. There is no
auto-advance past a chapter's end.

**Keys.** ← → turn chapters; ↑ ↓ scroll 40 px; Space, Page Down and Page Up a screen less two lines
(Shift+Space up); Home and End go to the top and the end. The vertical wheel scrolls.

**Taps and chrome.** Taps go through the same arbiter as in Pages, but every touch tap is the centre
band's: it toggles the chrome, and nothing but a drag or a button changes chapter. A mouse click on
the page does nothing. Scrolling down 10 px hides the chrome and scrolling up 10 px shows it; at the
top of a chapter (rubber-banding included) it always shows. Within 24 px of the end of a chapter that
scrolls it shows as well, whichever way the scroll went, and stays while the place stays there (a
small scroll or the bounce at the bottom doesn't hide it), so the chapter buttons and the tab bar are
there when the text runs out; scrolled up out of that zone, the usual rule is back. A tap still
toggles it anywhere. A turn shows it and holds it for 500 ms.
Hidden, the bars reveal text beneath them without the text moving: what stays at the top is the
compact line, the chapter's name and the readout, on the progress line's strip.

**The reading place.** A "page" for the back pill, the reading-speed sampler and the footer's time
left is a screenful. The place saved is the block and character on the reading line, 24 px below the
top bar (nothing in the first 40 px of a chapter: there the place is its start), and jumps put their
words 20 px below the bar. `offset` is `scrollTop / (scrollHeight − clientHeight)`. Switching
layouts keeps the same words in view.
