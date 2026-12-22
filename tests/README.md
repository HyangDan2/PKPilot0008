# Tests — HD2Markdown Viewer

The page is static and has no build step; the tests run against the files as they are served.

## Unit — `tests/unit/`

```
npm test        # node --test tests/unit/*.test.cjs
```

`paths.test.cjs` loads `js/paths.js` directly (it exports through `module.exports` for Node and
`window.HD2Paths` for the page), so no browser or dependency is involved. It covers
`normalizePath`, `dirnameOf`/`basenameOf`, `resolveRelativePath` (`../`, `./`, leading `/`, too many
`..`, remote and inline sources, percent-encoding) and `findInLocalMap` (path before suffix, suffix
before the bare file name).

`markdown-rendering.test.cjs` is a static contract check: `typographer: false`, no hard-coded
`30rem` cell width, `word-break: keep-all` on `.markdown-body` and the standalone export, plain
inline-flow code (no `nowrap`/`inline-block` scrollbar), block-flow `.task-list li.task-item` with
the checkbox in the padding, no 960px/64ch measure cap on `.doc-inner`/`.markdown-body`/
`.doc-summary`/`.help-lede` with keep-all title/summary wrapping, the standalone export without a
760px cap, the cache-busting query strings, plus a vendored `markdown-it` check that straight
quotes, brackets and inline code stay intact with `typographer: false`.

## E2E — `tests/e2e/`

```
npm install
npm run test:e2e
```

`playwright.config.cjs` starts `tests/serve.cjs` (a dependency-free static server on :8123) and runs
`assets.spec.cjs` in Chromium. `PW_CHROMIUM` points the run at a browser outside Playwright's cache.

| spec | what it holds |
| --- | --- |
| viewer boots | sample document renders, TOC built, no console errors |
| folder open | `webkitdirectory` input loads `folder/posts/doc.md` and its `../assets`, `../images`, `./`, `/assets` images; two documents → the first in path order opens |
| lone document | `doc.md` alone shows the notice for 4 missing images, keeps `src` empty, never requests `https://hyangdan2.github.io/...` |
| add images later | adding the images fills them in and hides the notice |
| folder drop | a synthetic `DataTransfer` with `webkitGetAsEntry()` directory entries is walked in batches; `fullPath` becomes `docPath`/`folderRoot`, images resolve, notice hidden |
| HTML export | saved HTML carries the local images as `data:image/png;base64` |
| ZIP export | `buildZipBundle` packages `../assets` images into `assets/` and rewrites the body |
| `?url=` document | a URL document still resolves `./img/dot.png` against its own address |
| 320px layout | the folder button stays visible with no horizontal overflow at 390px and 320px |
| table scroll | a table keeps its content width, scrolls sideways at 390px instead of squeezing cell text one character per line, applies no fixed cell max-width, and inline code stays on one line; print width fits the page |
| rendering parity | `typographer: false` keeps straight quotes, brackets (`[공지]`/`[x]`), links and task lists intact; `word-break: keep-all` covers body, lists, quotes and table cells without mid-word breaks; inline code is plain inline flow (`display: inline`, `white-space: normal`, `overflow-x: visible`) with no scrollbar while fenced code keeps `pre`; standalone HTML export mirrors it without a hard-coded cell width |
| task list flow | section 5 "Addendum A" style checklist lines mixing inline `code`, `strong` and parentheses keep one paragraph flow: `li.task-item` is a `list-item` (never flex), its checkbox sits in the 23px left gutter aligned with the first line, nested and loose task lists align the same way, and no inline code token gets a horizontal scrollbar; standalone export carries the same task-list CSS |
| icon toolbar | document tools (열기 · 기존 글 불러오기 · 원본 링크 복사 · 내보내기) sit in the header right cluster with a divider before the app tools, the open trigger/folder item use folder glyphs (no down-arrow), drop-down menus stay inside the viewport at 1440/390/320px with no header overflow, and the removed `.io-bar` row returns 49–51px of vertical space |
| fullwidth doc | the document pane runs edge to edge with only the side padding left: `.doc-inner`, `.markdown-body` and `.doc-summary` have `max-width: none` and fill the pane at 1920px and 1440px (and keep the 15px padding at 390px), `.doc-title`/`.doc-summary` use `keep-all`/`break-word`, wide tables fill the wrap while narrow screens still scroll, `.help-lede` has no 64ch cap, and the standalone HTML export drops its 760px cap |

Fixtures:

```
fixtures/relative-doc.md          ?url= document with ./img/dot.png
fixtures/img/dot.png
fixtures/folder/posts/doc.md      ../assets, ../images, ./ and /assets references
fixtures/folder/posts/zz-another.md
fixtures/folder/posts/same-folder.png
fixtures/folder/assets/sample.png
fixtures/folder/assets/second.png
fixtures/folder/images/local.png
fixtures/table-scroll.md          table-scroll.spec.cjs: Korean prose, inline code and curly quotes in a 4-column table
fixtures/rendering-parity.md      rendering-parity.spec.cjs: straight quotes, bracket text, links, task list, body/list/table Korean prose, fenced and long inline code
fixtures/task-list-flow.md        task-list-flow.spec.cjs: Addendum A checklist lines with many inline code tokens, nested/loose task lists and the section 7 verdict table
fixtures/fullwidth-doc.md         fullwidth-doc.spec.cjs: the real PO-UAT-CHECKLIST document with title/summary frontmatter for full-width, header wrapping and table checks
```
