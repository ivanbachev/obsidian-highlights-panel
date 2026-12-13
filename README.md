# Highlights Panel

An Obsidian plugin that lists every `==highlighted==` passage in the active note in a sidebar panel, the way the core Outline view lists headings.

- Follows whichever note you are in and updates as you type.
- Marks the highlight your cursor is in.
- Click a highlight to jump to it (Ctrl/Cmd-click opens the note in a new tab). Works in Editing and Reading view.
- Ignores `==` inside frontmatter, code blocks, inline code, `%%comments%%` and math.

The panel lives as a tab in the right sidebar, with a highlighter icon, next to Outline. Click that icon to show it, or run the command **Highlights Panel: Show highlights**. Drag the tab anywhere in the sidebar, like Outline.

## Install

The plugin is not in the community directory, so install it with [BRAT](https://community.obsidian.md/plugins/obsidian42-brat), which also keeps it up to date:

1. In Obsidian, open **Settings → Community plugins → Browse**, install **BRAT** and enable it.
2. Open the command palette and run **BRAT: Add a beta plugin for testing**.
3. Enter `ivanbachev/obsidian-highlights-panel` and select **Add plugin**.
4. Enable **Highlights Panel** under **Settings → Community plugins**.

To update, run **BRAT: Check for updates to all beta plugins**.

Or install by hand: download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/ivanbachev/obsidian-highlights-panel/releases/latest) into `<your vault>/.obsidian/plugins/highlights-panel/`, then enable the plugin.

Each release's `main.js` and `styles.css` carry a build provenance attestation. To check that a file you downloaded was built by this repository's release workflow, run this with the [GitHub CLI](https://cli.github.com/):

```bash
gh attestation verify main.js -R ivanbachev/obsidian-highlights-panel
```

## Development

```bash
npm install
npm run dev     # rebuild main.js on every change
npm test        # parser unit tests
npm run lint
npm run build   # production build
```

To try it, put this folder (or just `main.js`, `manifest.json` and `styles.css`) in `<your vault>/.obsidian/plugins/highlights-panel/`, then enable **Highlights Panel** under Settings > Community plugins. The [Hot Reload](https://github.com/pjeby/hot-reload) plugin reloads it after each build.

`fixtures/Highlights test note.md` covers the parsing edge cases; copy it into a vault to check the panel by eye.

## Layout

| File | What it does |
| --- | --- |
| `src/main.ts` | Registers the view and command, listens for note changes and cursor moves |
| `src/view.ts` | The sidebar view; rows use Obsidian's own `tree-item` classes so it looks like Outline |
| `src/parser.ts` | `extractHighlights()`: finds highlights and skips code, comments, math and frontmatter |
| `src/navigate.ts` | Opens the note and scrolls to a clicked highlight |
