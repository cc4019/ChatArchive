# ChatArchive 3.1.0

Export your ChatGPT conversations to clean PDFs, with images and math. Runs locally, nothing gets uploaded.

## Install
Unzip the release. Open `chrome://extensions`, remove or disable the previous ChatArchive version, enable Developer mode, and choose **Load unpacked** for the extracted folder. Refresh ChatGPT. Open the extension and select your export format.

A local-first Chrome extension for saving ChatGPT conversations as PDF, standalone HTML or Markdown. This 3.1.0 release is the HTML-first export (test release).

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
