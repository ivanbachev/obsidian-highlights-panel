import { EditorView, ViewUpdate } from '@codemirror/view';
import {
	debounce,
	editorInfoField,
	MarkdownView,
	Plugin,
	TAbstractFile,
	TFile,
} from 'obsidian';
import { openHighlight } from './navigate';
import { extractHighlights } from './parser';
import { HighlightsView, VIEW_TYPE_HIGHLIGHTS } from './view';

/** Lists the ==highlights== of the active note in a sidebar view. */
export default class HighlightsPlugin extends Plugin {
	/** The note the panel shows; kept while a non-note leaf is focused. */
	private file: TFile | null = null;
	private refreshId = 0;
	private readonly refreshSoon = debounce(() => void this.refresh(), 300, true);

	async onload(): Promise<void> {
		this.registerView(
			VIEW_TYPE_HIGHLIGHTS,
			(leaf) =>
				new HighlightsView(
					leaf,
					(file, highlight, index, newTab) =>
						void openHighlight(this.app, file, highlight, index, newTab),
					() => void this.refresh(),
				),
		);

		this.addCommand({
			id: 'show-highlights',
			name: 'Show highlights',
			callback: () => void this.showView(),
		});

		const { workspace, metadataCache, vault } = this.app;
		this.registerEvent(workspace.on('active-leaf-change', () => void this.refresh()));
		this.registerEvent(workspace.on('file-open', () => void this.refresh()));
		this.registerEvent(workspace.on('editor-change', () => this.refreshSoon()));
		this.registerEvent(
			metadataCache.on('changed', (file) => {
				if (file === this.file) this.refreshSoon();
			}),
		);
		this.registerEvent(vault.on('rename', (file) => this.onFileGone(file, false)));
		this.registerEvent(vault.on('delete', (file) => this.onFileGone(file, true)));

		// Cursor moves fire no workspace event, so listen in the editor itself.
		this.registerEditorExtension(
			EditorView.updateListener.of((update: ViewUpdate) => {
				if (update.selectionSet || update.focusChanged) this.onCursor(update);
			}),
		);

		workspace.onLayoutReady(async () => {
			await this.ensurePanel();
			await this.refresh();
		});
	}

	/** Called once when the user turns the plugin on: show the panel right away. */
	onUserEnable(): void {
		this.app.workspace.onLayoutReady(() => void this.showView());
	}

	/**
	 * Makes sure the panel has a tab in the right sidebar, like Outline,
	 * without switching away from the tab that is showing there now.
	 */
	private async ensurePanel(): Promise<void> {
		const { workspace } = this.app;
		if (workspace.getLeavesOfType(VIEW_TYPE_HIGHLIGHTS).length > 0) return;
		await workspace.ensureSideLeaf(VIEW_TYPE_HIGHLIGHTS, 'right', {
			active: false,
			reveal: false,
		});
	}

	onunload(): void {
		this.refreshSoon.cancel();
	}

	/** Opens the panel in the right sidebar, or reveals it if already open. */
	private async showView(): Promise<void> {
		const { workspace } = this.app;
		const existing = workspace.getLeavesOfType(VIEW_TYPE_HIGHLIGHTS)[0];
		if (existing) {
			await workspace.revealLeaf(existing);
			return;
		}
		await workspace.ensureSideLeaf(VIEW_TYPE_HIGHLIGHTS, 'right', { reveal: true });
	}

	private views(): HighlightsView[] {
		return this.app.workspace
			.getLeavesOfType(VIEW_TYPE_HIGHLIGHTS)
			.map((leaf) => leaf.view)
			.filter((view): view is HighlightsView => view instanceof HighlightsView);
	}

	/** Re-reads the active note and updates every open panel. */
	private async refresh(): Promise<void> {
		const views = this.views();
		if (views.length === 0) return;

		const markdown = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (markdown?.file) {
			this.file = markdown.file;
		} else if (this.file && !this.app.vault.getFileByPath(this.file.path)) {
			this.file = null;
		}

		const id = ++this.refreshId;
		const file = this.file;
		let text = '';
		if (file) {
			const editorView = this.findOpenView(file);
			text =
				editorView && editorView.getMode() === 'source'
					? editorView.editor.getValue()
					: await this.app.vault.cachedRead(file);
		}
		if (id !== this.refreshId) return; // A newer refresh started meanwhile.

		const highlights = file ? extractHighlights(text) : [];
		for (const view of views) view.setHighlights(file, highlights);

		const editorView = file ? this.findOpenView(file) : null;
		if (editorView && editorView.getMode() === 'source') {
			const editor = editorView.editor;
			const offset = editor.posToOffset(editor.getCursor());
			for (const view of views) view.setCursor(file, offset);
		}
	}

	private onCursor(update: ViewUpdate): void {
		const file = update.state.field(editorInfoField, false)?.file ?? null;
		if (!file || file !== this.file) return;
		const offset = update.state.selection.main.head;
		for (const view of this.views()) view.setCursor(file, offset);
	}

	private onFileGone(file: TAbstractFile, deleted: boolean): void {
		if (file !== this.file) return;
		if (deleted) this.file = null;
		void this.refresh();
	}

	private findOpenView(file: TFile): MarkdownView | null {
		const active = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (active?.file === file) return active;
		for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
			if (leaf.view instanceof MarkdownView && leaf.view.file === file) return leaf.view;
		}
		return null;
	}
}
