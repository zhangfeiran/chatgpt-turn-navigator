# ChatGPT Turn Navigator

## 🚀 One-click install / update

**[➡️ Install the latest userscript (Tampermonkey)](https://raw.githubusercontent.com/zhangfeiran/chatgpt-turn-navigator/main/chatgpt-turn-navigator.user.js)**

First install the [Tampermonkey extension](https://www.tampermonkey.net/) if needed. If no install prompt appears, download the `.user.js` file and import it manually in Tampermonkey.

> The URL always points to the latest `chatgpt-turn-navigator.user.js`; it does not change between versions.


[简体中文](README.md) · [Install userscript](chatgpt-turn-navigator.user.js) · [Architecture](ARCHITECTURE.md)

An independent **Tampermonkey userscript** for navigating long ChatGPT conversations. It provides a dark, right-docked, resizable table of contents with per-answer headings and Markdown export. This project is not affiliated with OpenAI.

## Automatic local Markdown archive (v2.0.0)

Open the navigator's settings and select a dedicated local directory to opt in. The script creates a ChatGPT Markdown subdirectory, then one folder per conversation (title plus stable conversation ID), a Markdown file for each obtained Q/A or standalone assistant reply, and an _index.md file. New filenames use `YYYY-MM-DD_HH-mm-ss+0800 - prompt -- answer-ID.md`, preferring the original message timestamp, expressed in fixed UTC+08:00 (Beijing time), independently of the system timezone. Archived Markdown message timestamps also use +08:00. If it is unavailable, the timestamp prefix is explicitly labeled `_首次归档` (first archived). Existing numbered files and other existing filenames retain their names and are matched by stable IDs. Indexes show the known current order. The archive reuses the existing Markdown conversion (including code, math and Mermaid).

Sync waits for generation to finish and content to settle. Unchanged files are not rewritten. Regenerated answers with different IDs remain separate. A managed-file marker and SHA-256 content check protect user-edited and unrelated files; incomplete snapshots do not overwrite better archives. Pause, resume/authorize, sync now, and unlink are available in settings. Unlink does not delete files or revoke site permissions.

Disabled by default. Requires a desktop Chromium browser supporting the File System Access API, Web Locks and Web Crypto. Directory handles and preferences are saved in IndexedDB; the browser may require permission again. Writes across tabs are serialized. Sync is local and one-way, using only obtained content from conversations you open. It does not crawl the account, automatically scan unloaded turns, run after the page closes, or guarantee complete conversation history. Turns without stable IDs or acquired question/answer content are skipped; known partial content is labeled. Select a dedicated private directory.

## v2.0.1 rail and footer fixes

When history is unconfirmed, the collapsed navigator rail follows actual transcript scroll progress, including single-mounted-turn conversations; confirmed multi-turn histories retain turn-based navigation. The export button stays icon-only in all states, and diagnostics use the generated build version.

## v2.0.3 answer and heading filtering

Grid/flow layout headings and metrics no longer count as document sections; Markdown retains their text as non-heading emphasis. Nonempty explicitly marked final responses take precedence over transient siblings. Empty/hidden/analysis wrappers and duplicate copies of the same message ID are excluded. The last observed answer inventory survives virtualization and governs export, cached search and local archive selection, preventing old API/cache fragments from returning. Older unmarked pages retain distinct meaningful replies; no blanket last-reply rule or deletion of existing local files.

## v2.0.4 conversation switching and refresh

On sidebar SPA navigation, reset the previous conversation's index, snapshots, requests and navigation state before binding the new transcript. Prefer matching URL and transcript/message conversation markers; reject lingering old shells, including when the scroll container is reused. Keep an already open directory open and show a waiting state until new content is available. Manual refresh rebinds the transcript, resets parsing caches and retries history. Unmarked legacy layouts use observed message identities and wait when competing containers cannot be distinguished. The first URL assignment of a new chat is not a switch to a different existing conversation. Local archive queuing waits for current transcript readiness. No deletion or migration of already saved files.

## v2.0.5 native Save As for Markdown

Manual exports default to the browser's native `showSaveFilePicker()` where supported (desktop Chromium). Choose the destination and edit the suggested filename; the browser may remember the last location for the picker ID. The navigator settings include a persistent direct-download option. Suggested filenames start with the export time in fixed UTC+08:00, independently of the system timezone.

The picker opens directly from the click, before asynchronous history retrieval. Canceling does not trigger a second download. Unsupported browsers fall back to regular downloads with feedback; permission or write errors do not silently download. Conversation changes abort uncommitted writes. A browser may have created an empty file when selecting a destination before a later failure; the script does not delete it. Partial-content notices remain in the Markdown and feedback without changing the user-selected filename. Whole-chat, Q/A, and answer-only downloads share this behavior; Shift-click on footer download buttons copies instead. Local auto-archive behavior remains unchanged.

## v2.0.6 automatic scrollbar clearance

The launcher, rail, expanded directory and hover preview share an adaptive right inset, at least 18 CSS pixels in auto mode. It measures the viewport and near-edge transcript scrollbar, recalculating on conversation changes, resizing and scrollbar changes, without modifying the native page layout. Settings provide an automatic mode and a persistent manual 0–40px gap; 0 restores the former flush-right layout. Reset layout restores auto mode. Interior scrollbars far from the right edge are not followed. Narrow viewports temporarily constrain panel width without overwriting the preferred size.

## Features

- Navigate conversation turns, including scheduled assistant-only replies.
- Expand and collapse an outline for each answer. Answer outlines start **collapsed**. Only after you manually open an answer's outline does it show top-level headings and automatically follow the current root as you scroll; branches fold when you leave unless explicitly pinned open. Manually opened or closed branches persist. H1/H2/H3 buttons lock an answer's depth; click the active preset again to resume auto-follow. The ↵ button toggles full wrapping of question and TOC heading labels.
- Retain known turns when long conversations virtualize off-screen messages; mounted turns are highlighted.
- Jump to cached positions of off-screen turns, with a manual scan for correcting uncertain order.
- Search questions and answer headings, or search the currently cached answer text.
- Export or copy a full conversation, a single Q/A turn, or a single answer as Markdown.
- Restore a previously saved reading point on demand.
- Keep the sidebar anchored at its configured right inset, move it vertically, and resize from its bottom-left corner.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) in your browser.
2. Click the install link at the top; alternatively open [`chatgpt-turn-navigator.user.js`](chatgpt-turn-navigator.user.js), click **Raw**, or import the script manually.
3. Open a conversation at `chatgpt.com` and refresh. Disable older versions of this script.

No external runtime libraries or extra Tampermonkey grants are required. The source is in [`src/`](src/) and is assembled with `python build.py`.

## Whole-conversation Markdown heading levels (v1.9.3)

Only for whole-conversation copy/download: the conversation title stays at `#`, each turn begins with `## 第 N 轮`, and Question / Answer are bold labels rather than Markdown headings. Each answer's highest native heading is rebased to `###`, keeping its relative subheading levels. Fenced code, display math, quoted examples and indented code remain unchanged. Markdown headings are limited to H6. Single-turn Q/A and answer-only exports keep their existing formatting.

## Shortcuts

| Shortcut | Action |
| --- | --- |
| `Alt+Shift+J` | Toggle directory |
| `Alt+Shift+F` | Search turns/headings |
| `Alt+Shift+↑ / ↓` | Previous / next turn |

Clicking the directory keeps it open; hovering opens it temporarily. Drag the header vertically, resize from the bottom-left.

## Code block exports (v1.9.6)

Markdown copy/download prefers the complete copy-source attribute on ChatGPT code blocks, with fallbacks for conventional code viewers and editors. Language, indentation, line breaks and literal characters are preserved; action-bar labels are excluded. If source is missing or only a virtualized editor viewport can be read, the export is explicitly marked partial.

## Mermaid and Markdown formatting (v1.9.7)

Mermaid previews prefer original source from explicit source attributes, source views, or best-effort read-only local widget props, and export it in a `mermaid` fence. When only rendered SVG is available, supported simple flowcharts can be reconstructed with a clearly marked partial-source notice. Unsupported graphs receive an explicit missing-source notice, not fabricated code. The exporter does not open widget menus, read the clipboard, or inspect other messages.

DOM conversion also merges adjacent matching emphasis spans and removes excessive inter-paragraph blank lines, preserving literal code and display-math whitespace.

## Privacy and limitations

The script contains **no analytics, no third-party uploads, and no account information**. Any optional history requests use the same origin as the current ChatGPT page. The browser keeps layout settings and limited reading-point metadata locally. With archive sync disabled, the script does **not** persist conversation text across sessions; opting in writes acquired Markdown to the authorized local directory.

ChatGPT's DOM and history endpoints can change. In particular, the history API may return 404; the navigator then relies on the messages currently observed in the page. Scan results do not guarantee complete history, and Markdown exports warn when content may be missing. Images, attachments and interactive widgets are not embedded in Markdown.

## Development

Requirements: Python 3.9+ for building; Node.js for optional syntax checks. Browser regression tests additionally use Playwright, Chromium, and BeautifulSoup.

```sh
python build.py
node --check chatgpt-turn-navigator.user.js
```

See [`tests/README.md`](tests/README.md), [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`CHANGELOG.md`](CHANGELOG.md). Private browser snapshots are deliberately not part of the repository.

## License

MIT. See [LICENSE](LICENSE).