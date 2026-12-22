'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const styleCss = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const markdownit = require('../../js/vendor/markdown-it.min.js');

test('markdown-it uses typographer:false like the SlideDeck renderer', () => {
    assert.match(appJs, /typographer:\s*false/);
    assert.doesNotMatch(appJs, /typographer:\s*true/);
});

test('no hard-coded table cell width remains in the stylesheet or standalone export', () => {
    assert.doesNotMatch(styleCss, /max-width:\s*30rem/);
    assert.doesNotMatch(appJs, /max-width:\s*30rem/);
    assert.match(styleCss, /\.markdown-body\s*\{[^}]*word-break:\s*keep-all/);
    assert.match(styleCss, /\.markdown-body\s*\{[^}]*overflow-wrap:\s*break-word/);
    assert.match(appJs, /body\{[^}]*word-break:keep-all/);
});

test('index.html cache-busting queries point at the fullwidth-doc build', () => {
    assert.match(indexHtml, /style\.css\?v=20261222-fullwidth-doc/);
    assert.match(indexHtml, /app\.js\?v=20261222-fullwidth-doc/);
});

test('document measure is released: full-width doc-inner/markdown-body/summary and keep-all header wrapping', () => {
    assert.doesNotMatch(styleCss, /--measure:\s*960px/);
    assert.doesNotMatch(styleCss, /64ch/);
    assert.match(styleCss, /\.doc-inner\s*\{[^}]*max-width:\s*none/);
    assert.match(styleCss, /\.markdown-body\s*\{[^}]*max-width:\s*none/);
    assert.match(styleCss, /\.doc-summary\s*\{[^}]*max-width:\s*none/);
    assert.match(styleCss, /\.doc-title\s*\{[^}]*word-break:\s*keep-all[^}]*overflow-wrap:\s*break-word/);
    assert.match(styleCss, /\.doc-summary\s*\{[^}]*word-break:\s*keep-all[^}]*overflow-wrap:\s*break-word/);
    assert.match(styleCss, /\.help-lede\s*\{[^}]*max-width:\s*none/);
    /* the TOC sidebar width stays untouched */
    assert.match(styleCss, /--toc-w:\s*264px/);
});

test('standalone HTML export has no 760px cap and mirrors full-width + keep-all/break-word', () => {
    assert.doesNotMatch(appJs, /max-width:\s*760px/);
    assert.match(appJs, /main\{max-width:none;width:100%;margin:0\}/);
    assert.match(appJs, /footer\{[^}]*margin:56px 0 0;max-width:none;width:100%/);
    assert.match(appJs, /body\{[^}]*word-break:keep-all;overflow-wrap:break-word/);
    assert.match(appJs, /h1,h2,h3,h4\{[^}]*word-break:keep-all;overflow-wrap:break-word/);
});

test('inline code is plain inline flow (no nowrap, no inline-block scrollbar) in stylesheet and standalone export', () => {
    assert.doesNotMatch(styleCss, /\.markdown-body\s+code\s*\{[^}]*white-space:\s*nowrap/);
    assert.doesNotMatch(styleCss, /:not\(pre\)\s*>\s*code/);
    assert.doesNotMatch(styleCss, /\.markdown-body\s+code\s*\{[^}]*overflow-x:\s*auto/);
    assert.match(styleCss, /\.markdown-body\s+pre\s+code\s*\{[^}]*white-space:\s*pre/);
    assert.match(styleCss, /\.markdown-body\s+\.table-wrap\s*\{[^}]*overflow-x:\s*auto/);

    assert.doesNotMatch(appJs, /:not\(pre\)>code\{display:inline-block/);
    assert.doesNotMatch(appJs, /:not\(pre\)>code/);
    assert.doesNotMatch(appJs, /code\{font-family:[^}]*white-space:nowrap/);
    assert.match(appJs, /pre code\{[^}]*white-space:pre\}/);
});

test('task list items use block flow and keep the checkbox in the left padding (not flex)', () => {
    assert.doesNotMatch(styleCss, /\.task-list\s+li\s*\{[^}]*display:\s*flex/);
    assert.match(styleCss, /\.task-list\s+li\.task-item\s*\{[^}]*position:\s*relative[^}]*padding-left:\s*23px/);
    assert.match(styleCss, /\.task-list\s+li\.task-item\s*>\s*input\[type="checkbox"\][^{]*\{[^}]*position:\s*absolute[^}]*left:\s*0/);
    assert.match(appJs, /\.task-list li\.task-item\{position:relative;padding-left:23px\}/);
    assert.match(appJs, /input\[type=checkbox\]\{position:absolute;left:0/);
});

test('markdown-it with typographer:false keeps straight quotes, brackets and code intact', () => {
    const md = markdownit({ html: true, linkify: true, typographer: false });
    const html = md.render("'single' \"double\" [태그] [링크](https://example.com) `[x]`");
    assert.match(html, /'single'/);
    assert.match(html, /&quot;double&quot;/);
    assert.match(html, /\[태그\]/);
    assert.match(html, /<a href="https:\/\/example\.com">링크<\/a>/);
    assert.match(html, /<code>\[x\]<\/code>/);
    assert.doesNotMatch(html, /[\u2018\u2019\u201c\u201d]/);

    /* the old typographer:true setting is what turned straight quotes curly */
    const curly = markdownit({ typographer: true }).render("'single'");
    assert.match(curly, /[\u2018\u2019]/);
});
