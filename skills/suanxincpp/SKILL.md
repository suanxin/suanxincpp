---
name: suanxincpp
description: Write, debug, and verify C++ algorithms and creative graphics/audio/interactive programs for SuanxinCPP (算心 WebC++ 引擎), integrate @suanxin/cpp-* React components and Markdown interactive fences, or prepare community submissions. Use whenever the user asks to write a SuanxinCPP C++ demo/game/animation/CSP problem, debug SuanxinCPP code, embed SuanxinCPP in a React/web app, or submit a project to SuanxinCPP Showcase.
---

# SuanxinCPP Agent Skill

Use this skill when authoring C++ programs for the Suanxin WebC++ Engine, integrating `@suanxin/*` packages into web apps, or creating community showcase submissions.

## Workflow

1. **Choose the right mode**:
   - **Algorithm / CSP-J/S (`csp`)**: Standard C++ with `#include <bits/stdc++.h>` (or standard headers) + `using namespace std;`. Do not mix creative drawing commands unless visualizing an algorithm.
   - **Creative / Turtle / Interactive (`creative` or `auto`)**: Include `#include <creative.h>` (or `#include <turtle.h>`). Prefer `canvas(w, h)` + `bg(...)` at the start of `main()`.
2. **Consult the exact API references before writing code** so you never invent unsupported headers or functions:
   - C++ subset, STL, Turtle, 2D Canvas, Multi-layer, Audio & 40 FPS Interaction: read [references/cpp-and-creative-api.md](./references/cpp-and-creative-api.md)
   - React hooks, `@suanxin/cpp-*` components & Markdown fences (`suanxincpp-demo`/`lab`/`challenge`/`anim`): read [references/react-integration.md](./references/react-integration.md)
3. **Verify with the SuanxinCPP MCP server (`@suanxin/cpp-mcp`) whenever available**:
   - Run `check_syntax` first to catch missing headers or syntax issues.
   - Run `run_cpp` with sample `stdin` to confirm stdout output and draw command generation.
   - Run `trace_cpp` when explaining step-by-step variable changes or diagnosing logic bugs.
   - Run `search_reference_and_examples` to inspect working idioms from the 40+ official examples.

## Essential Rules & Gotchas

- **Interactive apps (`void update()`)**: Put one-time canvas setup and static background drawing in `int main()`, then draw dynamic elements inside `void update()` (called automatically at ~40 FPS after `main()` returns `0`). Use `layer(1)` for static background and `layer(2)` + `clear(2)` inside `update()` to avoid flicker.
- **Non-blocking vs blocking audio**: Use `music.beep("C4", 300)` inside interactive `update()` loops (instant, non-blocking). Use `music.note(...)` / `music.play(...)` only for sequential melody playback (they pause execution for the note duration).
- **CSP strictness**: In `csp` mode, explicitly include standard headers (`<iostream>`, `<cstdio>`, `<vector>`, `<algorithm>`, etc.) and `using namespace std;`.
- **Coordinate systems**: Default creative coordinate system is `CENTER` (origin at canvas center, +X right, +Y up, turtle heading `0°` East). For UI/game hit-testing with `getMX()`/`getMY()`, `coord(SCREEN)` (top-left origin, +Y down) is usually simpler and less error-prone.
- **Loop & recursion guards**: Keep recursion within `MAX_RECURSION_DEPTH` (default 1000) and avoid tight infinite `while (true)` loops without `delay(ms)` or `update()`.
- **React `onStep` / `onRun` wiring**: Always wrap `onRun={() => engine.run()}` and `onStep={() => engine.step()}` instead of passing `engine.step` directly to `onClick`.

## Community Submission Checklist

When creating a Showcase submission under `packages/examples/src/community/<slug>/`:
1. Directory `<slug>` must match `^[a-z0-9][a-z0-9-]{1,47}$` (lowercase letters, digits, hyphens only — no underscores).
2. Add `meta.json` (`id` == `<slug>`, `title`, `category` must be one of `创意交互` | `算法动画` | `少儿编程海龟绘图` | `分形与几何艺术` | `算法与数学` | `STL 与常用算法` | `基础语法` | `输入输出`, `description`, `author`, `license` in `Apache-2.0` | `MIT`, optional `authorUrl`, `tags`, `defaultInput`, `createdAt`) and `main.cpp` (<= 64 KB).
3. Validate locally with `node scripts/validate_community_submissions.mjs`.
