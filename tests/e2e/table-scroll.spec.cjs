/* Playwright E2E — markdown tables keep their content width and scroll sideways
   instead of squeezing cell text into one character per line.
   Run with `npm run test:e2e` (config in playwright.config.cjs). */
'use strict';

const { test, expect } = require('@playwright/test');

const DOC_URL = 'http://127.0.0.1:8123/tests/fixtures/table-scroll.md';
const FIXTURE_NAME = 'table-scroll.md';

async function openTable(page) {
    await page.goto(`/?url=${encodeURIComponent(DOC_URL)}`);
    await expect(page.locator('#fileName')).toHaveText(FIXTURE_NAME);
    await expect(page.locator('#article .table-wrap table td').first()).toBeVisible();
}

function tableMetrics(page) {
    return page.evaluate(() => {
        const wrap = document.querySelector('#article .table-wrap');
        const table = wrap.querySelector('table');
        const cells = Array.from(table.querySelectorAll('td'));
        /* count distinct text line boxes in an element */
        const lineCount = (element) => {
            const tops = new Set();
            const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walker.nextNode())) {
                if (!node.nodeValue.trim()) continue;
                const range = document.createRange();
                range.selectNodeContents(node);
                for (const rect of Array.from(range.getClientRects())) {
                    if (rect.width > 0 && rect.height > 0) tops.add(Math.round(rect.top));
                }
            }
            return tops.size;
        };
        return {
            wrapClientWidth: wrap.clientWidth,
            wrapScrollWidth: wrap.scrollWidth,
            bodyOverflow: document.documentElement.scrollWidth - window.innerWidth,
            tableWidth: table.getBoundingClientRect().width,
            headers: Array.from(table.querySelectorAll('th')).map((th) => th.getBoundingClientRect().width),
            cells: cells.map((td) => ({
                text: td.textContent.trim().slice(0, 24),
                width: td.getBoundingClientRect().width,
                height: td.getBoundingClientRect().height,
                lines: lineCount(td),
                codeLines: Array.from(td.querySelectorAll('code')).map((code) => code.getClientRects().length),
            })),
        };
    });
}

test('390px: table keeps its content width and scrolls sideways instead of squeezing cells vertically', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openTable(page);
    const m = await tableMetrics(page);

    expect(m.bodyOverflow, 'the page itself must not overflow sideways').toBeLessThanOrEqual(1);
    expect(m.tableWidth, 'the table should keep its content width').toBeGreaterThan(m.wrapClientWidth + 50);
    expect(m.wrapScrollWidth, 'table-wrap scrolls horizontally').toBeGreaterThan(m.wrapClientWidth + 50);
    expect(m.headers[0], 'the first column must not collapse to a few characters').toBeGreaterThanOrEqual(80);

    /* short Korean labels stay on one line (before the fix the first column was 50px and wrapped 한 글자씩 7줄) */
    expect(m.cells[0].lines, '인라인 코드').toBe(1);
    expect(m.cells[3].lines, '가로 스크롤 유지').toBe(1);
    /* inline code tokens are not split across lines */
    for (const cell of m.cells) {
        for (const lines of cell.codeLines) expect(lines).toBe(1);
    }

    const scrolled = await page.evaluate(() => {
        const wrap = document.querySelector('#article .table-wrap');
        wrap.scrollLeft = 100;
        return wrap.scrollLeft;
    });
    expect(scrolled, 'the wrap can actually scroll').toBeGreaterThan(0);
});

test('1280px: short columns keep their width, no fixed cell max-width is applied, inline code stays on one line', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await openTable(page);
    const m = await tableMetrics(page);

    expect(m.bodyOverflow).toBeLessThanOrEqual(1);
    expect(m.headers[0]).toBeGreaterThanOrEqual(80);
    expect(m.cells[0].lines, '인라인 코드').toBe(1);
    expect(m.cells[3].lines, '가로 스크롤 유지').toBe(1);
    expect(m.wrapScrollWidth, 'a wide table scrolls inside table-wrap instead of widening the page').toBeGreaterThan(m.wrapClientWidth + 50);
    const maxWidths = await page.evaluate(() => Array.from(document.querySelectorAll('#article td')).map((td) => getComputedStyle(td).maxWidth));
    for (const value of maxWidths) expect(value, 'no hard-coded td max-width').toBe('none');
    for (const cell of m.cells) {
        for (const lines of cell.codeLines) expect(lines, `${cell.text} code`).toBe(1);
    }
});

test('print media: the table fits the page width and cells are allowed to wrap', async ({ page }) => {
    await page.setViewportSize({ width: 688, height: 900 });
    await openTable(page);
    await page.emulateMedia({ media: 'print' });
    const m = await tableMetrics(page);

    expect(m.wrapScrollWidth, 'no clipped overflow when printed').toBeLessThanOrEqual(m.wrapClientWidth + 1);
    expect(m.tableWidth).toBeLessThanOrEqual(688 + 1);
    const tdStyle = await page.evaluate(() => {
        const style = getComputedStyle(document.querySelector('#article td'));
        return { whiteSpace: style.whiteSpace, overflowWrap: style.overflowWrap, maxWidth: style.maxWidth };
    });
    expect(tdStyle.whiteSpace).toBe('normal');
    expect(tdStyle.overflowWrap).toBe('break-word');
    expect(tdStyle.maxWidth).toBe('none');
});
