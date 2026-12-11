# 1.9.0

基于用户已确认可用的 1.8.2，保持既有目录交互与布局设置。

## 可靠性

- 位置驱动的灰色轮次查找与消息 ID 精确确认。
- 统一扫描、跳转、返回和阅读恢复的取消/接管逻辑。
- 不跨不同布局版本混用比例坐标；保留跨挂载的身份先后关系。
- 无正文容器启动后可以自动恢复，旧扫描不能覆写新位置。
- API 分组优先明确轮次/任务/父子关系，不再仅按 20 秒阈值合并独立回复。
- 隐藏中间节点只用于追溯可见消息的关系，不纳入目录正文或 Markdown。

## 性能与维护

- 按节点内容版本缓存回答 TOC / Markdown，排除侧栏及纯 UI 更新。
- 移除正文 `innerHTML` 序列化缓存签名。
- 私有状态核心服务 + 23 个源码模块，纯 Python 标准库可重复构建单文件。
- 历史双接口 404/410 冷却；已缓存完整单轮导出不强制请求历史。
- 诊断增加内容重建计数、操作状态和布局版本；不输出章节原文。

## 新功能

- 某轮 Q/A、某条回答的 Markdown 复制 / 下载菜单。
- 一键复制当前 Q/A；Shift+点击全对话导出按钮可复制整个已取得对话。
- 剪贴板不可用时提供手动复制文本框。
- 已缓存正文搜索，显示缓存覆盖量，支持未挂载轮次。
- 消息身份 + 章节哈希 + 局部偏移的阅读恢复；显式按钮恢复，不自动抢滚动。
- 最新 HTML 中回答身份、原始 TeX 和行内代码的适配。

不包含收藏。没有改变默认尺寸、右侧贴边、左下角缩放、点击固定展开及回答 TOC 默认折叠规则。
## v1.9.1 — Compact controls

- Combine the search/filter and answer-outline controls into one toolbar row.
- Fit eight icon shortcuts into a single footer row; retain tooltips and accessible labels.
- Remove the always-visible verbose indexing/status sentence. Show temporary feedback only for actions and errors.
- Keep navigation, export, state persistence, and layout unchanged.

## Repository packaging

- Use the stable root installation artifact `chatgpt-turn-navigator.user.js`.
- The builder no longer creates versioned JS/TXT duplicates.
- README links directly to the latest userscript and Tampermonkey extension.

## v1.9.2 — Per-answer TOC depth presets

- Add H1/H2/H3 controls to each answer outline. Show the first one, two, or three heading-tree levels, including answers whose first source heading is H2.
- Selecting a depth opens only that answer and preserves other answers' fold states.
- Manual heading folds override the depth preset. Preset choices persist in session storage across refreshes and remain effective after virtualization unload.
- Search expansion remains temporary and does not discard the selected depth.
- Preserve the stable `chatgpt-turn-navigator.user.js` installation path.

## v1.9.3 — Whole-conversation Markdown hierarchy

- Use H2 for each conversation turn; present question/answer labels in bold instead of H3 headings when exporting the full conversation.
- Rebase each answer's topmost real Markdown heading to H3, preserving relative heading levels while skipping fenced code, math, quotes and indented code.
- Do not change single-Q/A or answer-only exports.
- Keep the single stable `chatgpt-turn-navigator.user.js` installer and modular source in sync.

## v1.9.4 — Reading-follow outline and title wrapping

- Answer TOCs open by default showing top-level headings (H1 in the TOC hierarchy).
- Auto-expand the currently read root heading's descendants; fold it when reading moves to another root or answer. This ephemeral state is not persisted.
- Explicitly opened/closed heading branches stay fixed across scrolls and virtualized unmounting. H1/H2/H3 depth presets lock depth; selecting the active preset again restores automatic following.
- Add a ↵ wrap toggle to the panel header for complete question/heading labels, saved in localStorage.
- Preserve right-docked layout, Markdown exports, single-file installer and navigation semantics.

## v1.9.5 — Keep answer TOCs closed until opened manually

- Restore collapsed-by-default behavior for each answer TOC, while retaining automatic H1 root-follow after a user opens that answer.
- Scrolling never opens a closed answer's TOC; H1/H2/H3 controls still explicitly open and set its depth.
- Correctly restore saved v1.9.4 manually expanded answers after refresh (defaultsVersion 3).
- Retain title wrapping, manual branch pins, Markdown export, and the stable installer path.

## v1.9.6 — Restore source code in Markdown exports

- Recognize modern ChatGPT code-block markers and prefer the original `data-chatgpt-copy-code` source, including when the code viewer is absent.
- Recover language tags from code metadata or the marked action bar; exclude toolbar labels from exported Markdown.
- Preserve whitespace, line breaks and nested backticks. Support conventional pre/code and marked editor fallbacks.
- Mark unavailable or potentially partial code explicitly; observe copy-source attribute changes and retry incomplete mounted snapshots on export.
- Keep download/copy modes, TOC behavior and the stable installer path.

## v1.9.7 — Mermaid source and cleaner Markdown

- Recognize Mermaid preview widgets independently of ordinary code blocks.
- Prefer available original diagram source; optionally inspect only local widget props with bounded, read-only traversal.
- Reconstruct supported simple flowchart nodes and directed edges from SVG when original source is unavailable, explicitly mark the result partial, and report unsupported previews as missing source.
- Keep diagrams as fenced `mermaid` blocks; do not leak SVG styles or toolbar labels into Markdown.
- Normalize redundant inter-paragraph blank lines and merge adjacent same-type emphasis spans without changing code or display-math contents.
- Observe diagram/source attribute changes and add synthetic regression tests.

## v1.9.8 — Clearer TOC jump positioning

- Increase the normal transcript jump clearance from 26px to up to 112px, with an adaptive reduction for short viewports, keeping targets clear of the top overlay.
- Apply the same clearance when seeking unmounted turns or waiting for headings to load. Keep saved reading/return offsets compatible with the original 26px anchor.
- Preserve the existing active-section tracking and navigation cancellation.

## v2.0.0 — Opt-in local Markdown archive

- Add a browser-native local directory binding, pause/resume/authorize, sync-now and unlink controls.
- Store each obtained Q/A as a separate Markdown file under a stable conversation folder and maintain an index.
- Wait for generation to settle; use stable UUIDs, a write lock, managed-file hashes and completeness checks to avoid unsafe overwrites. No file deletion or background account crawl.
- Preserve original navigation and manual export behavior, and expose honest partial-content and permission status.

## v2.0.1 — Timestamped archives and compact rail fixes

- Name new Q/A archives using actual message timestamps (UTC), with a labeled first-archive-time fallback when the source timestamp is unavailable.
- Preserve existing numbered archives and filenames by UUID; no automatic rename, duplication or deletion. Keep the known-order conversation index.
- Keep a scrollable compact rail visible for single-mounted-turn and incomplete-history conversations; use actual scroll bounds and measured ticks, including column-reverse layouts. Preserve verified multi-turn navigation.
- Keep the export-all footer button icon-only when busy, idle or switching conversations; prevent text overflow.
- Generate the runtime diagnostic version from the build manifest and include privacy-safe rail and button status diagnostics.

## v2.0.2 — Beijing-time local archives

- Format new local archive filenames in fixed UTC+08:00 using the Windows-safe `+0800` suffix; use `+08:00` in archived message timestamps.
- Preserve existing numbered and UTC filenames by stable message ID. No automatic renames or duplicate copies.
- Keep original timestamp instants and explicitly label first-archive-time fallbacks.

## v2.0.3 — Filter layout headings and transient replies

- Exclude DIL grid/flow headings and metric titles from the TOC; keep metric text as non-heading emphasis in Markdown.
- Recognize nonempty final response markers, prefer actual body message IDs, and filter empty, hidden, analysis and duplicate reply shells while keeping distinct meaningful replies.
- Preserve the latest observed answer inventory across unmounts; apply it to export snapshots, history fallback, cached-body search and local archive selection. Never restore explicitly discarded temporary replies from stale metadata.
- Observe final-response and identity attribute transitions and skip empty API assistant replies. Existing local files are not deleted.

## v2.0.4 — Scope-safe SPA conversation switches

- Reset prior conversation data before rebinding observers; keep an open directory visible while waiting for the new transcript.
- Match URL IDs to transcript and message-level markers. Reject known previous-conversation shells, preserve first-ID assignment for new chats, and avoid guessing between ambiguous legacy containers.
- Rebind after route, transcript, or container changes, with navigation events and polling; make manual refresh invalidate DOM and parse caches and replace stale history requests.
- Scope navigation targets and archive queues to accepted current-conversation content. Add privacy-safe binding diagnostics and synthetic SPA regression coverage. Existing local files remain untouched.

## v2.0.5 — Native Markdown Save As

- Default to native save-file selection for manual Markdown downloads; remember picker preference and allow direct browser downloads in settings.
- Open the picker before asynchronous history retrieval, use fixed UTC+08:00 filename prefixes and respect user-selected names.
- Preserve copy and silent local archive behavior; distinguish cancellation, unsupported API and write failures; abort pending export writes on conversation switches.
- Add dependency-free regression tests for picker order, settings, error paths and scope isolation.

## v2.0.6 — Adaptive right-edge scrollbar clearance

- Default to a shared automatic right inset for the launcher, rail, panel and preview, accounting for measured native scrollbar gutters near the right edge.
- Add persistent manual 0–40px spacing and restore auto mode on reset; preserve vertical movement, bottom-left resize and preferred dimensions.
- Recalculate on route/layout changes and periodic checks; keep floating menus within the available viewport without altering page scroll styles.
- Add dependency-free geometry, preference and CSS wiring regressions.
