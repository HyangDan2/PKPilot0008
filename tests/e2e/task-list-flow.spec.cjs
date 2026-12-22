/* Playwright E2E — task list items keep normal inline flow (PKPilot0008 checklist fix).
   A checklist line such as section 5 "Addendum A" mixes inline `code`, **strong** and
   parentheses; li.task-item must stay a block-flow list item with only the checkbox taken
   out of flow, never a flex container that turns each inline token into its own column.
   Run with `npm run test:e2e` (config in playwright.config.cjs). */
'use strict';

const { test, expect } = require('@playwright/test');

const DOC_URL = 'http://127.0.0.1:8123/tests/fixtures/task-list-flow.md';
const FIXTURE_NAME = 'task-list-flow.md';

async function openFixture(page, width, height) {
    await page.setViewportSize({ width, height });
    await page.goto(`/?url=${encodeURIComponent(DOC_URL)}`);
    await expect(page.locator('#fileName')).toHaveText(FIXTURE_NAME);
    await expect(page.locator('#article h2', { hasText: 'Addendum A' })).toBeVisible();
}

function taskMetrics(page) {
    return page.evaluate(() => {
        const rect = (el) => el.getBoundingClientRect();
        const firstTextRect = (li) => {
            const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walker.nextNode())) {
                const value = node.nodeValue;
                if (!value.trim()) continue;
                /* measure the first visible character, not the collapsed leading space */
                const start = value.search(/\S/);
                const range = document.createRange();
                range.setStart(node, start);
                range.setEnd(node, start + 1);
                const r = range.getBoundingClientRect();
                if (r.height > 0) return r;
                range.selectNodeContents(node);
                if (range.getClientRects().length) return range.getClientRects()[0];
            }
            return null;
        };
        const heads = [...document.querySelectorAll('#article h2')];
        const section = (match) => {
            const h = heads.find((x) => match.test(x.textContent));
            if (!h) return null;
            let node = h.nextElementSibling;
            while (node && !/^(UL|OL)$/.test(node.tagName)) node = node.nextElementSibling;
            return node;
        };
        const describeLi = (li) => {
                const cs = getComputedStyle(li);
                const lr = rect(li);
                const box = li.querySelector(':scope > input[type="checkbox"], :scope > p > input[type="checkbox"]');
                const br = box ? rect(box) : null;
                const tr = firstTextRect(li);
                const inlineTokens = [...li.querySelectorAll('code, strong, em')].map((el) => ({
                    tag: el.tagName,
                    display: getComputedStyle(el).display,
                    whiteSpace: getComputedStyle(el).whiteSpace,
                    overflowX: getComputedStyle(el).overflowX,
                    scrollableX: el.scrollWidth > el.clientWidth + 1,
                    lineBoxes: el.getClientRects().length,
                }));
                return {
                    className: li.className,
                    display: cs.display,
                    position: cs.position,
                    paddingLeft: cs.paddingLeft,
                    width: Math.round(lr.width),
                    height: Math.round(lr.height),
                    left: Math.round(lr.left),
                    checkbox: br ? {
                        left: Math.round(br.left - lr.left),
                        right: Math.round(br.right - lr.left),
                        top: Math.round(br.top - lr.top),
                        centerOffsetFromFirstLine: tr
                            ? Math.round((br.top + br.bottom) / 2 - (tr.top + tr.height / 2))
                            : null,
                    } : null,
                    firstTextLeft: tr ? Math.round(tr.left - lr.left) : null,
                    inlineTokens,
                    nestedListLeft: (() => {
                        const nested = li.querySelector(':scope > ul, :scope > ol');
                        return nested ? Math.round(rect(nested).left - lr.left) : null;
                    })(),
                };
        };
        const describeList = (list) => {
            if (!list) return null;
            return [...list.children].filter((c) => c.tagName === 'LI').map(describeLi);
        };
        const sec5List = section(/Addendum A/);
        const sec5 = describeList(sec5List);
        const sec6 = describeList(section(/느슨한 체크리스트/));
        const sec5Nested = sec5List
            ? [...sec5List.querySelectorAll(':scope > li > ul > li, :scope > li > ol > li')].map(describeLi)
            : [];

        const inlineCodes = [...document.querySelectorAll('#article code')].filter((c) => !c.closest('pre'));
        const h7 = heads.find((x) => /7\./.test(x.textContent));
        const wrap7 = h7 ? h7.nextElementSibling : null;
        return {
            bodyOverflowX: document.documentElement.scrollWidth - window.innerWidth,
            sec5,
            sec5Nested,
            sec6,
            allInlineCode: inlineCodes.map((c) => ({
                display: getComputedStyle(c).display,
                whiteSpace: getComputedStyle(c).whiteSpace,
                overflowX: getComputedStyle(c).overflowX,
                scrollableX: c.scrollWidth > c.clientWidth + 1,
            })),
            table7: wrap7 ? {
                wrapClientWidth: wrap7.clientWidth,
                wrapScrollWidth: wrap7.scrollWidth,
                code: [...wrap7.querySelectorAll('code')].map((c) => ({
                    display: getComputedStyle(c).display,
                    overflowX: getComputedStyle(c).overflowX,
                    scrollableX: c.scrollWidth > c.clientWidth + 1,
                })),
            } : null,
        };
    });
}

function assertListFlow(items, label, minItems = 5) {
    expect(items, `${label}: task list should exist`).toBeTruthy();
    expect(items.length, `${label}: item count`).toBeGreaterThanOrEqual(minItems);

    for (const [i, item] of items.entries()) {
        if (item.className.includes('task-item')) {
            expect(item.display, `${label} #${i}: li.task-item must not be a flex container`).not.toBe('flex');
            expect(item.display, `${label} #${i}: li.task-item stays a block-flow list item`).toBe('list-item');
            expect(item.position, `${label} #${i}: positioned so the checkbox can sit in the padding`).toBe('relative');
            expect(item.paddingLeft, `${label} #${i}: room for the checkbox`).toBe('23px');
            expect(item.checkbox, `${label} #${i}: task item carries its checkbox`).toBeTruthy();
            /* checkbox sits in the left padding, never over the text */
            expect(item.checkbox.left, `${label} #${i}: checkbox starts at the left edge`).toBeGreaterThanOrEqual(0);
            expect(item.checkbox.right, `${label} #${i}: checkbox stays inside the padding gutter`).toBeLessThanOrEqual(22);
            expect(item.firstTextLeft, `${label} #${i}: text starts after the checkbox gutter`).toBeGreaterThanOrEqual(22);
            expect(Math.abs(item.checkbox.centerOffsetFromFirstLine), `${label} #${i}: checkbox aligns with the first line`)
                .toBeLessThanOrEqual(5);
            for (const token of item.inlineTokens) {
                expect(token.display, `${label} #${i}: ${token.tag} flows inline, not as its own block column`).toBe('inline');
                expect(token.whiteSpace, `${label} #${i}: ${token.tag} is normal inline wrapping`).toBe('normal');
                expect(token.overflowX, `${label} #${i}: ${token.tag} has no internal horizontal scrollbar`).toBe('visible');
                expect(token.scrollableX, `${label} #${i}: ${token.tag} does not scroll sideways`).toBe(false);
            }
        } else {
            /* plain li inside a task list keeps the normal list-item flow without the gutter */
            expect(item.display, `${label} #${i}: plain li stays list-item`).toBe('list-item');
            expect(item.checkbox, `${label} #${i}: plain li has no checkbox`).toBeNull();
        }
    }
}

test('390px: section 5 checklist flows as paragraphs and nested/loose task lists stay aligned', async ({ page }) => {
    await openFixture(page, 390, 844);
    const m = await taskMetrics(page);

    expect(m.bodyOverflowX, 'page must not overflow sideways').toBeLessThanOrEqual(1);
    assertListFlow(m.sec5, '390 section 5');

    /* nested task list: its items align relative to themselves and are indented under the parent */
    const outer = m.sec5.find((item) => item.nestedListLeft !== null);
    expect(outer, 'the parent item contains a nested list').toBeTruthy();
    expect(outer.nestedListLeft, 'nested list is indented in the flow').toBeGreaterThan(0);
    expect(m.sec5Nested.length, 'nested task items exist').toBe(2);
    assertListFlow(m.sec5Nested, '390 nested list', 2);
    expect(m.sec5Nested[0].left, 'nested item is indented from the parent item').toBeGreaterThan(outer.left);

    /* loose task list (paragraph-wrapped items) gets the same checkbox gutter */
    assertListFlow(m.sec6, '390 loose list', 2);

    /* every inline code token on the page is plain inline flow with no horizontal scrollbar */
    expect(m.allInlineCode.length).toBeGreaterThan(10);
    for (const code of m.allInlineCode) {
        expect(code.display, 'inline code is inline').toBe('inline');
        expect(code.whiteSpace, 'inline code wraps normally').toBe('normal');
        expect(code.overflowX, 'inline code never gets its own horizontal scroll').toBe('visible');
        expect(code.scrollableX, 'inline code is not a scroll container').toBe(false);
        }

    /* section 7 table: inline code inside cells stays inline, table scrolls in its own wrap */
    expect(m.table7).toBeTruthy();
    expect(m.table7.wrapScrollWidth, 'wide table scrolls inside .table-wrap').toBeGreaterThan(m.table7.wrapClientWidth + 20);
    for (const code of m.table7.code) {
        expect(code.display, 'table inline code is inline').toBe('inline');
        expect(code.overflowX, 'table inline code has no horizontal scrollbar').toBe('visible');
        expect(code.scrollableX).toBe(false);
    }
});

test('1280px: section 5 checklist items keep one paragraph flow instead of stretched flex columns', async ({ page }) => {
    await openFixture(page, 1280, 900);
    const m = await taskMetrics(page);

    expect(m.bodyOverflowX).toBeLessThanOrEqual(1);
    assertListFlow(m.sec5, '1280 section 5');
    assertListFlow(m.sec6, '1280 loose list', 2);

    /* multi-token line: the inline tokens sit on the same first line as the surrounding text */
    const sameLine = await page.evaluate(() => {
        const li = [...document.querySelectorAll('#article .task-item')]
            .find((item) => item.textContent.includes('기능 페이지에서 7개 명령'));
        if (!li) return null;
        const liRect = li.getBoundingClientRect();
        const firstTop = (() => {
            const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
            let n;
            while ((n = walker.nextNode())) {
                if (!n.nodeValue.trim()) continue;
                const r = document.createRange();
                r.setStart(n, 0);
                r.setEnd(n, 1);
                const b = r.getBoundingClientRect();
                if (b.height > 0) return b.top;
            }
            return null;
        })();
        const tokens = [...li.querySelectorAll('code, strong')];
        return {
            height: Math.round(liRect.height),
            firstLineTokens: tokens.filter((t) => Math.abs(t.getBoundingClientRect().top - firstTop) < 14).length,
            totalTokens: tokens.length,
            width: Math.round(liRect.width),
        };
    });
    expect(sameLine).toBeTruthy();
    expect(sameLine.width, 'item spans the full content width').toBeGreaterThan(600);
    expect(sameLine.firstLineTokens, 'several inline tokens share the first line').toBeGreaterThan(1);
    expect(sameLine.height, 'item is a few wrapped lines, not a tall multi-column block').toBeLessThan(150);
});
