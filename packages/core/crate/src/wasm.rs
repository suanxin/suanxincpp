use crate::diagnostics::{Diagnostic, Span};
use crate::engine_mode::EngineMode;
use crate::lexer::{ExtensionHints, Lexer};
use crate::parser::Parser;
use crate::vm::{StepResult, VirtualMachine, Value, VmExtension};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

#[cfg(feature = "step-trace")]
#[wasm_bindgen(typescript_custom_section)]
const TRACE_TS_TYPES: &'static str = r#"
export interface TraceLimits {
    maxSteps?: number;
    maxDraws?: number;
    maxOutputChars?: number;
    maxWallTimeMs?: number;
    eofPolicy?: 'pause' | 'eof';
}

export interface TraceErrorInfo {
    message: string;
    line?: number;
    col?: number;
}

export interface TraceStep {
    index: number;
    line: number;
    col: number;
    endLine?: number;
    stmtId?: number;
    stepKind: 'stmt' | 'cond' | 'step' | 'init' | 'exit';
    condResult?: boolean;
    functionName?: string;
    callDepth?: number;
    delayMs?: number;
    vars: Record<string, number | string | boolean>;
    varsAfter: Record<string, number | string | boolean>;
    stdoutAfter: string;
    drawsAfter: any[];
}

export interface TraceResult {
    status: 'finished' | 'error' | 'needs_input' | 'limit_exceeded';
    reason?: 'steps' | 'draws' | 'output' | 'wall_time';
    inputLine?: number;
    exitCode?: number;
    stdout: string;
    steps: TraceStep[];
    error?: TraceErrorInfo;
    formattedError?: string;
}

export type TraceInitResult =
    | { status: 'ready'; nextLine: number; nextCol: number; vars: Record<string, number | string | boolean> }
    | { status: 'error'; error: TraceErrorInfo; formattedError?: string };

export type TraceStepResult =
    | { status: 'step'; step: TraceStep }
    | { status: 'finished'; exitCode?: number; stdout: string }
    | { status: 'needs_input'; inputLine: number; message?: string }
    | { status: 'limit_exceeded'; reason: 'steps' | 'draws' | 'output' | 'wall_time'; stdout?: string }
    | { status: 'error'; error: TraceErrorInfo; formattedError?: string };
"#;

#[cfg(feature = "step-trace")]
pub fn serialize_trace_js<T: Serialize>(value: &T) -> JsValue {
    let serializer = serde_wasm_bindgen::Serializer::new().serialize_maps_as_objects(true);
    value.serialize(&serializer).unwrap_or(JsValue::NULL)
}

#[cfg(feature = "step-trace")]
pub fn parse_optional_watch_vars(val: Option<JsValue>) -> Option<Vec<String>> {
    let val = val?;
    if val.is_undefined() || val.is_null() {
        return None;
    }
    if let Some(s) = val.as_string() {
        return Some(vec![s]);
    }
    serde_wasm_bindgen::from_value::<Vec<String>>(val).ok()
}

#[cfg(feature = "step-trace")]
pub fn parse_optional_trace_limits(val: Option<JsValue>) -> Option<crate::vm::trace::TraceLimits> {
    let val = val?;
    if val.is_undefined() || val.is_null() {
        return None;
    }
    serde_wasm_bindgen::from_value::<crate::vm::trace::TraceLimits>(val).ok()
}

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = globalThis, js_name = sxc_host_delay, catch)]
    fn call_sxc_delay(
        ms: u32,
        stdout: &str,
        draws_json: &str,
        line: usize,
        stack_json: &str,
    ) -> Result<(), JsValue>;

    #[wasm_bindgen(js_namespace = globalThis, js_name = webcpp_host_delay, catch)]
    fn call_legacy_delay(
        ms: u32,
        stdout: &str,
        draws_json: &str,
        line: usize,
        stack_json: &str,
    ) -> Result<(), JsValue>;

    #[wasm_bindgen(js_namespace = globalThis, js_name = sxc_host_request_input, catch)]
    fn call_sxc_request_input(
        stdout: &str,
        draws_json: &str,
        line: usize,
        stack_json: &str,
    ) -> Result<JsValue, JsValue>;

    #[wasm_bindgen(js_namespace = globalThis, js_name = webcpp_host_request_input, catch)]
    fn call_legacy_request_input(
        stdout: &str,
        draws_json: &str,
        line: usize,
        stack_json: &str,
    ) -> Result<JsValue, JsValue>;

    #[wasm_bindgen(js_namespace = globalThis, js_name = sxc_host_step, catch)]
    fn call_sxc_step(
        line: usize,
        col: usize,
        stdout: &str,
        draws_json: &str,
        stack_json: &str,
    ) -> Result<(), JsValue>;

    #[wasm_bindgen(js_namespace = globalThis, js_name = webcpp_host_step, catch)]
    fn call_legacy_step(
        line: usize,
        col: usize,
        stdout: &str,
        draws_json: &str,
        stack_json: &str,
    ) -> Result<(), JsValue>;

    #[wasm_bindgen(js_namespace = globalThis, js_name = sxc_host_is_paused, catch)]
    fn call_sxc_is_paused() -> Result<JsValue, JsValue>;
}

pub fn trigger_host_delay(
    ms: u32,
    stdout: &str,
    draws_json: &str,
    line: usize,
    stack_json: &str,
) {
    if call_sxc_delay(ms, stdout, draws_json, line, stack_json).is_err() {
        let _ = call_legacy_delay(ms, stdout, draws_json, line, stack_json);
    }
}

pub fn trigger_host_request_input(
    stdout: &str,
    draws_json: &str,
    line: usize,
    stack_json: &str,
) -> Option<String> {
    if let Ok(val) = call_sxc_request_input(stdout, draws_json, line, stack_json) {
        if !val.is_undefined() && !val.is_null() {
            return val.as_string();
        }
    }
    if let Ok(val) = call_legacy_request_input(stdout, draws_json, line, stack_json) {
        val.as_string()
    } else {
        None
    }
}

pub fn trigger_host_step(
    line: usize,
    col: usize,
    stdout: &str,
    draws_json: &str,
    stack_json: &str,
) {
    if call_sxc_step(line, col, stdout, draws_json, stack_json).is_err() {
        let _ = call_legacy_step(line, col, stdout, draws_json, stack_json);
    }
}

pub fn trigger_host_is_paused() -> bool {
    #[cfg(target_arch = "wasm32")]
    {
        if let Ok(val) = call_sxc_is_paused() {
            val.is_truthy()
        } else {
            false
        }
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        false
    }
}

#[derive(Serialize, Deserialize)]
pub struct CompileResult {
    pub success: bool,
    pub error: Option<Diagnostic>,
    pub formatted_error: Option<String>,
}

#[derive(Serialize, Deserialize)]
pub struct StepOutput {
    pub status: String, // "running", "yielded", "delayed", "needs_input", "finished", "error"
    pub current_line: usize,
    pub active_span: Span,
    pub delay_ms: Option<u32>,
    pub exit_code: Option<i32>,
    pub error: Option<Diagnostic>,
    pub formatted_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisualCallFrame {
    pub function_name: String,
    pub line: usize,
    pub locals: Vec<(String, String)>,
}

#[wasm_bindgen]
pub struct WasmEngine {
    vm: Option<VirtualMachine>,
    custom_max_depth: Option<usize>,
    last_source: String,
    mode: EngineMode,
    extension_factory: Option<fn() -> Box<dyn VmExtension>>,
    #[cfg(feature = "step-trace")]
    pending_step_mode: Option<bool>,
}

impl WasmEngine {
    pub fn with_extension_factory(mut self, factory: fn() -> Box<dyn VmExtension>) -> Self {
        self.extension_factory = Some(factory);
        self
    }

    /// 向扩展包询问编译期提示（专属头文件/关键字/类型名）。
    /// 没有挂载扩展时返回空提示，核心解释器只认标准 C++。
    fn extension_hints(&self) -> ExtensionHints {
        match self.extension_factory {
            Some(factory) => factory().lexer_hints(),
            None => ExtensionHints::default(),
        }
    }
}

#[wasm_bindgen]
impl WasmEngine {
    #[wasm_bindgen(constructor)]
    pub fn new(max_depth: Option<usize>, mode: Option<String>) -> Self {
        let engine_mode = mode
            .as_deref()
            .map(EngineMode::from_str_loose)
            .unwrap_or(EngineMode::Auto);

        Self {
            vm: None,
            custom_max_depth: max_depth,
            last_source: String::new(),
            mode: engine_mode,
            extension_factory: None,
            #[cfg(feature = "step-trace")]
            pending_step_mode: None,
        }
    }

    pub fn set_engine_mode(&mut self, mode_str: &str) {
        self.mode = EngineMode::from_str_loose(mode_str);
    }

    pub fn get_effective_mode(&self) -> String {
        if let Some(ref vm) = self.vm {
            vm.effective_mode.as_str().to_string()
        } else {
            self.mode.as_str().to_string()
        }
    }

    pub fn set_max_recursion_depth(&mut self, depth: usize) {
        self.custom_max_depth = Some(depth);
        if let Some(ref mut vm) = self.vm {
            vm.max_recursion_depth = depth;
        }
    }

    pub fn set_step_mode(&mut self, enabled: bool) {
        if let Some(ref mut vm) = self.vm {
            vm.step_mode = enabled;
        } else {
            #[cfg(feature = "step-trace")]
            {
                self.pending_step_mode = Some(enabled);
            }
        }
    }

    pub fn is_step_mode(&self) -> bool {
        if let Some(ref vm) = self.vm {
            vm.step_mode
        } else {
            #[cfg(feature = "step-trace")]
            {
                self.pending_step_mode.unwrap_or(false)
            }
            #[cfg(not(feature = "step-trace"))]
            {
                false
            }
        }
    }

    pub fn compile(&mut self, source: &str, mode_override: Option<String>) -> JsValue {
        self.last_source = source.to_string();
        let target_mode = mode_override
            .as_deref()
            .map(EngineMode::from_str_loose)
            .unwrap_or(self.mode);

        let hints = self.extension_hints();
        let mut lexer = Lexer::with_hints(source, hints);
        let tokens = match lexer.tokenize() {
            Ok(toks) => toks,
            Err(diag) => {
                let fmt = diag.format_gcc("main.cpp", source);
                let res = CompileResult {
                    success: false,
                    error: Some(diag),
                    formatted_error: Some(fmt),
                };
                return serde_wasm_bindgen::to_value(&res).unwrap();
            }
        };

        let header_info = lexer.header_info;
        let mut parser = Parser::new(tokens)
            .with_header_info(header_info)
            .with_extension_types(hints.type_names);
        let program = match parser.parse_program() {
            Ok(prog) => prog,
            Err(diag) => {
                let fmt = diag.format_gcc("main.cpp", source);
                let res = CompileResult {
                    success: false,
                    error: Some(diag),
                    formatted_error: Some(fmt),
                };
                return serde_wasm_bindgen::to_value(&res).unwrap();
            }
        };

        let mut vm = VirtualMachine::new_with_mode(program, self.custom_max_depth, target_mode);
        if let Some(factory) = self.extension_factory {
            vm.set_extension(factory());
        }
        #[cfg(feature = "step-trace")]
        if let Some(pending) = self.pending_step_mode.take() {
            vm.step_mode = pending;
        }
        if let Err(diag) = vm.initialize() {
            let fmt = diag.format_gcc("main.cpp", source);
            let res = CompileResult {
                success: false,
                error: Some(diag),
                formatted_error: Some(fmt),
            };
            return serde_wasm_bindgen::to_value(&res).unwrap();
        }

        self.vm = Some(vm);

        let res = CompileResult {
            success: true,
            error: None,
            formatted_error: None,
        };
        serde_wasm_bindgen::to_value(&res).unwrap()
    }

    pub fn run_slice(&mut self, max_steps: u32) -> JsValue {
        let vm = match self.vm.as_mut() {
            Some(v) => v,
            None => {
                let out = StepOutput {
                    status: "error".to_string(),
                    current_line: 0,
                    active_span: Span::default(),
                    delay_ms: None,
                    exit_code: None,
                    error: None,
                    formatted_error: Some("引擎未编译代码".to_string()),
                };
                return serde_wasm_bindgen::to_value(&out).unwrap();
            }
        };

        let res = vm.run_slice(max_steps as u64);
        let current_line = vm.current_line;
        let active_span = vm.active_span;

        let out = match res {
            StepResult::Running => StepOutput {
                status: "running".to_string(),
                current_line,
                active_span,
                delay_ms: None,
                exit_code: None,
                error: None,
                formatted_error: None,
            },
            StepResult::Paused(line) => StepOutput {
                status: "paused".to_string(),
                current_line: line,
                active_span,
                delay_ms: None,
                exit_code: None,
                error: None,
                formatted_error: None,
            },
            StepResult::Yielded => StepOutput {
                status: "yielded".to_string(),
                current_line,
                active_span,
                delay_ms: None,
                exit_code: None,
                error: None,
                formatted_error: None,
            },
            StepResult::NeedsInput => StepOutput {
                status: "needs_input".to_string(),
                current_line,
                active_span,
                delay_ms: None,
                exit_code: None,
                error: None,
                formatted_error: None,
            },
            StepResult::Delayed(ms) => StepOutput {
                status: "delayed".to_string(),
                current_line,
                active_span,
                delay_ms: Some(ms),
                exit_code: None,
                error: None,
                formatted_error: None,
            },
            StepResult::Finished(code) => StepOutput {
                status: "finished".to_string(),
                current_line,
                active_span,
                delay_ms: None,
                exit_code: Some(code),
                error: None,
                formatted_error: None,
            },
            StepResult::Error(diag) => {
                let fmt = diag.format_gcc("main.cpp", &self.last_source);
                StepOutput {
                    status: "error".to_string(),
                    current_line,
                    active_span,
                    delay_ms: None,
                    exit_code: None,
                    error: Some(diag),
                    formatted_error: Some(fmt),
                }
            }
        };

        serde_wasm_bindgen::to_value(&out).unwrap()
    }

    pub fn feed_input(&mut self, text: &str) {
        if let Some(ref mut vm) = self.vm {
            vm.builtins.append_stdin(text);
        }
    }

    pub fn get_stdout(&mut self) -> String {
        if let Some(ref mut vm) = self.vm {
            vm.builtins.flush_stdout()
        } else {
            String::new()
        }
    }

    pub fn get_draw_commands(&mut self) -> JsValue {
        if let Some(ref mut vm) = self.vm {
            let cmds = vm.builtins.flush_draw_commands();
            serde_wasm_bindgen::to_value(&cmds).unwrap()
        } else {
            serde_wasm_bindgen::to_value(&Vec::<crate::builtins::DrawCommand>::new()).unwrap()
        }
    }

    pub fn get_current_line(&self) -> usize {
        self.vm.as_ref().map(|v| v.current_line).unwrap_or(0)
    }

    pub fn get_call_stack(&self) -> JsValue {
        if let Some(ref vm) = self.vm {
            let frames = vm.get_visual_call_stack();
            serde_wasm_bindgen::to_value(&frames).unwrap()
        } else {
            serde_wasm_bindgen::to_value(&Vec::<VisualCallFrame>::new()).unwrap()
        }
    }

    pub fn feed_mouse_move(&mut self, x: f64, y: f64) {
        if let Some(ref mut vm) = self.vm {
            vm.builtins.feed_mouse_move(x, y);
        }
    }

    pub fn feed_mouse_down(&mut self, button: i32) {
        if let Some(ref mut vm) = self.vm {
            vm.builtins.feed_mouse_down(button);
        }
    }

    pub fn feed_mouse_up(&mut self, button: i32) {
        if let Some(ref mut vm) = self.vm {
            vm.builtins.feed_mouse_up(button);
        }
    }

    pub fn feed_key_down(&mut self, key_code: i32, key_char: &str) {
        if let Some(ref mut vm) = self.vm {
            vm.builtins.feed_key_down_str(key_code, key_char);
        }
    }

    pub fn feed_key_up(&mut self, key_code: i32, key_char: Option<String>) {
        if let Some(ref mut vm) = self.vm {
            vm.builtins.feed_key_up_str(key_code, key_char.as_deref().unwrap_or(""));
        }
    }

    pub fn get_geometric_telemetry(&self) -> JsValue {
        if let Some(ref vm) = self.vm {
            let telem = vm.get_geometric_telemetry();
            serde_wasm_bindgen::to_value(&telem).unwrap_or(JsValue::NULL)
        } else {
            serde_wasm_bindgen::to_value(&crate::vm::GeometricTelemetry {
                is_closed: false,
                displacement: 0.0,
                winding_number: 0.0,
                abs_turn_angle_sum: 0.0,
                total_commands: 0,
                total_line_count: 0,
                unique_edge_count: 0,
                overlap_ratio: 1.0,
                bounding_box: crate::vm::BoundingBox::default(),
            })
            .unwrap_or(JsValue::NULL)
        }
    }

    pub fn read_variables(&self, names: JsValue) -> JsValue {
        let vm = match self.vm.as_ref() {
            Some(v) => v,
            None => return JsValue::NULL,
        };

        let names_vec: Vec<String> = if names.is_string() {
            vec![names.as_string().unwrap()]
        } else {
            serde_wasm_bindgen::from_value(names).unwrap_or_default()
        };

        let obj = js_sys::Object::new();
        for name in names_vec {
            if let Some(val) = vm.get_variable_value(&name) {
                let js_val = match val {
                    Value::Int(i) => JsValue::from_f64(i as f64),
                    Value::LongLong(l) => JsValue::from_f64(l as f64),
                    Value::Float(f) => JsValue::from_f64(f as f64),
                    Value::Double(d) => JsValue::from_f64(d),
                    Value::Bool(b) => JsValue::from_bool(b),
                    Value::Char(c) => JsValue::from_str(&c.to_string()),
                    Value::String(s) => JsValue::from_str(&s),
                    _ => JsValue::NULL,
                };
                if !js_val.is_null() {
                    let _ = js_sys::Reflect::set(&obj, &JsValue::from_str(&name), &js_val);
                }
            }
        }
        obj.into()
    }


    pub fn inject_mock_event(&mut self, event_type: &str, payload: JsValue) {
        let vm = match self.vm.as_mut() {
            Some(v) => v,
            None => return,
        };

        match event_type.to_lowercase().as_str() {
            "keydown" => {
                let key_str = if payload.is_string() {
                    payload.as_string().unwrap_or_default()
                } else if let Ok(val) = js_sys::Reflect::get(&payload, &JsValue::from_str("key")) {
                    if !val.is_undefined() && !val.is_null() {
                        val.as_string().unwrap_or_default()
                    } else if let Ok(code_val) =
                        js_sys::Reflect::get(&payload, &JsValue::from_str("keyCode"))
                    {
                        code_val
                            .as_f64()
                            .map(|n| (n as i32).to_string())
                            .unwrap_or_default()
                    } else if let Ok(kc_val) =
                        js_sys::Reflect::get(&payload, &JsValue::from_str("key_code"))
                    {
                        kc_val.as_string().unwrap_or_default()
                    } else {
                        String::new()
                    }
                } else {
                    String::new()
                };
                vm.inject_mock_event(crate::builtins::MockEvent::KeyDown { key_code: key_str });
            }
            "keyup" => {
                let key_str = if payload.is_string() {
                    payload.as_string().unwrap_or_default()
                } else if let Ok(val) = js_sys::Reflect::get(&payload, &JsValue::from_str("key")) {
                    if !val.is_undefined() && !val.is_null() {
                        val.as_string().unwrap_or_default()
                    } else if let Ok(code_val) =
                        js_sys::Reflect::get(&payload, &JsValue::from_str("keyCode"))
                    {
                        code_val
                            .as_f64()
                            .map(|n| (n as i32).to_string())
                            .unwrap_or_default()
                    } else if let Ok(kc_val) =
                        js_sys::Reflect::get(&payload, &JsValue::from_str("key_code"))
                    {
                        kc_val.as_string().unwrap_or_default()
                    } else {
                        String::new()
                    }
                } else {
                    String::new()
                };
                vm.inject_mock_event(crate::builtins::MockEvent::KeyUp { key_code: key_str });
            }
            "mousedown" | "click" => {
                let x = js_sys::Reflect::get(&payload, &JsValue::from_str("x"))
                    .ok()
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0);
                let y = js_sys::Reflect::get(&payload, &JsValue::from_str("y"))
                    .ok()
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0);
                vm.inject_mock_event(crate::builtins::MockEvent::MouseDown { x, y });
            }
            "mousemove" => {
                let x = js_sys::Reflect::get(&payload, &JsValue::from_str("x"))
                    .ok()
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0);
                let y = js_sys::Reflect::get(&payload, &JsValue::from_str("y"))
                    .ok()
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0);
                vm.inject_mock_event(crate::builtins::MockEvent::MouseMove { x, y });
            }
            _ => {}
        }
    }

    pub fn step_frames(&mut self, frame_count: u32) -> JsValue {
        let vm = match self.vm.as_mut() {
            Some(v) => v,
            None => {
                let out = StepOutput {
                    status: "error".to_string(),
                    current_line: 0,
                    active_span: Span::default(),
                    delay_ms: None,
                    exit_code: None,
                    error: None,
                    formatted_error: Some("引擎未编译代码".to_string()),
                };
                return serde_wasm_bindgen::to_value(&out).unwrap();
            }
        };

        match vm.step_frames(frame_count) {
            Ok(_) => {
                let out = StepOutput {
                    status: if vm.is_finished {
                        "finished".to_string()
                    } else {
                        "running".to_string()
                    },
                    current_line: vm.current_line,
                    active_span: vm.active_span,
                    delay_ms: None,
                    exit_code: if vm.is_finished {
                        Some(vm.exit_code)
                    } else {
                        None
                    },
                    error: None,
                    formatted_error: None,
                };
                serde_wasm_bindgen::to_value(&out).unwrap()
            }
            Err(diag) => {
                let fmt = diag.format_gcc("main.cpp", &self.last_source);
                let out = StepOutput {
                    status: "error".to_string(),
                    current_line: vm.current_line,
                    active_span: vm.active_span,
                    delay_ms: None,
                    exit_code: None,
                    error: Some(diag),
                    formatted_error: Some(fmt),
                };
                serde_wasm_bindgen::to_value(&out).unwrap()
            }
        }
    }

    pub fn step_line(&mut self) -> JsValue {

        let vm = match self.vm.as_mut() {
            Some(v) => v,
            None => {
                let out = StepOutput {
                    status: "error".to_string(),
                    current_line: 0,
                    active_span: Span::default(),
                    delay_ms: None,
                    exit_code: None,
                    error: None,
                    formatted_error: Some("引擎未编译代码".to_string()),
                };
                return serde_wasm_bindgen::to_value(&out).unwrap();
            }
        };

        let start_line = vm.current_line;
        let mut steps = 0;
        let max_steps = 100_000;

        loop {
            let res = vm.run_slice(1);
            steps += 1;
            let active_span = vm.active_span;
            match res {
                StepResult::Running => {
                    if vm.current_line != start_line && vm.current_line != 0 {
                        let out = StepOutput {
                            status: "paused".to_string(),
                            current_line: vm.current_line,
                            active_span,
                            delay_ms: None,
                            exit_code: None,
                            error: None,
                            formatted_error: None,
                        };
                        return serde_wasm_bindgen::to_value(&out).unwrap();
                    }
                    if steps >= max_steps {
                        let out = StepOutput {
                            status: "running".to_string(),
                            current_line: vm.current_line,
                            active_span,
                            delay_ms: None,
                            exit_code: None,
                            error: None,
                            formatted_error: None,
                        };
                        return serde_wasm_bindgen::to_value(&out).unwrap();
                    }
                }
                StepResult::Paused(line) => {
                    let out = StepOutput {
                        status: "paused".to_string(),
                        current_line: line,
                        active_span,
                        delay_ms: None,
                        exit_code: None,
                        error: None,
                        formatted_error: None,
                    };
                    return serde_wasm_bindgen::to_value(&out).unwrap();
                }
                StepResult::Yielded => {
                    let out = StepOutput {
                        status: "yielded".to_string(),
                        current_line: vm.current_line,
                        active_span,
                        delay_ms: None,
                        exit_code: None,
                        error: None,
                        formatted_error: None,
                    };
                    return serde_wasm_bindgen::to_value(&out).unwrap();
                }
                StepResult::NeedsInput => {
                    let out = StepOutput {
                        status: "needs_input".to_string(),
                        current_line: vm.current_line,
                        active_span,
                        delay_ms: None,
                        exit_code: None,
                        error: None,
                        formatted_error: None,
                    };
                    return serde_wasm_bindgen::to_value(&out).unwrap();
                }
                StepResult::Delayed(ms) => {
                    let out = StepOutput {
                        status: "delayed".to_string(),
                        current_line: vm.current_line,
                        active_span,
                        delay_ms: Some(ms),
                        exit_code: None,
                        error: None,
                        formatted_error: None,
                    };
                    return serde_wasm_bindgen::to_value(&out).unwrap();
                }
                StepResult::Finished(code) => {
                    let out = StepOutput {
                        status: "finished".to_string(),
                        current_line: vm.current_line,
                        active_span,
                        delay_ms: None,
                        exit_code: Some(code),
                        error: None,
                        formatted_error: None,
                    };
                    return serde_wasm_bindgen::to_value(&out).unwrap();
                }
                StepResult::Error(diag) => {
                    let fmt = diag.format_gcc("main.cpp", &self.last_source);
                    let out = StepOutput {
                        status: "error".to_string(),
                        current_line: vm.current_line,
                        active_span,
                        delay_ms: None,
                        exit_code: None,
                        error: Some(diag),
                        formatted_error: Some(fmt),
                    };
                    return serde_wasm_bindgen::to_value(&out).unwrap();
                }
            }
        }
    }

    pub fn step_ast(&mut self) -> JsValue {
        let vm = match self.vm.as_mut() {
            Some(v) => v,
            None => {
                let out = StepOutput {
                    status: "error".to_string(),
                    current_line: 0,
                    active_span: Span::default(),
                    delay_ms: None,
                    exit_code: None,
                    error: None,
                    formatted_error: Some("引擎未编译代码".to_string()),
                };
                return serde_wasm_bindgen::to_value(&out).unwrap();
            }
        };

        let start_span = vm.active_span;
        let mut steps = 0;
        let max_steps = 10_000;

        loop {
            let res = vm.run_slice(1);
            steps += 1;
            let active_span = vm.active_span;
            match res {
                StepResult::Running => {
                    if (active_span != start_span && active_span != Span::default()) || steps >= max_steps {
                        let out = StepOutput {
                            status: "paused".to_string(),
                            current_line: vm.current_line,
                            active_span,
                            delay_ms: None,
                            exit_code: None,
                            error: None,
                            formatted_error: None,
                        };
                        return serde_wasm_bindgen::to_value(&out).unwrap();
                    }
                }
                StepResult::Paused(line) => {
                    let out = StepOutput {
                        status: "paused".to_string(),
                        current_line: line,
                        active_span,
                        delay_ms: None,
                        exit_code: None,
                        error: None,
                        formatted_error: None,
                    };
                    return serde_wasm_bindgen::to_value(&out).unwrap();
                }
                StepResult::Yielded => {
                    let out = StepOutput {
                        status: "yielded".to_string(),
                        current_line: vm.current_line,
                        active_span,
                        delay_ms: None,
                        exit_code: None,
                        error: None,
                        formatted_error: None,
                    };
                    return serde_wasm_bindgen::to_value(&out).unwrap();
                }
                StepResult::NeedsInput => {
                    let out = StepOutput {
                        status: "needs_input".to_string(),
                        current_line: vm.current_line,
                        active_span,
                        delay_ms: None,
                        exit_code: None,
                        error: None,
                        formatted_error: None,
                    };
                    return serde_wasm_bindgen::to_value(&out).unwrap();
                }
                StepResult::Delayed(ms) => {
                    let out = StepOutput {
                        status: "delayed".to_string(),
                        current_line: vm.current_line,
                        active_span,
                        delay_ms: Some(ms),
                        exit_code: None,
                        error: None,
                        formatted_error: None,
                    };
                    return serde_wasm_bindgen::to_value(&out).unwrap();
                }
                StepResult::Finished(code) => {
                    let out = StepOutput {
                        status: "finished".to_string(),
                        current_line: vm.current_line,
                        active_span,
                        delay_ms: None,
                        exit_code: Some(code),
                        error: None,
                        formatted_error: None,
                    };
                    return serde_wasm_bindgen::to_value(&out).unwrap();
                }
                StepResult::Error(diag) => {
                    let fmt = diag.format_gcc("main.cpp", &self.last_source);
                    let out = StepOutput {
                        status: "error".to_string(),
                        current_line: vm.current_line,
                        active_span,
                        delay_ms: None,
                        exit_code: None,
                        error: Some(diag),
                        formatted_error: Some(fmt),
                    };
                    return serde_wasm_bindgen::to_value(&out).unwrap();
                }
            }
        }
    }

 
 
 
 
    #[cfg(feature = "step-trace")]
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
        let parsed_watch = parse_optional_watch_vars(watch_vars);
        let parsed_limits = parse_optional_trace_limits(limits);
        let res = crate::vm::trace::record_trace_source(
            source,
            stdin.as_deref(),
            self.custom_max_depth,
            self.mode,
            mode_override.as_deref(),
            parsed_watch,
            parsed_limits,
            self.extension_factory,
        );
        serialize_trace_js(&res)
    }

    pub fn static_lint(&self, source: &str) -> JsValue {
        let hints = self.extension_hints();
        let mut lexer = Lexer::with_hints(source, hints);
        let tokens = match lexer.tokenize() {
            Ok(toks) => toks,
            Err(diag) => {
                let errs = vec![diag];
                return serde_wasm_bindgen::to_value(&errs).unwrap();
            }
        };

        let header_info = lexer.header_info;
        let mut parser = Parser::new(tokens)
            .with_header_info(header_info)
            .with_extension_types(hints.type_names);
        match parser.parse_program() {
            Ok(_) => {
                let empty: Vec<Diagnostic> = Vec::new();
                serde_wasm_bindgen::to_value(&empty).unwrap()
            }
            Err(diag) => {
                let errs = vec![diag];
                serde_wasm_bindgen::to_value(&errs).unwrap()
            }
        }
    }

}

/// 纯 C++ 核心同步有状态单步会话（不依赖 SharedArrayBuffer / Atomics.wait）
#[cfg(feature = "step-trace")]
#[wasm_bindgen(js_name = CoreTraceSession)]
pub struct CoreWasmTraceSession {
    inner: crate::vm::trace::CoreTraceSession,
}

#[cfg(feature = "step-trace")]
#[wasm_bindgen(js_class = CoreTraceSession)]
impl CoreWasmTraceSession {
    #[wasm_bindgen(constructor)]
    pub fn new(max_depth: Option<usize>, mode: Option<String>) -> Self {
        Self {
            inner: crate::vm::trace::CoreTraceSession::new(max_depth, mode),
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
