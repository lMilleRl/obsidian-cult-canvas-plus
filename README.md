# Cult Canvas Plus

**English** · [Русский](README.ru.md)

**Turn Obsidian canvases into a whiteboard.** Sticky notes, shapes, a freehand marker, frames, layers and a minimap on top of the core Canvas. Your boards stay plain `.canvas` files with working `[[links]]`.

[Install](#install) · [Shortcuts](#shortcuts) · [Full guide](docs/guide.md) · [Feedback](#feedback) · [Releases](https://github.com/lMilleRl/obsidian-cult-canvas-plus/releases)

![Building a board: a sticky note, a diamond, an arrow between them, a marker loop and an Alt+drag copy](docs/hero.gif)

> **Fork notice:** **Cult Canvas Plus** (v1.0.0) is a fork of [Cult Canvas v0.3.1](https://github.com/Saneety/cult-canvas) by **Saneety (Anton Ruban)** under the MIT License. All original whiteboard tools, license notices, and attribution are preserved.

## New in Cult Canvas Plus

- **Auto-snapping arrows**: When you move or resize cards, connected arrows automatically re-attach to the closest side (`top` / `right` / `bottom` / `left`) with diagonal hysteresis so arrows do not flicker near 45 degrees. Can be toggled globally in settings or locked per arrow via right-click menu or edge popup.
- **Bidirectional collapsed `Scheme links` callout block (strictly `.md` notes only)**: Connecting two Markdown file cards automatically maintains a collapsed `> [!info]- Scheme links` callout block wrapped in `<!-- cult-canvas-links:start -->` / `<!-- cult-canvas-links:end -->` markers at the bottom of both notes, recording `[[scheme.canvas|scheme]]: [[from]] - [[to]]` (or `[[scheme.canvas|scheme]]: [[from]] <label> [[to]]` when the arrow has a label). All three wikilinks are real clickable Obsidian links, links from other canvases are preserved, accidental edits inside the marker block self-heal on next canvas save, and the block is cleanly removed when the last link is deleted.
  - **Hold `Alt` while connecting** on desktop to draw an unlinked dashed arrow (with live animated dashed preview and floating `No link` badge) without modifying the notes.
  - **Toolbar toggle (`Auto-links`)** for mobile or batch unlinked arrows.
  - **Context menu & edge popup** to link/unlink existing arrows at any time.
- **Full Mobile Support (`isDesktopOnly: false`)**: Responsive bottom horizontal toolbar drawer with 42px+ touch targets, `touch-action: none` on drawing/bend layers, and safe clipboard fallback.
- **Clean JSON Graph Export**: Export the active `.canvas` to a sibling `<name>.graph.json` file with resolved `.md` paths, group membership, and edge link/lock metadata.


## What you get

- **A toolbar with one-key tools**: Select `V`, Hand `H`, Sticky note `S`, Text `T`, Shape `R`, Marker `P`, Eraser `E`, Frame `F`, Image or note `I`.
- **Click to place, type right away**: sticky notes, borderless text and seven shapes (rectangle, oval, diamond, circle, parallelogram, document, database).
- **Bend points on arrows**, as in Miro: drag the handle in the middle of a selected arrow to route it around cards.
- **A freehand marker** in five colors plus your own, 1 to 30 px wide, to circle, underline and point. The eraser removes whole lines.
- **Frames** with titles split the board into parts.
- **Copies and layers**: Alt+drag leaves the original and moves a copy, Ctrl+D duplicates, `]` and `[` bring to front and send to back.
- **A right-click menu** with copy, layers, duplicate and delete, shortcuts shown.
- **Your last style becomes the default**: make one arrow square and the next ones come out square.
- **The selection box catches arrows** too, even when both ends are outside it.
- **A minimap**, zoom buttons and a snap-to-grid switch.
- **A handwritten font** (Shantell Sans, Latin and Cyrillic) built in, nothing to install.
- **English and Russian** interface.

<p>
<img src="docs/listing/1-whiteboard.png" width="49%" alt="A whiteboard inside Obsidian Canvas">
<img src="docs/listing/2-shapes.png" width="49%" alt="The shape panel over a flowchart">
<img src="docs/listing/3-marker.png" width="49%" alt="The marker panel with colors and width">
<img src="docs/listing/4-menu.png" width="49%" alt="The right-click menu with copy and layers">
</p>

## Install

> **Install [Advanced Canvas](https://github.com/Developer-Mike/obsidian-advanced-canvas) first.** Cult Canvas is built on it. Without it the toolbar still shows, but bend points on arrows, shapes, sticky notes, marker lines and text sizes do not work. While it is missing or turned off, a hint on the board offers to install or enable it.

1. In **Settings → Community plugins → Browse**, install and enable **Advanced Canvas**.
2. Install **Cult Canvas Plus** with **BRAT** (add `lMilleRl/obsidian-cult-canvas-plus`) or by hand (see below), then enable it.
3. Open any `.canvas` file: the toolbar is on the left.

**BRAT:** install the [BRAT](https://github.com/TfTHacker/obsidian42-brat) plugin, open **BRAT settings → Add beta plugin**, paste `lMilleRl/obsidian-cult-canvas-plus`, then enable **Cult Canvas Plus**. BRAT also delivers updates.

**By hand:** download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/lMilleRl/obsidian-cult-canvas-plus/releases/latest) into `<your vault>/.obsidian/plugins/cult-canvas-plus/` and enable the plugin. Works on desktop and mobile.

**From source:** run `npm install && npm run build` and copy the three files into the same folder.

## Shortcuts

| Key | Action |
|---|---|
| `V` `H` `S` `T` `R` `P` `E` `F` `I` | tools, in the order of the toolbar |
| Esc | back to Select |
| Space + drag | pan with any tool |
| Alt + drag | move a copy, leave the original |
| Ctrl+D | duplicate |
| `]` / `[` | bring to front / send to back |
| Ctrl+] / Ctrl+[ | one layer forward / backward |
| Shift + selection box | add to the selection or take out of it |
| Ctrl+Z / Ctrl+Shift+Z | undo / redo, marker lines included |

On macOS use Cmd instead of Ctrl. Tool keys work while you are not typing in a card.

## For scripts and AI agents

A board is a [JSON Canvas](https://jsoncanvas.org) file. Cult Canvas adds only a few fields: a sticky note is a text node with `"styleAttributes": {"gbKind": "sticky"}`, a marker line is a text node with empty text and a `gbStroke` field. Obsidian picks up changes on disk while the board is open, so a script or an agent can draw on it. The whole format is in the [guide](docs/guide.md#format-for-scripts-and-agents).

## Feedback

Found a bug or have an idea for Cult Canvas Plus? [Open an issue](https://github.com/lMilleRl/obsidian-cult-canvas-plus/issues). Bugs in the original whiteboard features can also go to Cult Canvas: [report it](https://github.com/Saneety/cult-canvas/issues/new?template=bug_report.yml) or write in its [Discussions](https://github.com/Saneety/cult-canvas/discussions). English and Russian are both fine.

## Privacy

No network requests, accounts or telemetry. The plugin reads a file outside the vault only when you pick an image from your computer to insert, and copies that image into the vault. The font ships inside the plugin.

## More plugins

[Cult Wide Tables](https://github.com/Saneety/cult-wide-tables) lets tables grow wider than the text, with column widths set by drag. [Cult Track Changes](https://github.com/Saneety/cult-track-changes) reviews suggested edits, table cells included.

## License

[MIT](LICENSE) © 2026 Saneety (original [Cult Canvas](https://github.com/Saneety/cult-canvas)), © 2026 Mark Kutsenosov (Cult Canvas Plus modifications). Includes [perfect-freehand](https://github.com/steveruizok/perfect-freehand) (MIT) and [Shantell Sans](https://github.com/arrowtype/shantell-sans) (SIL Open Font License 1.1, [OFL.txt](OFL.txt)).
