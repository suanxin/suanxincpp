# Changelog

All notable changes to **SuanxinCPP** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Open-source release under the **Apache License 2.0** (full engine including Core, Creative, Helper, CM Power Mode, Examples, Playground, and Docs).
- Statement-level execution trace recording (`record_trace` & `TraceSession`) with `do-while` and struct methods support.
- Unified `pnpm` workspace configuration, npm package `exports`/`files` metadata, and `crates.io` metadata.
- GitHub Actions CI (`cargo test`, TypeScript checks, Wasm & app builds) and Cloudflare Pages / GitHub Pages deployment configs with COOP/COEP cross-origin isolation support.
