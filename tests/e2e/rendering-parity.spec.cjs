/* Playwright E2E — markdown rendering parity with HD2Lab SlideDeck (PKPilot0014).
   Run with `npm run test:e2e` (config in playwright.config.cjs). */
'use strict';

const fs = require('node:fs');
const { test, expect } = require('@playwright/test');

const DOC_URL = 'http://127.0.0.1:8123/tests/fixtures/rendering-parity.md';
const FIXTURE_NAME = 'rendering-parity.md';

async function openFixture(page, width = 390) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/?url=${encodeURIComponent(DOC_URL)}`);
    await expect(page.locator('#fileName')).toHaveText(FIXTURE_NAME);
    await expect(page.locator('#article .table-wrap table td').first()).toBeVisible();
}

test('typographer off: straight quotes, brackets, links, task lists and inline code stay intact', async ({ page }) => {
    await openFixture(page);

    const text = await page.locator('#article').innerText();
    expect(text, 'straight single quotes must not become curly').toContain("'single quote'");
    expect(text, 'straight double quotes must stay straight').toContain('"double quote"');
    expect(text, 'no smart-quote characters should be produced').not.toMatch(/[\u2018\u2019\u201c\u201d]/);

    await expect(page.locator('#article p', { hasText: '작은따옴표' }).locator('code')).toHaveText("inline 'code'");
    await expect(page.locator('#article p', { hasText: '[공지]' }).first()).toContainText('[공지] 태그처럼 대괄호로 감싼 텍스트와');

    const link = page.locator('#article p a', { hasText: '링크 텍스트' });
    await expect(link).toHaveAttribute('href', 'https://example.com/docs');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    const taskItems = page.locator('#article .task-item');
    await expect(taskItems).toHaveCount(2);
    await expect(taskItems.nth(0).locator('input[type="checkbox"]')).not.toBeChecked();
    await expect(taskItems.nth(1).locator('input[type="checkbox"]')).toBeChecked();
    await expect(taskItems.nth(0)).toContainText('아직 하지 않은 체크리스트 항목');
    await expect(taskItems.nth(1)).toContainText('완료한 체크리스트 항목');

    const bracketCell = page.locator('#article td', { hasText: '[공지] 와' });
    await expect(bracketCell.locator('code')).toHaveText('[x]');
});

test('keep-all applies to every markdown area and no hard-coded cell max-width remains', async ({ page }) => {
    await openFixture(page);

    const styles = await page.evaluate(() => {
        const article = document.querySelector('#article');
        const td = document.querySelector('#article td');
        const taskItem = document.querySelector('#article .task-item');
        const plainItem = document.querySelectorAll('#article .task-list li')[2];
        const quote = document.querySelector('#article blockquote p');
        const wrap = document.querySelector('#article .table-wrap');
        return {
            article: [getComputedStyle(article).wordBreak, getComputedStyle(article).overflowWrap],
            td: [getComputedStyle(td).wordBreak, getComputedStyle(td).maxWidth],
            taskItem: getComputedStyle(taskItem).wordBreak,
            plainItem: getComputedStyle(plainItem).wordBreak,
            quote: getComputedStyle(quote).wordBreak,
            bodyOverflow: document.documentElement.scrollWidth - window.innerWidth,
            wrapClient: wrap.clientWidth,
            wrapScroll: wrap.scrollWidth,
        };
    });

    expect(styles.article).toEqual(['keep-all', 'break-word']);
    expect(styles.td).toEqual(['keep-all', 'none']);
    expect(styles.taskItem).toBe('keep-all');
    expect(styles.plainItem).toBe('keep-all');
    expect(styles.quote).toBe('keep-all');
    expect(styles.bodyOverflow, 'page itself must not overflow sideways').toBeLessThanOrEqual(1);
    expect(styles.wrapScroll, 'table scrolls inside table-wrap').toBeGreaterThan(styles.wrapClient + 50);

    /* every wrapped line must break at a space, never in the middle of a Korean word */
    const wrapped = await page.evaluate(() => {
        const linesOf = (element) => {
            const nodes = [];
            const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walker.nextNode())) if (node.nodeValue.trim()) nodes.push(node);
            const lines = [];
            let current = '';
            let lastTop = null;
            for (const textNode of nodes) {
                const value = textNode.nodeValue;
                for (let i = 0; i < value.length; i += 1) {
                    const range = document.createRange();
                    range.setStart(textNode, i);
                    range.setEnd(textNode, i + 1);
                    const rect = range.getClientRects()[0];
                    if (!rect || rect.width === 0 || rect.height === 0) {
                        current += value[i];
                        continue;
                    }
                    const top = Math.round(rect.top);
                    if (lastTop !== null && Math.abs(top - lastTop) > 2) {
                        lines.push(current);
                        current = '';
                    }
                    current += value[i];
                    lastTop = top;
                }
            }
            if (current.trim()) lines.push(current);
            return lines;
        };
        return {
            paragraphs: [...document.querySelectorAll('#article > p')].map(linesOf),
            quote: linesOf(document.querySelector('#article blockquote p')),
            tasks: [...document.querySelectorAll('#article .task-list li')].map(linesOf),
        };
    });

    const blocks = [...wrapped.paragraphs, wrapped.quote, ...wrapped.tasks];
    for (const lines of blocks) {
        expect(lines.length).toBeGreaterThan(0);
        for (let i = 0; i < lines.length - 1; i += 1) {
            /* a break is valid when whitespace sits on either side of it: the collapsed
               space may live at the start of the next line (e.g. after an inline code span) */
            expect(
                /\s$/.test(lines[i]) || /^\s/.test(lines[i + 1]),
                `mid-word break: "${lines[i].slice(-12)}" | "${lines[i + 1].slice(0, 12)}"`,
            ).toBe(true);
        }
    }
});

test('inline code is plain inline flow with no nowrap or horizontal scrollbar; fenced code keeps pre', async ({ page }) => {
    await openFixture(page, 390);

    const styles = await page.evaluate(() => {
        const inlineCodes = [...document.querySelectorAll('#article code')].filter((code) => !code.closest('pre'));
        const pre = document.querySelector('#article pre');
        const preCode = pre.querySelector('code');
        return {
            inline: inlineCodes.map((code) => {
                const cs = getComputedStyle(code);
                return {
                    text: code.textContent.slice(0, 24),
                    display: cs.display,
                    whiteSpace: cs.whiteSpace,
                    overflowX: cs.overflowX,
                    scrollableX: code.scrollWidth > code.clientWidth + 1,
                };
            }),
            pre: {
                overflowX: getComputedStyle(pre).overflowX,
                scrollableX: pre.scrollWidth > pre.clientWidth + 1,
                codeWhiteSpace: getComputedStyle(preCode).whiteSpace,
                codeDisplay: getComputedStyle(preCode).display,
            },
        };
    });

    expect(styles.inline.length).toBeGreaterThan(4);
    for (const code of styles.inline) {
        expect(code.display, `${code.text}: inline code stays inline`).toBe('inline');
        expect(code.whiteSpace, `${code.text}: inline code wraps normally`).toBe('normal');
        expect(code.overflowX, `${code.text}: inline code never gets a horizontal scrollbar`).toBe('visible');
        expect(code.scrollableX).toBe(false);
    }
    /* fenced code blocks keep their own horizontal scrolling and pre whitespace */
    expect(styles.pre.overflowX).toBe('auto');
    expect(styles.pre.codeWhiteSpace).toBe('pre');
    expect(styles.pre.codeDisplay).toBe('inline');
});

test('standalone HTML export mirrors keep-all and has no hard-coded cell width', async ({ page }) => {
    await openFixture(page);
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.evaluate(() => window.HD2Viewer.exportHtml()),
    ]);
    const html = fs.readFileSync(await download.path(), 'utf8');
    expect(html).toContain('word-break:keep-all');
    expect(html).not.toContain('30rem');
    expect(html).toContain("'single quote'");
    expect(html).toContain('[공지]');
    /* inline code has no nowrap/inline-block scroll rule in the export template either */
    expect(html).not.toMatch(/code\{font-family:[^}]*white-space:nowrap/);
    expect(html).not.toContain(':not(pre)>code{display:inline-block');
    expect(html).toMatch(/pre code\{[^}]*white-space:pre\}/);
    /* checklist items use block flow with the checkbox in the left padding */
    expect(html).toContain('.task-list li.task-item{position:relative;padding-left:23px}');
    expect(html).not.toMatch(/\.task-list li\{[^}]*display:flex/);
});
