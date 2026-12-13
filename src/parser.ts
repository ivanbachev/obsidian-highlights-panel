/** One `==highlighted==` passage found in a note. */
export interface Highlight {
	/** The highlighted words as plain text, ready to show in the panel. */
	text: string;
	/** Offset of the opening `==` in the note. */
	from: number;
	/** Offset just after the closing `==` in the note. */
	to: number;
	/** Zero-based line of the opening `==`. */
	line: number;
}

const FENCE = /^[ \t]*(?:>[ \t]*)*(`{3,}|~{3,})/;
const BLANK = /^[ \t]*(?:>[ \t]*)*$/;
// Lines that start a new block, so a highlight cannot continue into them.
const BLOCK_START = /^[ \t]*(?:[-*+][ \t]|\d+[.)][ \t]|#{1,6}[ \t]|>)/;
const HEADING = /^[ \t]*#{1,6}[ \t]/;
const INLINE_MATH = /^\$(?=\S)[^$\n]*?\S\$(?!\d)/;
/**
 * Most characters of a highlight that are turned into panel text. The row
 * shows one line, and the cap keeps a huge crafted highlight from freezing
 * Obsidian while the Markdown is stripped.
 */
export const MAX_HIGHLIGHT_CHARS = 500;

/**
 * Finds every `==highlight==` in a Markdown note, in document order.
 *
 * Follows what Obsidian renders: highlights inside frontmatter, code
 * blocks, inline code, `%%comments%%` and math are ignored, `\==` is a
 * literal, and a highlight may span lines but not a blank line or the
 * start of a new list item, heading or quote.
 */
export function extractHighlights(text: string): Highlight[] {
	const found: Array<Omit<Highlight, 'line'>> = [];
	const n = text.length;
	let i = skipFrontmatter(text);
	let atLineStart = true;
	let prevLineWasHeading = false;
	let open: number | null = null;

	while (i < n) {
		if (atLineStart) {
			const lineEnd = endOfLine(text, i);
			const line = text.slice(i, lineEnd);

			const fence = FENCE.exec(line);
			if (fence) {
				open = null;
				i = skipFence(text, lineEnd, fence[1] as string);
				prevLineWasHeading = false;
				continue;
			}
			if (BLANK.test(line)) {
				open = null;
				i = lineEnd + 1;
				prevLineWasHeading = false;
				continue;
			}
			if (prevLineWasHeading || BLOCK_START.test(line)) {
				open = null;
			}
			prevLineWasHeading = HEADING.test(line);
			atLineStart = false;
		}

		const c = text[i];

		if (c === '\n') {
			atLineStart = true;
			i++;
		} else if (c === '\\') {
			i += 2;
		} else if (c === '`') {
			i = skipInlineCode(text, i);
		} else if (text.startsWith('%%', i)) {
			const end = text.indexOf('%%', i + 2);
			i = end < 0 ? n : end + 2;
		} else if (text.startsWith('$$', i)) {
			const end = text.indexOf('$$', i + 2);
			i = end < 0 ? i + 2 : end + 2;
		} else if (c === '$') {
			const math = INLINE_MATH.exec(text.slice(i, endOfLine(text, i)));
			i += math ? math[0].length : 1;
		} else if (text.startsWith('==', i)) {
			if (open === null) {
				open = i;
			} else {
				const end = Math.min(i, open + 2 + MAX_HIGHLIGHT_CHARS);
				let plain = toPlainText(text.slice(open + 2, end));
				if (plain && end < i) plain += '…';
				if (plain) found.push({ text: plain, from: open, to: i + 2 });
				open = null;
			}
			i += 2;
		} else {
			i++;
		}
	}

	return withLineNumbers(text, found);
}

/**
 * Turns the Markdown inside a highlight into the text shown in the panel.
 * Callers should pass at most `MAX_HIGHLIGHT_CHARS` characters: some of
 * these patterns take time that grows with the square of the input.
 */
export function toPlainText(markdown: string): string {
	return markdown
		.replace(/!?\[\[([^\]|\n]*)\|([^\]\n]*)\]\]/g, '$2')
		.replace(/!?\[\[([^\]\n]*)\]\]/g, '$1')
		.replace(/!?\[([^\]]*)\]\([^)\n]*\)/g, '$1')
		.replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
		.replace(/(^|[^\w*])[*_](\S(?:.*?\S)?)[*_](?![\w*])/g, '$1$2')
		.replace(/`+/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function endOfLine(text: string, from: number): number {
	const end = text.indexOf('\n', from);
	return end < 0 ? text.length : end;
}

function skipFrontmatter(text: string): number {
	const first = /^---[ \t]*\r?\n/.exec(text);
	if (!first) return 0;
	const close = /^(?:---|\.\.\.)[ \t]*$/m;
	const rest = text.slice(first[0].length);
	const match = close.exec(rest);
	if (!match) return 0;
	return first[0].length + match.index + match[0].length;
}

/** Skips a fenced code block whose opening line ends at `lineEnd`. */
function skipFence(text: string, lineEnd: number, marker: string): number {
	const closing = new RegExp(
		`^[ \\t]*(?:>[ \\t]*)*${marker[0] === '`' ? '`' : '~'}{${marker.length},}[ \\t]*$`,
	);
	let i = lineEnd + 1;
	while (i < text.length) {
		const end = endOfLine(text, i);
		if (closing.test(text.slice(i, end))) return end + 1;
		i = end + 1;
	}
	return text.length;
}

/** Skips an inline code span that starts with a run of backticks at `from`. */
function skipInlineCode(text: string, from: number): number {
	let run = 0;
	while (text[from + run] === '`') run++;
	const ticks = '`'.repeat(run);
	let search = from + run;
	while (search < text.length) {
		const end = text.indexOf(ticks, search);
		if (end < 0) break;
		// A longer run of backticks does not close this span.
		let after = end + run;
		if (text[after] !== '`') {
			const between = text.slice(from + run, end);
			if (!/\n[ \t]*\n/.test(between)) return after;
			break;
		}
		while (text[after] === '`') after++;
		search = after;
	}
	return from + run;
}

function withLineNumbers(
	text: string,
	found: Array<Omit<Highlight, 'line'>>,
): Highlight[] {
	const result: Highlight[] = [];
	let line = 0;
	let pos = 0;
	for (const h of found) {
		while (pos < h.from) {
			const next = text.indexOf('\n', pos);
			if (next < 0 || next >= h.from) break;
			line++;
			pos = next + 1;
		}
		result.push({ ...h, line });
	}
	return result;
}
