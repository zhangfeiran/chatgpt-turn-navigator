# 可选离线测试

需要 Python、Playwright、Chromium 和 BeautifulSoup。测试不访问在线 ChatGPT，也不使用用户账号。

```sh
python tests/test_navigator.py
python tests/test_edge_cases.py
python tests/test_ui_actions.py
python tests/test_compact_layout.py
python tests/test_toc_depth.py
python tests/test_auto_outline.py
python tests/test_export_headings.py
python tests/test_code_blocks.py
python tests/test_mermaid.py
```

可设置 `CHROMIUM_BIN` 指定本机 Chromium 可执行文件。未设置时优先使用系统 Chromium，否则使用 Playwright 默认浏览器。

`NAV_FIXTURES` 可指向含 `nov_saved.html`、`oct_saved.html`、`scheduled_saved.html` 的私有结构 fixture 文件夹。这些用户页面不随安装包发布；未提供时，跳过对应实际 HTML 测试，不伪造通过记录。

测试输出在 `test-output/`。仅测试期间在内存源码中加入路由、存储和函数入口替身；这些入口不在安装脚本中。

`test_jump_clearance.py` verifies the TOC jump margin and preservation of saved reading offsets:

```sh
python tests/test_jump_clearance.py
```

## Local archive tests

Run `node tests/test_local_archive.mjs` (Node.js 20+; no dependencies). Uses simulated directory handles and injected hash function to check file isolation, incremental writes, conflicts, pause, partial-content protection and batch selection. This does not replace real browser directory-authorization testing.

## Timestamp naming and compact rail regressions

Run `node tests/test_local_archive.mjs` and `node tests/test_rail_footer.mjs`. The former also checks real versus first-archive timestamps, late history and compatibility with existing numbered files; the latter exercises incomplete/confirmed histories, physical scroll bounds, reverse scrolling and busy/idle export icon state. These are simulated logic tests, not a live ChatGPT browser test.

## Reply and heading regressions

Run `node tests/test_answer_inventory.mjs` for dependency-free reconciliation/export checks. Run `python tests/test_answer_filter.py` for offline Chromium streaming transitions, grid metric filtering, and real multi-reply preservation. All committed fixtures are synthetic; private saved pages are excluded.

## SPA conversation switching

Run `python tests/test_spa_switch.py` with Playwright and Chromium. Uses synthetic route, storage and network fixtures to exercise delayed DOM replacement, reused or multiple scroll hosts, manual refresh, old API responses, legacy layouts and first chat ID assignment. The local archive logic test also verifies the current-transcript readiness gate.

## Native Save As workflow

Run `node tests/test_save_picker.mjs`. Executes the actual export workflow against simulated file-picker and writable-handle interfaces, checking synchronous picker invocation, saved preference, filename, all/Q&A/answer scopes, cancellation, permission/write failure, direct fallback, copy and conversation-switch abort. It does not automate the operating system's native save dialog or real disk writes.

## Right-edge scrollbar clearance

Run `node tests/test_right_inset.mjs` for simulated scrollbar geometry, saved layout preferences, width clamping, automatic refresh and shared CSS inset wiring. These checks do not replace testing the complete userscript on a live ChatGPT page.
