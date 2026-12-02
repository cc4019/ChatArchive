# ChatArchive 3.2.0 — PDF export with working images

A local-first Chrome extension for saving ChatGPT conversations as PDF, standalone HTML or Markdown.

## Install
Unzip the release. Open `chrome://extensions`, remove or disable the previous ChatArchive version, enable Developer mode, and choose **Load unpacked** for the extracted folder. Refresh ChatGPT. Open the extension and select your export format.

## Changelog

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
