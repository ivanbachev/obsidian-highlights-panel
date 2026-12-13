import { describe, expect, it } from 'vitest';
import { extractHighlights, MAX_HIGHLIGHT_CHARS, toPlainText } from '../src/parser';

const texts = (md: string) => extractHighlights(md).map((h) => h.text);

describe('extractHighlights', () => {
	it('finds highlights in order with offsets and lines', () => {
		const md = 'Intro ==first== text\n\nSecond line ==two==';
		const hs = extractHighlights(md);
		expect(hs.map((h) => h.text)).toEqual(['first', 'two']);
		expect(md.slice(hs[0]!.from, hs[0]!.to)).toBe('==first==');
		expect(hs.map((h) => h.line)).toEqual([0, 2]);
	});

	it('finds several highlights on one line', () => {
		expect(texts('==a== and ==b== and ==c==')).toEqual(['a', 'b', 'c']);
	});

	it('ignores frontmatter', () => {
		expect(texts('---\ntitle: ==no==\n---\n==yes==')).toEqual(['yes']);
	});

	it('ignores fenced code blocks, including tildes and longer fences', () => {
		const md = '```\n==no==\n```\n~~~~js\n==no==\n```\n~~~~\n==yes==';
		expect(texts(md)).toEqual(['yes']);
	});

	it('ignores code blocks inside quotes and lists', () => {
		expect(texts('> ```\n> ==no==\n> ```\n  ```\n  ==no==\n  ```\n==yes==')).toEqual(['yes']);
	});

	it('ignores inline code', () => {
		expect(texts('`==no==` and ``a ` ==no== `` and ==yes==')).toEqual(['yes']);
	});

	it('keeps inline code that sits inside a highlight', () => {
		expect(texts('==run `npm i` now==')).toEqual(['run npm i now']);
	});

	it('ignores comments and math', () => {
		expect(texts('%%==no==%% $==no==$ $$\n==no==\n$$ ==yes==')).toEqual(['yes']);
	});

	it('does not treat a dollar amount as math', () => {
		expect(texts('costs $5 and ==yes== or $6')).toEqual(['yes']);
	});

	it('treats escaped markers as literal', () => {
		expect(texts('\\=\\=no\\=\\= but ==yes==')).toEqual(['yes']);
	});

	it('allows a highlight across a soft line break', () => {
		expect(texts('==line one\nline two==')).toEqual(['line one line two']);
	});

	it('stops a highlight at a blank line', () => {
		// The first == is unclosed in its paragraph; the next pair starts at close==.
		expect(texts('==open\n\nclose== later ==yes')).toEqual(['later']);
	});

	it('does not join highlights across list items or headings', () => {
		expect(texts('- ==a\n- b==')).toEqual([]);
		expect(texts('# ==a\nb==')).toEqual([]);
	});

	it('finds highlights in quotes, callouts and list items', () => {
		expect(texts('> [!note]\n> ==q==\n- ==l==\n1. ==n==')).toEqual(['q', 'l', 'n']);
	});

	it('skips empty and unclosed markers', () => {
		expect(texts('==== and ==  == and ==oops')).toEqual([]);
	});

	it('handles Windows line endings', () => {
		expect(texts('---\r\na: 1\r\n---\r\n==yes==\r\n')).toEqual(['yes']);
	});
});

describe('toPlainText', () => {
	it('strips formatting and links', () => {
		expect(toPlainText('**bold** _it_ [[Note|alias]] [[Other]] [site](https://x.y)')).toBe(
			'bold it alias Other site',
		);
	});

	it('leaves snake_case words alone', () => {
		expect(toPlainText('my_var_name')).toBe('my_var_name');
	});
});

describe('fixture note', () => {
	it('lists exactly the items marked as listed', async () => {
		const { readFileSync } = await import('node:fs');
		const md = readFileSync(new URL('../fixtures/Highlights test note.md', import.meta.url), 'utf8');
		expect(texts(md)).toEqual([
			'first highlight',
			'second one',
			'spans a soft line break',
			'in a list item',
			'inside a quote',
			'inside a callout',
			'with code inside',
			'after the price',
			'bold and a link',
		]);
	});
});

describe('huge highlights', () => {
	// Each of these once took seconds to tens of seconds to strip.
	it.each(['[[a', '[a](', '_a ', '**a '])('stays fast with repeated %j', (unit) => {
		const md = '# Note\n\nText ==' + unit.repeat(80_000) + '== end\n';
		const start = performance.now();
		const hs = extractHighlights(md);
		expect(performance.now() - start).toBeLessThan(500);
		expect(hs).toHaveLength(1);
		expect(hs[0]!.text.endsWith('…')).toBe(true);
		expect(hs[0]!.to).toBe(md.indexOf('== end') + 2);
	});

	it('keeps a highlight at the cap whole', () => {
		const words = 'x'.repeat(MAX_HIGHLIGHT_CHARS);
		expect(texts(`==${words}==`)).toEqual([words]);
	});
});
