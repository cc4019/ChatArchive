# ChatArchive 3.3.0 — PDF export with working images

A local-first Chrome extension for saving ChatGPT conversations as PDF, standalone HTML or Markdown.

## Install
Unzip the release. Open `chrome://extensions`, remove or disable the previous ChatArchive version, enable Developer mode, and choose **Load unpacked** for the extracted folder. Refresh ChatGPT. Open the extension and select your export format.

## Changelog

### 3.3.0 — display math and "generative UI" diagrams
Tested on a long ChatGPT answer set containing display equations, a 4-step flow diagram, a layered-architecture diagram with nested boxes, generated SVG illustrations, an interactive simulator card, tables and a 20k-character pasted transcript. 26 pages, 18/18 visuals, all equations typeset.
- **Root cause 1 (display math exported as raw `\[ \begin{aligned} … \end{aligned} \]`):** the 3.2.0 un-escaping of the fallback markdown also stripped the backslashes inside math (`\[`, `\(`, `\\`), so the renderer no longer recognised the equations. Un-escaping now protects code fences and math and only touches punctuation escapes (`\~ \. \! \| \: \< \> \+ \# \-`, `&#124;` …). Display math is typeset by the bundled MathJax.
- **Root cause 2 (architecture diagram flattened to a vertical list):** these answers are ChatGPT "generative UI" layouts (`box`/`grid`/`row`/`card`/`svg`). The only text form that exists is the *fallback markdown*, which drops all boxes, columns, arrows, colours and icons. The export now keeps the real text from the layout source for plain parts (titles, text, captions, tables, lists) and, for each layout block (box / grid / row / card / svg), renders the **on-screen DOM block itself** to an image locally (clone → inline computed styles → SVG foreignObject → canvas; no network, no screen capture). Dark-theme pages are converted to a light palette (dark fills inverted, light text darkened, saturated accent colours kept, SVG illustrations that bake in light text colours recoloured). Blocks are matched to the source by order and count; if the counts do not match, the 3.2.0 fallback-markdown path is used instead.
- Pictures that sit inside a rendered block are taken from the block (and counted separately), not placed twice.
- Simple tags in layout source (`text`, `title`, `caption`, `divider`, `spacer`, `badge`, `icon`) become plain markdown/text.
- Interactive widgets (e.g. a simulator card with radio buttons) are exported as a static snapshot of their current state.
- No new permissions; `manifest.json` only changes the version.

Known gaps: the layout block must be rendered in the page at export time (open the conversation first; the extension does not scroll); blocks are images, so their text is not selectable and files with many large diagrams are bigger (about 10 MB for 18 visuals); interactive widgets and maps are static; very exotic CSS (backdrop filters, masks) may render slightly differently.

### 3.2.0 — image export fixed for ChatGPT's new "generative UI" answers
Tested against a real conversation (web-search answer with 5 inline pictures, 2 generated SVG charts, tables, citations and an interactive map): 5/5 pictures and 2/2 charts now appear in the PDF at the right places (before: 2 of 16 "detected", the rest shown as "[Image unavailable]" or as citation favicons).
- **Root cause:** ChatGPT now stores these answers as a JSX-like layout source (`<card>`, `<AsyncImage query=…>`, `<Cite …/>`) in the message text, a plain-markdown version in `metadata.model_dil_v2.fallbackMarkdown`, and the pictures only in `model_dil_v2.appData.opGenui.componentResults[*].state.images` (AsyncImage widgets, hosted on `images.openai.com`). `content_references` contains no `image_group`, so the old code found no structured images and fell back to the rendered page, where images are cross-origin and could not be captured; citation favicons were exported as junk images instead.
- Pictures are now read from the AsyncImage results and placed where the fallback markdown's `image_group{"query":[…]}` marker sits (matched by query, then by order). They are fetched by the extension from `images.openai.com` (already in `host_permissions`) and embedded as JPEG.
- The fallback markdown is un-escaped (`\~`, `\.`, `&#124;`) so numbers, headings and table pipes are not shown with stray escapes.
- Picture thumbnails from the answer are drawn at a thumbnail width (they were full-page width).
- Self-contained SVG charts that exist only in the rendered page (`data:image/svg+xml` images) are rasterized and inserted before the first paragraph that follows them on screen.
- Citation favicons (`google.com/s2/favicons`) are no longer treated as content images.
- Interactive maps cannot be captured; the PDF now says "[Interactive map not included in the export]" where the map was.
- "Loaded messages only" and "Latest answer" now also read the server history, so their images are recovered the same way (previously they depended on capturing page images and failed). Neither depends on `data-message-author-role` for the pictures.
- No new permissions. `manifest.json` only changes version.

Known gaps: HTML bar/progress charts built from layout boxes (e.g. "Stores per square mile") only keep their text; image hosts that redirect to a host outside the allowlist are still skipped.

## Changes in 3.1.0
- Based on the 2.9.1 no-scroll export path, not the 3.0 screenshot path. No automatic return to the conversation tab, screen capture, or scrolling.
- Resolves supported content references using validated text matches or character offsets. Handles nested image-result URLs and inline citation metadata. Preserves code fences.
- Uses a self-contained HTML intermediate; images are embedded as data URLs when recovered. The completion screen offers **Save offline HTML** after PDF export.
- Local MathJax typesets supported mathematics. Static grids, and supported lists/tables containing images, are rendered as HTML blocks for PDF layout; the normal page renderer remains available as a fallback.
- Keeps unknown-position content out of guessed inline locations. Some unmatched DOM-only images can appear as clearly labeled supplemental content. Reports unresolved placement and layout fallback.
- Maintains existing local download, font size, speaker separation, progress, and diagnostics. No new browser permissions or remote document conversion service.

## Validation
Offline Chromium fixtures: 37/39 existing image/content tests passed; 6/6 new targeted tests passed. History unit tests: 14/14 passed. The two unchanged failing image/content cases require a missing accessible image source or an unloaded historical diagram without a usable representation. Tests use synthetic conversation/network fixtures, not a live logged-in ChatGPT account.

## Limitations
Not a pixel-identical archive of the original website. Restricted/unavailable remote image sources, historical visuals that are not loaded and have no supported representation, and unsupported interactive components may be omitted. Standalone general-purpose Mermaid/chart reconstruction is not included in this release. Direct-download PDF is image-based; the separate browser print option remains available for text-selectable output where supported. Static layouts that cannot be rendered safely fall back to simplified layout. Large images/documents are subject to resource and time budgets. The private ChatGPT frontend/history interface may change.

Privacy: No external conversion service or transmission of conversation text to third parties. The extension reads the selected conversation and attempts to retrieve permitted source assets during user-initiated export; generated documents are processed locally. Review exported files before sharing.
