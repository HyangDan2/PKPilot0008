/* Playwright E2E — document tools moved into the title bar and the open icon.
   Run with `npm run test:e2e` (config in playwright.config.cjs). */
'use strict';

const { test, expect } = require('@playwright/test');

test('document tools live in the header right cluster, in order, with the divider before app tools', async ({ page }) => {
    await page.goto('/');

    await expect(page.locator('.io-bar')).toHaveCount(0);

    const order = await page.locator('.header-actions > *').evaluateAll((nodes) => nodes.map((node) => {
        if (node.id === 'btnSettings' || node.id === 'btnHelp' || node.id === 'btnTheme') return node.id;
        if (node.classList.contains('header-div')) return 'divider';
        if (node.classList.contains('menu-wrap')) return 'btnPortalMenu';
        if (node.classList.contains('action-wrap')) return node.querySelector('button').id;
        return node.id || node.className;
    }));
    expect(order).toEqual([
        'btnOpenMenu', 'btnLoadDialog', 'btnShare', 'btnExportMenu',
        'divider',
        'btnSettings', 'btnHelp', 'btnTheme', 'btnPortalMenu',
    ]);

    /* the hidden file inputs stay in the DOM for the folder/file pickers */
    await expect(page.locator('main #fileInput')).toHaveCount(1);
    await expect(page.locator('main #folderInput')).toHaveCount(1);
    await expect(page.locator('main #imageInput')).toHaveCount(1);
    await expect(page.locator('#openMenu')).toHaveCount(1);
    await expect(page.locator('#exportMenu')).toHaveCount(1);
});

test('open menu button and folder item use folder icons instead of the old down-arrow glyph', async ({ page }) => {
    await page.goto('/');

    const openSvg = await page.locator('#btnOpenMenu svg').innerHTML();
    const folderSvg = await page.locator('#btnOpenFolder svg').innerHTML();

    /* the old folder-with-download-arrow paths are gone */
    expect(openSvg).not.toContain('M10 9.4v4.2');
    expect(openSvg).not.toContain('M7.9 11.5 10 13.6l2.1-2.1');
    expect(folderSvg).not.toContain('M10 9.4v4.2');
    expect(folderSvg).not.toContain('M7.9 11.5 10 13.6l2.1-2.1');

    /* the open trigger mirrors the open-folder glyph of "파일 열기"; the folder item has a plus */
    const fileSvg = await page.locator('#btnOpenFile svg').innerHTML();
    expect(openSvg).toBe(fileSvg);
    expect(folderSvg).toContain('M10 9.2v4.2M7.9 11.3h4.2');
});

test('drop-down menus stay inside the viewport at 1440px, 390px and 320px and no header overflow appears', async ({ page }) => {
    for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/');

        const headerFit = await page.evaluate(() => {
            const inner = document.querySelector('.header-inner');
            const actions = document.querySelector('.header-actions').getBoundingClientRect();
            return {
                scrollW: inner.scrollWidth,
                clientW: inner.clientWidth,
                actionsLeft: actions.left,
                actionsRight: actions.right,
                docOverflow: document.documentElement.scrollWidth - window.innerWidth,
            };
        });
        expect(headerFit.scrollW, `header inner overflow at ${width}px`).toBeLessThanOrEqual(headerFit.clientW);
        expect(headerFit.actionsLeft).toBeGreaterThanOrEqual(0);
        expect(headerFit.actionsRight).toBeLessThanOrEqual(width);
        expect(headerFit.docOverflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);

        for (const [trigger, menu] of [['#btnOpenMenu', '#openMenu'], ['#btnExportMenu', '#exportMenu']]) {
            await page.locator(trigger).click();
            await expect(page.locator(menu)).toBeVisible();
            const box = await page.locator(menu).evaluate((node) => {
                const rect = node.getBoundingClientRect();
                return { left: rect.left, right: rect.right, top: rect.top, vw: window.innerWidth };
            });
            expect(box.left, `${menu} clipped left at ${width}px`).toBeGreaterThanOrEqual(0);
            expect(box.right, `${menu} clipped right at ${width}px`).toBeLessThanOrEqual(box.vw);
            expect(box.top, `${menu} overlaps the header at ${width}px`).toBeGreaterThanOrEqual(52);
            await page.keyboard.press('Escape');
            await expect(page.locator(menu)).toBeHidden();
        }
    }
});

test('removing the toolbar row recovers vertical space below the title bar', async ({ page }) => {
    for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto('/');
        const heights = await page.evaluate(() => {
            const header = document.querySelector('.site-header').getBoundingClientRect();
            const docBar = document.querySelector('.doc-bar').getBoundingClientRect();
            const docLayout = document.querySelector('.doc-layout').getBoundingClientRect();
            const io = document.querySelector('.io-bar');
            return {
                headerBottom: header.bottom,
                docBarTop: docBar.top,
                docBarHeight: docBar.height,
                docLayoutTop: docLayout.top,
                hasIoBar: Boolean(io),
            };
        });
        expect(heights.hasIoBar).toBe(false);
        /* the doc bar sits directly under the title bar and the document starts right below it */
        expect(Math.abs(heights.docBarTop - heights.headerBottom)).toBeLessThanOrEqual(1);
        expect(Math.abs(heights.docLayoutTop - (heights.headerBottom + heights.docBarHeight))).toBeLessThanOrEqual(1);
        /* 52px header + 34px (PC) / 43px (mobile) doc bar — the old 49–51px io-bar row is gone */
        expect(heights.docLayoutTop).toBeLessThanOrEqual(width === 1440 ? 87 : 96);
    }
});
