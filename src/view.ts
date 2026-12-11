import { ItemView, TFile, WorkspaceLeaf } from 'obsidian';
import type { Highlight } from './parser';

export const VIEW_TYPE_HIGHLIGHTS = 'highlights';

/** What the panel asks the plugin to do when a row is clicked. */
export type OpenHighlight = (
	file: TFile,
	highlight: Highlight,
	index: number,
	newTab: boolean,
) => void;

/**
 * The "Highlights" sidebar view: one row per highlight in the active
 * note, styled with the same classes as the core Outline view.
 */
export class HighlightsView extends ItemView {
	private file: TFile | null = null;
	private highlights: Highlight[] = [];
	private activeIndex = -1;
	private rows: HTMLElement[] = [];

	constructor(
		leaf: WorkspaceLeaf,
		private readonly onOpenHighlight: OpenHighlight,
		private readonly onReady: () => void,
	) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE_HIGHLIGHTS;
	}

	getDisplayText(): string {
		return 'Highlights';
	}

	getIcon(): string {
		return 'highlighter';
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass('highlights-view');
		this.render();
		this.onReady();
	}

	async onClose(): Promise<void> {
		this.contentEl.empty();
	}

	/** Shows the highlights of `file`; does nothing if they are unchanged. */
	setHighlights(file: TFile | null, highlights: Highlight[]): void {
		if (file === this.file && sameHighlights(highlights, this.highlights)) {
			this.highlights = highlights; // Offsets may have shifted.
			return;
		}
		this.file = file;
		this.highlights = highlights;
		this.activeIndex = -1;
		this.render();
	}

	/** Marks the row for the highlight that contains `offset` in `file`. */
	setCursor(file: TFile | null, offset: number | null): void {
		let index = -1;
		if (file && file === this.file && offset !== null) {
			index = this.highlights.findIndex((h) => offset >= h.from && offset <= h.to);
		}
		if (index === this.activeIndex) return;
		this.rows[this.activeIndex]?.removeClass('is-active');
		this.rows[index]?.addClass('is-active');
		this.activeIndex = index;
	}

	private render(): void {
		const { contentEl } = this;
		const scrollTop = contentEl.scrollTop;
		contentEl.empty();
		this.rows = [];

		if (this.highlights.length === 0) {
			contentEl.createDiv({ cls: 'pane-empty', text: 'No highlights found.' });
			return;
		}

		const list = contentEl.createDiv({ cls: 'highlights-list' });
		this.highlights.forEach((highlight, index) => {
			const item = list.createDiv({ cls: 'tree-item' });
			const self = item.createDiv({
				cls: 'tree-item-self is-clickable highlights-item',
				attr: { title: highlight.text },
			});
			self.createDiv({ cls: 'tree-item-inner', text: highlight.text });
			self.addEventListener('click', (evt) => {
				if (this.file) {
					this.onOpenHighlight(this.file, highlight, index, evt.ctrlKey || evt.metaKey);
				}
			});
			this.rows.push(self);
		});
		contentEl.scrollTop = scrollTop;
	}
}

function sameHighlights(a: Highlight[], b: Highlight[]): boolean {
	return a.length === b.length && a.every((h, i) => h.text === b[i]?.text);
}
