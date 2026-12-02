# ChatArchive privacy policy

**Last updated: 2 December 2026**

ChatArchive is a Chrome extension that exports a ChatGPT conversation you already have open into a PDF, HTML file, or Markdown file on your computer. This policy describes version 3.3.0 of the extension distributed from [github.com/cc4019/ChatArchive](https://github.com/cc4019/ChatArchive).

## Summary

ChatArchive does not collect personal data, does not run an account system, and does not send your conversations to the developer or to any conversion service. Export runs in your browser, and the file stays in your downloads folder.

## Data the extension does not collect

- No analytics, telemetry, or crash reports.
- No advertising identifiers and no sale or sharing of data.
- No remote storage of conversation text, images, or exported files.
- No ChatArchive account, and no copy of your ChatGPT credentials kept by the extension.

## Data processed on your device

When you click **Export conversation** or **Copy structure diagnostics**, the extension reads the active ChatGPT tab (`https://chatgpt.com` or `https://chat.openai.com`).

For an export it uses:

- The conversation shown in that tab, including messages needed to build the file.
- Your existing ChatGPT login, inside that tab, so ChatGPT can return the current conversation branch. If ChatGPT requires it, the page requests its own session and calls ChatGPT’s history endpoint. That session stays in the tab. The extension does not store it and does not send it anywhere except back to ChatGPT as part of that request.
- Image files from the hosts listed below, and only for pictures that belong to the conversation you chose to export. Downloads from those image hosts are made without attaching your cookies. The images are embedded in the local file.

**Copy structure diagnostics** copies counts and element attribute names to the clipboard. It does not include message text.

Generated PDF, HTML, and Markdown files are saved through Chrome’s downloads folder on your computer. ChatArchive does not upload them.

## Permissions

These match `manifest.json`.

| Permission | Use |
| --- | --- |
| `activeTab` | Read the tab you invoke the extension on, when you click the icon. |
| `scripting` | Run the export scripts in that tab. |
| `downloads` | Save the exported file to your downloads folder. |
| `downloads.open` | Open the saved file when you click **Open PDF** or **Open file**. |

Host access, used only to fetch conversation images during an export you start:

- `https://*.oaiusercontent.com/*`
- `https://*.oaistatic.com/*`
- `https://images.openai.com/*`
- `https://cdn.openai.com/*`

The extension does not request host access to any other site. Math typesetting uses a copy of MathJax included in the extension. It does not load math packages from the network.

## Chrome Web Store

This policy is the one intended for a future Chrome Web Store listing. The extension’s single purpose is to export a ChatGPT conversation you choose into a local document. It does not transfer user data to the developer, and it does not use user data for advertising or creditworthiness.

## Changes

If this policy changes, the **Last updated** date above will change with the version that introduces it.

## Contact

Questions about this policy can be opened as an issue on [github.com/cc4019/ChatArchive](https://github.com/cc4019/ChatArchive).
