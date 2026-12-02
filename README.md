# ChatArchive

Export your ChatGPT conversations to clean PDFs, with images and math. Runs locally, nothing gets uploaded.

ChatArchive is a Chrome extension (Manifest V3, version 3.3.0). It saves the conversation you have open as a PDF, a standalone HTML file, or Markdown. Images, generated picture groups, charts, citations, LaTeX, and layout diagrams are included when the page can provide them. The file is built in your browser. There is no account, no tracking, and no conversion service.

This guide matches the extension in this repository. A short [中文说明](#中文说明) covers installation and everyday use. The privacy policy is in [PRIVACY.md](PRIVACY.md).

## Features

- **Images.** Pictures attached to a message, and pictures hosted on ChatGPT’s image hosts, are downloaded during export and embedded in the file.
- **Generated image groups.** Newer answers store pictures on AsyncImage results. ChatArchive places those pictures where the answer’s `image_group` marker sits, matched by search query and then by order. Thumbnails stay thumbnail-sized. Citation favicons are left out.
- **Charts.** Static SVG charts and canvas diagrams on the page are rasterized into the export.
- **LaTeX math.** Inline and display math is typeset locally with the bundled MathJax build (the `base` and `ams` packages). No math package is downloaded at export time.
- **Layout and diagram blocks.** Boxes, grids, rows, cards, and SVG diagrams from ChatGPT’s generative UI are rasterized from the blocks on screen, with a light palette. Titles, body text, captions, tables, and lists stay as text. If the on-screen blocks do not line up with the answer source, the export uses the plain fallback text instead.
- **Citations.** Supported citations and web references become links. The little site icons next to them are not saved as pictures.

You can also turn images off, export only the latest answer, or save HTML or Markdown instead of a PDF.

## Installation

These steps are for loading the extension yourself. A Chrome Web Store listing is coming soon.

1. **Download the files.** On the GitHub page, choose **Code**, then **Download ZIP**, and unzip it. Or clone the repository:

   ```bash
   git clone https://github.com/cc4019/ChatArchive.git
   ```

2. **Open the extensions page.** In Chrome, go to `chrome://extensions`.
3. **Turn on Developer mode.** Use the switch at the top right of that page.
4. **Load the extension.** Click **Load unpacked** and select the folder that contains `manifest.json`. That is the unzipped project folder itself. If you pick the parent folder, Chrome will not find the extension.
5. **Pin it.** Click the puzzle-piece icon on the toolbar and pin **ChatArchive — Export for ChatGPT**, so the icon stays visible.
6. **Update later.** Pull the latest commit, or download the ZIP again and replace the folder. Then return to `chrome://extensions` and click the reload icon on the ChatArchive card. Refresh any open ChatGPT tab afterward.

Chrome may list the image sites the extension is allowed to contact. That list is explained under [Troubleshooting](#the-site-permission-prompt) and in [PRIVACY.md](PRIVACY.md).

## Usage

1. Open a saved conversation on [chatgpt.com](https://chatgpt.com) (chat.openai.com works as well). The address looks like `chatgpt.com/c/…`.
2. Let the page finish loading. For a long chat, scroll through it so images, charts, and diagram blocks actually render. ChatArchive does not scroll the page for you. A block that never appears on screen cannot be rasterized.
3. Click the ChatArchive icon.
4. Set the options below, then click **Export conversation**.
5. Chrome opens an export page titled ChatArchive. It reads the conversation and prepares the document. For a direct PDF, HTML, or Markdown export, the file is saved to your downloads, and the page then shows **Export complete**, the file name, and buttons to open the file, save a standalone HTML copy (after a direct PDF), or go back to the conversation. **PDF · Print preview** opens a preview tab instead of downloading; save it from the browser’s print dialog.

Keep the conversation tab open until the export page finishes. You can press **Cancel** on that page to stop.

### Popup options

The labels below are the ones in the popup.

**Export format**

| Option | What you get |
| --- | --- |
| PDF · Direct download (image-based) | A PDF saved to your downloads. Each page is a rendered image, which matches the on-screen layout and keeps pictures and diagrams. Text in this PDF is not selectable. |
| PDF · Print preview | A preview tab. Use Ctrl+P (Windows or Linux) or Cmd+P (Mac) and choose **Save as PDF**. Leave the preview tab open until you have saved. This path can keep selectable text where the browser’s print layout supports it. |
| HTML · Offline document | One HTML file with the conversation and embedded images. |
| Markdown · Editable text | A `.md` file. Images that were recovered are included as data. |

**Document font size.** 8 pt Extra compact, 9 pt Compact, 10 pt Standard (the default), 11 pt Comfortable, 12 pt Large, or 14 pt Extra large.

**Conversation**

| Option | What is included |
| --- | --- |
| Full conversation (no scrolling) | The current server branch of a saved chat, without scrolling. History has to be verified. This is the default. |
| Loaded messages only (partial) | The stretch of the conversation that is currently rendered, using server history when it is available so pictures can still be recovered. |
| Main page content (unclassified) | The visible main column as one block, without speaker labels. **Include my questions** has to stay on for this option. |
| Latest assistant answer | The latest assistant message. Server history is read when the chat is saved, so its pictures can be recovered. |

**Include my questions.** On by default. Turn it off to keep assistant messages only. Full conversation, loaded messages, and latest answer honor this. Main page content does not separate speakers, so this box stays on for that scope.

**Include images and static diagrams.** On by default. Turn it off to skip picture recovery and diagram snapshots.

**Troubleshooting → Copy structure diagnostics.** Copies a structural report (counts and attribute names) to the clipboard. It does not include message text. The button works from a ChatGPT tab.

The popup footer reads **Local processing · No account · No tracking**, plus the version.

### On the export page

Progress follows five stages: retrieve the conversation, check history and roles, prepare the document, render the file, and download. The bar counts finished stages.

A finished direct PDF can also offer **Save offline HTML**, which downloads the same document as a self-contained HTML file. **Open PDF** (or **Open file**) opens the download. If that button cannot open it, use Chrome’s downloads (Ctrl+J, or Cmd+Shift+J on a Mac).

If something is omitted, the page says so and can copy export diagnostics. Those notes include image and math counts. They do not include the chat text or image URLs.

## Troubleshooting

### No messages found

Refresh the ChatGPT tab and confirm you are logged in. Export reads the conversation you have open; a logged-out page or a tab that is still loading has nothing to save.

The popup asks you to open a ChatGPT conversation first when the active tab is not chatgpt.com or chat.openai.com. Full conversation needs a saved chat whose address contains `/c/…`. If history cannot be verified, the export page stops and can offer **Export loaded messages only**. You can also switch the popup scope to **Loaded messages only (partial)** or, if you only need the visible column, **Main page content (unclassified)**.

### Missing images

Wait until the pictures, charts, and diagram blocks have finished rendering, and scroll the chat once so they load. Export does not scroll. An image whose host redirects outside the allowed image sites is skipped. The export page lists how many images were embedded and any recovery notes.

### Large PDF size

A chat with many diagrams can produce a PDF of around 10 MB. Diagram blocks and the direct-download PDF pages are images, so the file grows with the number of visuals. HTML and Markdown avoid the extra page images. **PDF · Print preview** is the lighter way to get a text PDF when you do not need the rasterized layout.

### Reload the extension after an update

After you pull or replace the folder, click the reload icon on the ChatArchive card at `chrome://extensions`, then refresh ChatGPT. An old copy stays in memory until you do both.

### The site permission prompt

Chrome shows the sites an extension may contact. ChatArchive asks for these image hosts, and only these:

- `https://*.oaiusercontent.com/*`
- `https://*.oaistatic.com/*`
- `https://images.openai.com/*`
- `https://cdn.openai.com/*`

They are used when you start an export, to fetch pictures that belong to the conversation. If Chrome asks you to allow site access, allow ChatArchive on the ChatGPT tab you are exporting. Access to that tab starts when you click the icon. You can review it under `chrome://extensions`, on the ChatArchive card, in **Details** and **Site access**.

## Known limitations

- Diagram blocks are images. Their text is not selectable, and a direct-download PDF paints every page as an image too. Use **PDF · Print preview** when you need selectable body text.
- Maps are replaced by the note `[Interactive map not included in the export]`.
- Interactive widgets, such as a simulator card, become a static snapshot of whatever state is on screen.
- The chat must be open in a tab. The export page reads that tab and does not scroll it. Closing the tab or navigating to another chat during export stops the run.
- A layout block that is not rendered, or a set of blocks that does not match the answer source, falls back to plain text. Very unusual CSS (backdrop filters, masks) can look slightly different in the snapshot.
- This is not a pixel-perfect copy of the website. Hidden model content, unsupported widgets, and images with no reachable source can be omitted. ChatGPT’s private page and history format can change.

## Privacy

ChatArchive collects nothing and sends nothing to the author or to a conversion service. The conversation stays on your machine, except for the requests your already-open ChatGPT tab makes to ChatGPT itself, and image downloads from the hosts listed above.

Permissions from `manifest.json`, and why each one is there:

| Permission | Why it is needed |
| --- | --- |
| `activeTab` | Read the tab you click the icon on, so export can see that conversation. This applies when you invoke the extension. |
| `scripting` | Run the export scripts in that tab to read the open chat and build the document. |
| `downloads` | Save the PDF, HTML, or Markdown into your downloads folder. |
| `downloads.open` | Open the finished file from the **Open PDF** / **Open file** button. |
| Host access for `*.oaiusercontent.com`, `*.oaistatic.com`, `images.openai.com`, and `cdn.openai.com` | Download conversation images from those hosts during an export you start. |

The full policy is [PRIVACY.md](PRIVACY.md).

## Project structure

| File | Role |
| --- | --- |
| `manifest.json` | Name, version, permissions, and the popup entry. |
| `popup.html`, `popup.js`, `popup.css` | The toolbar popup: options and the Export button. |
| `pdf.html`, `pdf-page.js` | The export page: progress, history read, math, download, and the completion screen. |
| `acquire.js` | Reads the current conversation branch from ChatGPT and collects image sources. |
| `asset-recovery.js` | Retries image URLs that the page could not embed, from the extension itself. |
| `exporter.js` | Turns the conversation into HTML or Markdown, including pictures, diagrams, and citations. |
| `pdf-engine.js` | Paints the direct-download PDF locally, one JPEG page at a time. |
| `state.js` | Reads conversation state already loaded in the page when a full history response is unavailable. |
| `math-config.js`, `math-render.js`, `vendor/mathjax-tex-svg.js` | Local MathJax setup and typesetting. `vendor/MATHJAX-LICENSE.txt` is MathJax’s license. |
| `icons/` | Toolbar and store icons. |

## Development and contributing

There is no build step. Test by loading the folder unpacked:

1. Clone or download this repository.
2. Open `chrome://extensions`, turn on **Developer mode**, and **Load unpacked** on the folder that contains `manifest.json`.
3. Open a ChatGPT conversation you are willing to export, and run through the popup once.
4. After you edit a file, click the reload icon on the extension card and refresh the ChatGPT tab. Then export again.

The **Copy structure diagnostics** button is a safe check that the page structure is visible. It copies counts and attribute names, without message text.

To contribute, open an issue or a pull request on [cc4019/ChatArchive](https://github.com/cc4019/ChatArchive). Please describe the chat shape you exported (images, math, diagrams, maps) and the popup options you used. Do not paste private conversation text into a public issue unless you mean to share it.

## License

ChatArchive is released under the [MIT License](LICENSE). Copyright (c) 2026 Chuci Chen.

MathJax is bundled under its own license. See [vendor/MATHJAX-LICENSE.txt](vendor/MATHJAX-LICENSE.txt).

## Disclaimer

ChatArchive is not affiliated with OpenAI. ChatGPT is a trademark of OpenAI.

## 中文说明

ChatArchive 是一个在本地运行的 Chrome 扩展（当前版本 3.3.0）。它把你打开的 ChatGPT 对话导出成排版清晰的 PDF，可以包含图片和数学公式，也可以导出为离线 HTML 或 Markdown。文件在浏览器里生成，不会上传到作者或任何转换服务。

### 安装

1. 在 GitHub 仓库页面点击 **Code** → **Download ZIP** 并解压，或执行 `git clone https://github.com/cc4019/ChatArchive.git`。
2. 在 Chrome 地址栏打开 `chrome://extensions`。
3. 打开右上角的**开发者模式**。
4. 点击**加载已解压的扩展程序**，选中里面有 `manifest.json` 的那个文件夹。不要选它的上一级目录。
5. 点击工具栏的拼图图标，把 **ChatArchive** 固定到工具栏。
6. 以后更新时，重新拉取或重新下载，然后在扩展卡片上点击刷新图标，并刷新 ChatGPT 页面。
7. Chrome 网上应用店版本即将提供。

如果 Chrome 询问是否允许访问网站，请允许当前的 ChatGPT 标签页。扩展另外声明的图片站点只在你点击导出时用来下载对话里的图片。

### 使用

1. 在 chatgpt.com 打开一段已保存的对话（地址类似 `chatgpt.com/c/…`）。较长的对话请先从头滚到尾，等图片、图表和版式框图都显示出来。扩展不会替你滚动页面。
2. 点击工具栏上的 ChatArchive 图标。
3. 按需要选择选项，然后点击 **Export conversation**。
4. 浏览器会打开导出页面并自动处理。直接下载的 PDF、HTML 和 Markdown 会保存到下载文件夹。导出完成后可以打开文件、另存一份离线 HTML，或返回对话。若选择的是 **PDF · Print preview**，请用 Ctrl+P 或 Cmd+P，选择**存储为 PDF**，并在保存前不要关闭预览页。

弹窗里的选项：

- **导出格式：** 直接下载 PDF（整页是图像，文字不能选取）、打印预览、离线 HTML、Markdown。
- **字号：** 8、9、10（默认）、11、12、14 pt。
- **范围：** 完整对话（不滚动）、仅已加载的消息、当前页面主要内容（不区分说话人）、最新一条回答。
- **Include my questions：** 默认包含你的提问。取消勾选后只保留助手的回答。
- **Include images and static diagrams：** 默认包含图片和静态图表。

导出期间请保持对话标签页开着。找不到消息时，刷新页面并确认已经登录。图片缺失时，先等它们在页面上显示出来再导出。带很多示意图的 PDF 大约会到 10 MB，因为这些框图是图片。更新扩展后记得在 `chrome://extensions` 里点一次刷新。

更完整的说明、权限和限制见上面的英文章节，以及 [PRIVACY.md](PRIVACY.md)。
