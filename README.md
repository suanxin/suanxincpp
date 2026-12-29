# SuanxinCPP (算心 C++)

> **Suanxin WebC++ Engine & C++ Creative Engine — pure-frontend, zero-backend browser C++ execution, step-debugging, and creative visualization.**  
> Built with Rust + WebAssembly + React + CodeMirror 6 for Informatics Olympiad (CSP-J/S) education, interactive tutorials, and creative coding.

[简体中文](./README.zh-CN.md) · [Language & Integration Manual (中文手册)](./MANUAL.md) · [Interactive Components Guide](./docs/SUANXINCPP_INTERACTIVE_COMPONENTS.md) · [Contributing](./CONTRIBUTING.md)

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![CI](https://github.com/suanxin/suanxincpp/actions/workflows/ci.yml/badge.svg)](https://github.com/suanxin/suanxincpp/actions/workflows/ci.yml)

---

## Highlights

- **100% Client-Side Deterministic C++ VM**: Lexer, parser, AST, virtual machine, memory bounds checker, recursion circuit breaker, and statement/AST step-debugger compiled from Rust to compact WebAssembly (~140–180 KB Brotli).
- **Decoupled Micro-Kernel + Extension Architecture**: `suanxincpp-core` is a pure C++ interpreter with a universal `__host_syscall` bridge and `VmExtension` trait; `suanxincpp-creative` plugs in Turtle graphics, multi-layer 2D primitives, procedural audio, and interactive keyboard/mouse events on demand.
- **Educational Interactive Suite**: Four embeddable teaching modes (`demo`, `lab`, `challenge`, `anim`) powered by CodeMirror 6, local OJ-style output grading, global single-run slot arbitration, and self-contained styling.
- **Zero-GC Typing Flow (`@suanxin/cm-power-mode`)**: Standalone CodeMirror 6 extension featuring procedural Web Audio (mechanical switches, Chinese pentatonic chimes, 8-bit synth) and a `Float32Array` particle pool that drops to 0% CPU when idle.

---

## Packages & Crates

| Package / Crate | Registry | Description |
| :--- | :--- | :--- |
| [`suanxincpp-core`](./packages/core/crate) | crates.io | Pure Rust C++ subset interpreter, step debugger & trace recorder |
| [`suanxincpp-creative`](./packages/creative/crate) | crates.io | Rust `VmExtension` for Turtle graphics, 2D canvas primitives, layers & audio |
| [`@suanxin/cpp-core`](./packages/core) | npm | WebWorker Wasm runtime driver & React Hook (`useSuanxinCPPEngine`) |
| [`@suanxin/cpp-creative`](./packages/creative) | npm | Retina multi-layer Canvas 2D renderer, audio engine & playback stage |
| [`@suanxin/cpp-helper`](./packages/helper) | npm | Interactive lecture blocks (`SuanxinCPPBlock`, `LabStage`, `Challenge`, `CodeEditor`) |
| [`@suanxin/cm-power-mode`](./packages/cm-power-mode) | npm | Zero-GC CodeMirror 6 particles, combo HUD & procedural audio extension |
| [`@suanxin/cpp-examples`](./packages/examples) | npm | 40+ curated CSP-J/S algorithm & creative graphics C++ examples |
| [`@suanxin/cpp-mcp`](./mcp) | npm | Zero-dependency local MCP server for AI agents (syntax check, Wasm run, step trace, API/example lookup) |

---

## Architecture

```text
suanxincpp/
├── Cargo.toml                    # Rust Workspace (Apache-2.0)
├── pnpm-workspace.yaml           # pnpm Monorepo Workspace
├── packages/
│   ├── core/                     # @suanxin/cpp-core + Rust suanxincpp-core crate
│   ├── creative/                 # @suanxin/cpp-creative + Rust suanxincpp-creative crate
│   ├── helper/                   # @suanxin/cpp-helper (CodeMirror 6 + Demo/Lab/Challenge/Anim)
│   ├── cm-power-mode/            # @suanxin/cm-power-mode (standalone CM6 plugin)
│   └── examples/                 # @suanxin/cpp-examples (40+ lazy-loaded C++ examples)
├── apps/
│   ├── site/                     # Zero-dependency static landing page (deployed at /)
│   ├── playground/               # Standalone browser Web IDE (deployed at /playground/)
│   └── docs/                     # Interactive component documentation site (deployed at /docs/)
└── scripts/
    ├── assemble_pages.mjs        # Assemble GitHub Pages output into _site/
    ├── build_wasm.mjs            # Rust -> Wasm compilation, -Oz wasm-opt, .br/.gz pre-compression
    └── build_all.mjs             # Unified full-workspace build pipeline
```

---

## Quick Start (Local Development)

### Prerequisites
- Node.js `>= 20` and `pnpm >= 10`
- Rust stable toolchain with `wasm32-unknown-unknown` target (`rustup target add wasm32-unknown-unknown`)
- `wasm-pack` (`cargo install wasm-pack`)

### Install & Build

```bash
# Install all workspace dependencies
pnpm install

# Build Rust Wasm binaries, all npm packages, Playground, and Docs
pnpm run build

# Run Rust tests & TypeScript type checks
pnpm test
```

### Run Local Apps

```bash
# Start interactive Web IDE Playground
pnpm run dev:playground

# Start component documentation site
pnpm run dev:docs
```

---

## Deploying Playground & Docs

- **Cloudflare Pages (Recommended for full `SharedArrayBuffer` / interactive `cin` support)**:
  - Build command: `pnpm install --frozen-lockfile && pnpm run build`
  - Output directory: `apps/playground/dist` (or `apps/docs/dist`)
  - Both apps ship `public/_headers` with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` preconfigured.
- **GitHub Pages**:
  - Enable GitHub Pages (Source: GitHub Actions) to use [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) automatically (Landing page at `/`, Playground at `/playground/`, Docs at `/docs/`, plus `/llms.txt`).

---

## AI Agent Integration (Skill, `llms.txt` & MCP)

SuanxinCPP ships first-class resources for AI coding agents (Claude Code, Cursor, Antigravity, Codex, etc.):

- **Repository guide**: [`AGENTS.md`](./AGENTS.md) for contributors and automated coding agents.
- **Website summary**: [`llms.txt`](https://suanxin.github.io/suanxincpp/llms.txt) for concise language & package discovery.
- **Open-source Agent Skill**: [`skills/suanxincpp/`](./skills/suanxincpp) teaches agents the exact SuanxinCPP C++/Creative/React APIs and submission rules.
- **Local MCP Server (`@suanxin/cpp-mcp`)**: Zero-dependency stdio MCP server exposing `check_syntax`, `run_cpp`, `trace_cpp`, and `search_reference_and_examples` directly over the compiled Wasm engine. See [`mcp/README.md`](./mcp/README.md).

---

## Community Submissions

Share your own C++ graphics, music, or algorithm projects in the Playground's **Community** tab!

- **No Git required**: Click **投稿作品** in the Playground or open the [Submit a C++ Project form](https://github.com/suanxin/suanxincpp/issues/new?template=submit_project.yml). A GitHub Action automatically validates your code with the Suanxin WebC++ engine.
- **Via Pull Request**: Add `packages/examples/src/community/<slug>/{meta.json, main.cpp}` (zero merge conflicts with the index) and run `pnpm run validate:submissions`. See [docs/COMMUNITY_SUBMISSIONS.md](./docs/COMMUNITY_SUBMISSIONS.md).

---

## License

Licensed under the [Apache License, Version 2.0](./LICENSE). See [NOTICE](./NOTICE) for attribution and trademark notices.
