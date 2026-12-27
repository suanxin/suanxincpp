# suanxincpp-creative

Creative visualization, Python-style Turtle graphics, multi-layer 2D geometry primitives, audio synthesis commands, and image drawing extension (`VmExtension`) built on top of [`suanxincpp-core`](https://crates.io/crates/suanxincpp-core).

Part of the [SuanxinCPP](https://github.com/suanxin/suanxincpp) project.

## Highlights

- Implements `suanxincpp_core::vm::VmExtension` to inject `<turtle.h>` and `<creative.h>` commands cleanly into the core C++ VM.
- Multi-layer offscreen canvas command emission, `delay(ms)` frame animation, keyboard/mouse queries, procedural music/audio commands, and geometric evaluation telemetry.
- Compiles to a compact `wasm32-unknown-unknown` bundle via `wasm-pack`.

## License

Licensed under the [Apache License, Version 2.0](https://www.apache.org/licenses/LICENSE-2.0).
