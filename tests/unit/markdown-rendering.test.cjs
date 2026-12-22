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

test('index.html cache-busting queries point at the markdown-parity build', () => {
    assert.match(indexHtml, /style\.css\?v=20261222-markdown-parity/);
    assert.match(indexHtml, /app\.js\?v=20261222-markdown-parity/);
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
