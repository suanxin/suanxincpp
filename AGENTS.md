# AGENTS.md — SuanxinCPP (算心 C++)

Guidance for AI coding agents working in this repository.

## Project Overview

SuanxinCPP is a pure-frontend, zero-backend WebC++ execution, step-debugging, and creative visualization platform compiled from Rust to WebAssembly, paired with React + CodeMirror 6 packages.

## Repository Map

| Path | Role |
| :--- | :--- |
| `packages/core/crate/` | Pure Rust C++ subset interpreter (`suanxincpp-core`): Lexer, Parser, AST, VM, `CoreTraceSession`, `WasmEngine`, `VmExtension` trait |
| `packages/core/src/` | `@suanxin/cpp-core`: WebWorker Wasm runtime, `useSuanxinCPPEngine` hook, warmup worker, global run-slot arbitration |
| `packages/creative/crate/` | Rust `VmExtension` (`suanxincpp-creative`): Turtle graphics, 2D canvas primitives, multi-layer rendering, procedural audio, interactive input (`CreativeWasmEngine`, `TraceSession`) |
| `packages/creative/src/` | `@suanxin/cpp-creative`: High-DPI layered `StageRenderer`, `CreativeAudioEngine`/`sharedAudioEngine`, `SuanxinCPPPlayer`, `useCreativeCPPEngine` |
| `packages/helper/src/` | `@suanxin/cpp-helper`: Four interactive teaching modes (`demo`, `lab`, `challenge`, `anim`), `SuanxinCPPBlock`, `CodeEditor`, `Terminal`, local OJ judge |
| `packages/examples/src/` | `@suanxin/cpp-examples`: Single source of truth for 40+ official `.cpp` examples + `community/<slug>/` auto-glob submissions |
| `packages/cm-power-mode/src/` | `@suanxin/cm-power-mode`: Standalone zero-GC CodeMirror 6 particles + Web Audio extension |
| `apps/playground/` | Standalone Web IDE & Showcase (`apps/playground/public/llms.txt` deployed to Pages root) |
| `apps/docs/` | Interactive component documentation app |
| `mcp/` | Standalone zero-dependency MCP server (`@suanxin/cpp-mcp`) powered by the compiled Wasm engine |
| `skills/suanxincpp/` | Open-source Agent Skill (`SKILL.md` + `references/`) for writing SuanxinCPP code and integrating `@suanxin/*` |
| `scripts/` | Cross-platform build, Wasm compilation, typecheck, and submission validation scripts |
| `docs/` | Integration guides (`SUANXINCPP_INTERACTIVE_COMPONENTS.md`, `COMMUNITY_SUBMISSIONS.md`, `CM_POWER_MODE_INTEGRATION.md`) |

## Build, Test & Verification Commands

Prefer the Node scripts under `scripts/` (they work reliably across Linux, macOS, and Windows/SMB workspaces):

```bash
# Rust unit tests (lexer, parser, VM, step-trace, creative extension)
cargo test --workspace --quiet

# Compile both Rust crates to Wasm (with wasm-opt -Oz and .br/.gz)
node scripts/build_wasm.mjs

# Full build: Wasm + all 5 workspace packages + MCP server + Playground + Docs
node scripts/build_all.mjs

# TypeScript type-check across all 7 workspace targets
node scripts/typecheck_all.mjs

# Validate community submissions (compiles & runs via Wasm)
node scripts/validate_community_submissions.mjs

# MCP server standalone build & stdio protocol smoke test
node mcp/scripts/build.mjs
node mcp/scripts/test_mcp.mjs
```

## Key Architectural Invariants

1. **Micro-kernel isolation**: Keep `packages/core/crate` pure C++ + `VmExtension` / `__host_syscall`. Never hardcode creative graphics, turtle, or audio primitives into `suanxincpp-core`; implement them in `packages/creative/crate`.
2. **Wasm export names**: `suanxincpp-creative` depends on `suanxincpp-core` and re-exports `#[wasm_bindgen]` items into the same cdylib. Keep core's trace session named `CoreTraceSession` (`js_name = CoreTraceSession`) so it never collides with creative's `TraceSession`.
3. **Interactive stepping without SharedArrayBuffer**: Both `@suanxin/cpp-core` and `@suanxin/cpp-creative` support true single-step debugging and interactive `cin`/`scanf`/`getline` pause/resume even without COOP/COEP headers via `CoreTraceSession` / `TraceSession`. Always keep `isRunningRef` and `isWaitingForInputRef` updated synchronously alongside React state in hooks, and guard `run(sourceOverride?, inputOverride?)` / `step(codeOverride?)` with `typeof ... === 'string'` so DOM/React `MouseEvent` objects never leak into `COMPILE`.
4. **Examples single source of truth**: Add or edit examples only in `packages/examples/src/` (or `packages/examples/src/community/<slug>/` for community submissions). Do not duplicate `.cpp` files into `apps/playground/`.
5. **Lockfile safety for `mcp/`**: `mcp/` intentionally lives outside `pnpm-workspace.yaml` and uses zero third-party runtime dependencies so `pnpm install --frozen-lockfile` in CI stays clean and `npx @suanxin/cpp-mcp` starts instantaneously.
6. **Public branding**: User-facing copy refers to the product as "算心 WebC++ 引擎" / "网页 C++ 即时创意引擎" (Suanxin WebC++ Engine), not "Wasm engine" as a feature name.

## Verification Checklist Before Finishing Changes

- Rust crate changes: `cargo test --workspace --quiet` + `node scripts/build_wasm.mjs`
- Shared package / worker / hook changes: `node scripts/build_all.mjs` + `node scripts/typecheck_all.mjs`
- Example or submission changes: `node scripts/validate_community_submissions.mjs`
- MCP changes: `node mcp/scripts/build.mjs` + `node mcp/scripts/test_mcp.mjs`
