import { App, MarkdownView, TFile, WorkspaceLeaf } from 'obsidian';
import { extractHighlights, Highlight } from './parser';

/**
 * Opens or focuses `file` and scrolls to `highlight`, the way the
 * Outline view jumps to a heading.
 */
export async function openHighlight(
	app: App,
	file: TFile,
	highlight: Highlight,
	index: number,
	newTab: boolean,
): Promise<void> {
	let leaf = newTab ? null : findLeafFor(app, file);
	if (!leaf) {
		leaf = app.workspace.getLeaf(newTab ? 'tab' : false);
		await leaf.openFile(file);
	}
	await app.workspace.revealLeaf(leaf);
	app.workspace.setActiveLeaf(leaf, { focus: true });

	const view = leaf.view;
	if (!(view instanceof MarkdownView)) return;

	if (view.getMode() === 'source') {
		const editor = view.editor;
		// Re-parse so a jump right after typing still lands on the right spot.
		const current = extractHighlights(editor.getValue());
		const target =
			current[index]?.text === highlight.text
				? current[index]
				: current.find((h) => h.text === highlight.text) ?? highlight;
		const pos = editor.offsetToPos((target ?? highlight).from + 2);
		editor.setCursor(pos);
		editor.scrollIntoView({ from: pos, to: pos }, true);
		editor.focus();
	} else {
		view.setEphemeralState({ line: highlight.line });
	}
}

function findLeafFor(app: App, file: TFile): WorkspaceLeaf | null {
	const recent = app.workspace.getMostRecentLeaf();
	if (recent?.view instanceof MarkdownView && recent.view.file === file) return recent;
	return (
		app.workspace
			.getLeavesOfType('markdown')
			.find((leaf) => leaf.view instanceof MarkdownView && leaf.view.file === file) ?? null
	);
}
