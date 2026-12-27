pub mod creative_builtins;
pub mod creative_ext;
pub mod turtle;

use wasm_bindgen::prelude::*;
use suanxincpp_core::vm::trace::CoreTraceSession;
use suanxincpp_core::wasm::{
    parse_optional_trace_limits, parse_optional_watch_vars, serialize_trace_js, WasmEngine,
};

pub use creative_builtins::{create_audio_command, AudioNote};
pub use creative_ext::CreativeExtension;
pub use turtle::*;

/// 商业创意执行引擎 (Creative Wasm Engine)
/// 基于 suanxincpp-core 构建，通过 VmExtension 插件注入专有海龟算法、几何路径、音频与图片多媒体指令
#[wasm_bindgen]
pub struct CreativeWasmEngine {
    inner: WasmEngine,
}

#[wasm_bindgen]
impl CreativeWasmEngine {
    #[wasm_bindgen(constructor)]
    pub fn new(max_depth: Option<usize>, mode: Option<String>) -> Self {
        let effective_mode = mode.or_else(|| Some("auto".to_string()));
        Self {
            inner: WasmEngine::new(max_depth, effective_mode)
                .with_extension_factory(|| Box::new(CreativeExtension::new())),
        }
    }

    pub fn set_engine_mode(&mut self, mode_str: &str) {
        self.inner.set_engine_mode(mode_str);
    }

    pub fn get_effective_mode(&self) -> String {
        self.inner.get_effective_mode()
    }

    pub fn set_max_recursion_depth(&mut self, depth: usize) {
        self.inner.set_max_recursion_depth(depth);
    }

    pub fn set_step_mode(&mut self, enabled: bool) {
        self.inner.set_step_mode(enabled);
    }

    pub fn is_step_mode(&self) -> bool {
        self.inner.is_step_mode()
    }

    pub fn compile(&mut self, source: &str, mode_override: Option<String>) -> JsValue {
        self.inner.compile(source, mode_override)
    }

    pub fn run_slice(&mut self, max_steps: u32) -> JsValue {
        self.inner.run_slice(max_steps)
    }

    pub fn step_ast(&mut self) -> JsValue {
        self.inner.step_ast()
    }

    pub fn step_line(&mut self) -> JsValue {
        self.inner.step_line()
    }

    pub fn step_frames(&mut self, frame_count: u32) -> JsValue {
        self.inner.step_frames(frame_count)
    }

    pub fn feed_input(&mut self, text: &str) {
        self.inner.feed_input(text);
    }

    pub fn get_stdout(&mut self) -> String {
        self.inner.get_stdout()
    }

    pub fn get_draw_commands(&mut self) -> JsValue {
        self.inner.get_draw_commands()
    }

    pub fn get_call_stack(&self) -> JsValue {
        self.inner.get_call_stack()
    }

    pub fn get_current_line(&self) -> usize {
        self.inner.get_current_line()
    }

    pub fn static_lint(&self, source: &str) -> JsValue {
        self.inner.static_lint(source)
    }

    pub fn feed_mouse_move(&mut self, x: f64, y: f64) {
        self.inner.feed_mouse_move(x, y);
    }

    pub fn feed_mouse_down(&mut self, button: i32) {
        self.inner.feed_mouse_down(button);
    }

    pub fn feed_mouse_up(&mut self, button: i32) {
        self.inner.feed_mouse_up(button);
    }

    pub fn feed_key_down(&mut self, key_code: i32, key_char: &str) {
        self.inner.feed_key_down(key_code, key_char);
    }

    pub fn feed_key_up(&mut self, key_code: i32, key_char: Option<String>) {
        self.inner.feed_key_up(key_code, key_char);
    }

    pub fn get_geometric_telemetry(&self) -> JsValue {
        self.inner.get_geometric_telemetry()
    }

    pub fn read_variables(&self, names: JsValue) -> JsValue {
        self.inner.read_variables(names)
    }

    pub fn inject_mock_event(&mut self, event_type: &str, payload: JsValue) {
        self.inner.inject_mock_event(event_type, payload);
    }

    #[wasm_bindgen(unchecked_return_type = "TraceResult")]
    pub fn record_trace(
        &self,
        source: &str,
        #[wasm_bindgen(unchecked_optional_param_type = "string | null")]
        stdin: Option<String>,
        #[wasm_bindgen(unchecked_optional_param_type = "string | null")]
        mode_override: Option<String>,
        #[wasm_bindgen(unchecked_optional_param_type = "Array<string> | null")]
        watch_vars: Option<JsValue>,
        #[wasm_bindgen(unchecked_optional_param_type = "TraceLimits | null")]
        limits: Option<JsValue>,
    ) -> JsValue {
        self.inner
            .record_trace(source, stdin, mode_override, watch_vars, limits)
    }
}

/// 同步有状态单步会话（不依赖 SharedArrayBuffer / Atomics.wait）
#[wasm_bindgen]
pub struct TraceSession {
    inner: CoreTraceSession,
}

#[wasm_bindgen]
impl TraceSession {
    #[wasm_bindgen(constructor)]
    pub fn new(max_depth: Option<usize>, mode: Option<String>) -> Self {
        let effective_mode = mode.or_else(|| Some("auto".to_string()));
        Self {
            inner: CoreTraceSession::new(max_depth, effective_mode)
                .with_extension_factory(|| Box::new(CreativeExtension::new())),
        }
    }

    #[wasm_bindgen(unchecked_return_type = "TraceInitResult")]
    pub fn init(
        &mut self,
        source: &str,
        #[wasm_bindgen(unchecked_optional_param_type = "string | null")]
        stdin: Option<String>,
        #[wasm_bindgen(unchecked_optional_param_type = "Array<string> | null")]
        watch_vars: Option<JsValue>,
        #[wasm_bindgen(unchecked_optional_param_type = "TraceLimits | null")]
        limits: Option<JsValue>,
    ) -> JsValue {
        let parsed_watch = parse_optional_watch_vars(watch_vars);
        let parsed_limits = parse_optional_trace_limits(limits);
        let res = self
            .inner
            .init(source, stdin.as_deref(), None, parsed_watch, parsed_limits);
        serialize_trace_js(&res)
    }

    #[wasm_bindgen(unchecked_return_type = "TraceStepResult")]
    pub fn next(&mut self) -> JsValue {
        let res = self.inner.next();
        serialize_trace_js(&res)
    }

    #[wasm_bindgen(js_name = feedInput)]
    pub fn feed_input(&mut self, text: &str) {
        self.inner.feed_input(text);
    }

    pub fn reset(&mut self) {
        self.inner.reset();
    }
}
