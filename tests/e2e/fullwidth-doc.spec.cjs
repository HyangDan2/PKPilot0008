/* Playwright E2E — PC full-width document layout & header wrapping (PKPilot0008).
   The document pane runs to the viewport edge with only the side padding left;
   .doc-inner, .markdown-body and .doc-summary keep no 960px/64ch measure cap,
   and .doc-title/.doc-summary wrap Korean text with the same keep-all rules as
   .markdown-body. The standalone HTML export keeps no 760px cap either.
   Run with `npm run test:e2e` (config in playwright.config.cjs). */
'use strict';

const fs = require('node:fs');
const { test, expect } = require('@playwright/test');

const DOC_URL = 'http://127.0.0.1:8123/tests/fixtures/fullwidth-doc.md';
const FIXTURE_NAME = 'fullwidth-doc.md';
const DOC_TITLE = 'PO UAT Checklist — CHAI / CH2AI v0.3.0-rc.5 (Windows x64)';

async function openFixture(page, width, height) {
    await page.setViewportSize({ width, height });
    await page.goto(`/?url=${encodeURIComponent(DOC_URL)}`);
    await expect(page.locator('#fileName')).toHaveText(FIXTURE_NAME);
    await expect(page.locator('#docTitle')).toHaveText(DOC_TITLE);
    await expect(page.locator('#docSummary')).toBeVisible();
    await expect(page.locator('#article .table-wrap table td').first()).toBeVisible();
}

function layoutMetrics(page) {
    return page.evaluate(() => {
        const doc = document.querySelector('#doc');
        const inner = document.querySelector('.doc-inner');
        const body = document.querySelector('#article.markdown-body');
        const title = document.querySelector('#docTitle');
        const summary = document.querySelector('#docSummary');
        const wrap = document.querySelector('#article .table-wrap');
        const table = wrap ? wrap.querySelector('table') : null;
        const cs = (el) => getComputedStyle(el);
        const docRect = doc.getBoundingClientRect();
        const innerRect = inner.getBoundingClientRect();
        const bodyRect = body.getBoundingClientRect();
        const summaryRect = summary.getBoundingClientRect();
        const titleRect = title.getBoundingClientRect();
        const padL = parseFloat(cs(inner).paddingLeft);
        const padR = parseFloat(cs(inner).paddingRight);
        const available = doc.clientWidth - padL - padR;
        return {
            docClientWidth: doc.clientWidth,
            docScrollWidth: doc.scrollWidth,
            innerMaxWidth: cs(inner).maxWidth,
            innerOffsetWidth: inner.offsetWidth,
            innerRectWidth: Math.round(innerRect.width),
            innerLeft: Math.round(innerRect.left - docRect.left),
            innerPadL: Math.round(padL),
            innerPadR: Math.round(padR),
            bodyMaxWidth: cs(body).maxWidth,
            bodyOffsetWidth: body.offsetWidth,
            bodyRectWidth: Math.round(bodyRect.width),
            availableWidth: available,
            summaryMaxWidth: cs(summary).maxWidth,
            summaryRectWidth: Math.round(summaryRect.width),
            summaryLeft: Math.round(summaryRect.left - bodyRect.left),
            titleRectWidth: Math.round(titleRect.width),
            titleWordBreak: cs(title).wordBreak,
            titleOverflowWrap: cs(title).overflowWrap,
            summaryWordBreak: cs(summary).wordBreak,
            summaryOverflowWrap: cs(summary).overflowWrap,
            pageOverflowX: document.documentElement.scrollWidth - window.innerWidth,
            docOverflowX: doc.scrollWidth - doc.clientWidth,
            table: table ? {
                wrapClientWidth: wrap.clientWidth,
                wrapScrollWidth: wrap.scrollWidth,
                tableWidth: Math.round(table.getBoundingClientRect().width),
            } : null,
        };
    });
}

function assertFullWidth(m, label) {
    expect(m.innerMaxWidth, `${label}: .doc-inner has no 960px measure cap`).toBe('none');
    expect(m.bodyMaxWidth, `${label}: .markdown-body has no 960px measure cap`).toBe('none');
    expect(m.summaryMaxWidth, `${label}: .doc-summary has no 64ch cap`).toBe('none');

    /* the frame runs to the pane edge, only the side padding is left */
    expect(Math.abs(m.innerOffsetWidth - m.docClientWidth), `${label}: .doc-inner fills .doc`).toBeLessThanOrEqual(1);
    expect(m.innerLeft, `${label}: .doc-inner starts at the pane edge`).toBe(0);
    /* running text occupies the whole padded area (no 960px column in the middle) */
    expect(Math.abs(m.bodyOffsetWidth - m.availableWidth), `${label}: .markdown-body fills the padded pane`).toBeLessThanOrEqual(1);
    expect(m.bodyOffsetWidth / m.docClientWidth, `${label}: body takes the pane width minus padding`).toBeGreaterThan(0.88);
    /* the summary starts at the body edge and spans its full width instead of stopping at 64ch */
    expect(m.summaryLeft, `${label}: .doc-summary aligns with the body`).toBe(0);
    expect(Math.abs(m.summaryRectWidth - m.bodyRectWidth), `${label}: .doc-summary spans the body width`).toBeLessThanOrEqual(1);
    expect(Math.abs(m.titleRectWidth - m.bodyRectWidth), `${label}: .doc-title spans the body width`).toBeLessThanOrEqual(1);

    /* Korean wrapping rules match .markdown-body on the title and summary */
    expect(m.titleWordBreak, `${label}: .doc-title word-break`).toBe('keep-all');
    expect(m.titleOverflowWrap, `${label}: .doc-title overflow-wrap`).toBe('break-word');
    expect(m.summaryWordBreak, `${label}: .doc-summary word-break`).toBe('keep-all');
    expect(m.summaryOverflowWrap, `${label}: .doc-summary overflow-wrap`).toBe('break-word');

    /* nothing pushes the page or the pane sideways */
    expect(m.pageOverflowX, `${label}: page must not overflow sideways`).toBeLessThanOrEqual(1);
    expect(m.docOverflowX, `${label}: document pane must not overflow sideways`).toBeLessThanOrEqual(1);
}

test('1920px: document fills the wide pane with side padding only, no 960px/64ch cap', async ({ page }) => {
    await openFixture(page, 1920, 1080);
    const m = await layoutMetrics(page);

    assertFullWidth(m, '1920');
    expect(m.bodyOffsetWidth, '1920: body is wider than the old 960px measure').toBeGreaterThan(1200);
    expect(m.innerPadL, '1920: side padding stays at the clamp max').toBe(52);
    expect(m.innerPadR, '1920: side padding stays at the clamp max').toBe(52);

    /* a wide viewport has room for the table: it fills the wrap and does not scroll sideways */
    expect(m.table).toBeTruthy();
    expect(Math.abs(m.table.tableWidth - m.table.wrapClientWidth), '1920: table fills the wrap via min-width:100%').toBeLessThanOrEqual(1);
    expect(m.table.wrapScrollWidth, '1920: wide screen needs no table scroll').toBeLessThanOrEqual(m.table.wrapClientWidth + 1);
});

test('1440px: PC layout fills the pane and keeps the side padding', async ({ page }) => {
    await openFixture(page, 1440, 900);
    const m = await layoutMetrics(page);

    assertFullWidth(m, '1440');
    expect(m.bodyOffsetWidth, '1440: body is wider than the old 960px measure').toBeGreaterThan(1000);
    expect(m.innerPadL, '1440: clamp side padding').toBe(Math.round(1440 * 0.034));
    expect(m.innerPadR, '1440: clamp side padding').toBe(m.innerPadL);
});

test('390px: mobile keeps its 15px side padding and the full-width rules without overflow', async ({ page }) => {
    await openFixture(page, 390, 844);
    const m = await layoutMetrics(page);

    assertFullWidth(m, '390');
    expect(m.innerPadL, '390: mobile side padding stays 15px').toBe(15);
    expect(m.innerPadR, '390: mobile side padding stays 15px').toBe(15);

    /* narrow screen keeps horizontal table scrolling */
    expect(m.table).toBeTruthy();
    expect(m.table.wrapScrollWidth, '390: wide table still scrolls inside .table-wrap').toBeGreaterThan(m.table.wrapClientWidth + 20);
});

test('help dialog lede has no 64ch cap', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.locator('#btnHelp').click();
    await expect(page.locator('#helpDialog')).toBeVisible();
    const maxWidths = await page.evaluate(() => [...document.querySelectorAll('.help-lede')].map((el) => getComputedStyle(el).maxWidth));
    expect(maxWidths.length).toBeGreaterThan(0);
    for (const value of maxWidths) expect(value, '.help-lede has no 64ch cap').toBe('none');
});

test('standalone HTML export drops the 760px cap and mirrors full-width + keep-all wrapping', async ({ page }) => {
    await openFixture(page, 1440, 900);
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.evaluate(() => window.HD2Viewer.exportHtml()),
    ]);
    const html = fs.readFileSync(await download.path(), 'utf8');

    expect(html, 'no 760px measure cap remains in the export').not.toContain('760px');
    expect(html, 'main spans the full padded width').toMatch(/main\{max-width:none;width:100%;margin:0\}/);
    expect(html, 'footer spans the full padded width').toMatch(/footer\{[^}]*margin:56px 0 0;max-width:none;width:100%/);
    expect(html, 'export body keeps keep-all + break-word').toMatch(/body\{[^}]*word-break:keep-all;overflow-wrap:break-word/);
    expect(html, 'export headings keep keep-all + break-word').toMatch(/h1,h2,h3,h4\{[^}]*word-break:keep-all;overflow-wrap:break-word/);
    /* task list flow and inline code rules from PR #24 stay intact */
    expect(html).toContain('.task-list li.task-item{position:relative;padding-left:23px}');
    expect(html).toMatch(/pre code\{[^}]*white-space:pre\}/);
});
