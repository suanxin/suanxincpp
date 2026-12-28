use crate::ast::*;
use crate::builtins::{current_epoch_ms, DrawCommand};
use crate::diagnostics::{Diagnostic, Span};
use crate::engine_mode::EngineMode;
use crate::lexer::{ExtensionHints, Lexer};
use crate::parser::Parser;
use crate::vm::{CallFrame, ControlFlow, Pointer, Value, VirtualMachine, VmExtension};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};

const TEMP_VAR_PREFIX: &str = "__sxc_tmp_";
const DEFAULT_MAX_STEPS: u32 = 500;
const HARD_MAX_STEPS: u32 = 5000;
const HARD_MAX_SESSION_STEPS: u32 = 500_000;
const DEFAULT_MAX_DRAWS: u32 = 2000;
const DEFAULT_MAX_OUTPUT_CHARS: u32 = 8000;
const DEFAULT_MAX_WALL_TIME_MS: u32 = 2000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum EofPolicy {
    #[default]
    Pause,
    Eof,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TraceLimits {
    pub max_steps: Option<u32>,
    pub max_draws: Option<u32>,
    pub max_output_chars: Option<u32>,
    pub max_wall_time_ms: Option<u32>,
    pub eof_policy: Option<EofPolicy>,
}

#[derive(Debug, Clone, Copy)]
pub struct ResolvedTraceLimits {
    pub max_steps: u32,
    pub max_draws: u32,
    pub max_output_chars: u32,
    pub max_wall_time_ms: u32,
    pub eof_policy: EofPolicy,
}

impl ResolvedTraceLimits {
    pub fn from_option(limits: Option<TraceLimits>) -> Self {
        Self::from_option_with_cap(limits, HARD_MAX_STEPS)
    }

    pub fn from_option_for_session(limits: Option<TraceLimits>) -> Self {
        Self::from_option_with_cap(limits, HARD_MAX_SESSION_STEPS)
    }

    fn from_option_with_cap(limits: Option<TraceLimits>, hard_max_steps: u32) -> Self {
        let l = limits.unwrap_or_default();
        let max_steps = l
            .max_steps
            .unwrap_or(DEFAULT_MAX_STEPS)
            .clamp(1, hard_max_steps);
        let max_draws = l.max_draws.unwrap_or(DEFAULT_MAX_DRAWS).max(1);
        let max_output_chars = l
            .max_output_chars
            .unwrap_or(DEFAULT_MAX_OUTPUT_CHARS)
            .max(1);
        let max_wall_time_ms = l
            .max_wall_time_ms
            .unwrap_or(DEFAULT_MAX_WALL_TIME_MS)
            .max(1);
        let eof_policy = l.eof_policy.unwrap_or(EofPolicy::Pause);
        Self {
            max_steps,
            max_draws,
            max_output_chars,
            max_wall_time_ms,
            eof_policy,
        }
    }
}

/// 标量快照值：确保所有整数/浮点均序列化为 JS `number`（避免 serde-wasm-bindgen 把 i64 序列化为 BigInt）
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum TraceValue {
    Int(i32),
    Float(f64),
    Bool(bool),
    Str(String),
}

impl TraceValue {
    pub fn from_value(val: &Value) -> Option<Self> {
        match val {
            Value::Int(i) => Some(TraceValue::Int(*i)),
            Value::UInt(u) => {
                if *u <= i32::MAX as u32 {
                    Some(TraceValue::Int(*u as i32))
                } else {
                    Some(TraceValue::Float(*u as f64))
                }
            }
            Value::LongLong(l) => {
                if *l >= i32::MIN as i64 && *l <= i32::MAX as i64 {
                    Some(TraceValue::Int(*l as i32))
                } else {
                    Some(TraceValue::Float(*l as f64))
                }
            }
            Value::ULongLong(u) => {
                if *u <= i32::MAX as u64 {
                    Some(TraceValue::Int(*u as i32))
                } else {
                    Some(TraceValue::Float(*u as f64))
                }
            }
            Value::Float(f) => Some(TraceValue::Float(*f as f64)),
            Value::Double(d) => Some(TraceValue::Float(*d)),
            Value::Bool(b) => Some(TraceValue::Bool(*b)),
            Value::Char(c) => Some(TraceValue::Str(c.to_string())),
            Value::String(s) => Some(TraceValue::Str(s.clone())),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TraceStep {
    pub index: u32,
    pub line: usize,
    pub col: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub end_line: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stmt_id: Option<u32>,
    pub step_kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cond_result: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub function_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub call_depth: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub delay_ms: Option<u32>,
    pub vars: BTreeMap<String, TraceValue>,
    pub vars_after: BTreeMap<String, TraceValue>,
    pub stdout_after: String,
    pub draws_after: Vec<DrawCommand>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TraceErrorInfo {
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub col: Option<usize>,
}

impl TraceErrorInfo {
    pub fn from_diag(diag: &Diagnostic) -> Self {
        Self {
            message: diag.message.clone(),
            line: if diag.span.start_line > 0 {
                Some(diag.span.start_line)
            } else {
                None
            },
            col: if diag.span.start_col > 0 {
                Some(diag.span.start_col)
            } else {
                None
            },
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TraceResult {
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub input_line: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exit_code: Option<i32>,
    pub stdout: String,
    pub steps: Vec<TraceStep>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<TraceErrorInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub formatted_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum TraceInitResult {
    #[serde(rename_all = "camelCase")]
    Ready {
        next_line: usize,
        next_col: usize,
        vars: BTreeMap<String, TraceValue>,
    },
    #[serde(rename_all = "camelCase")]
    Error {
        error: TraceErrorInfo,
        #[serde(skip_serializing_if = "Option::is_none")]
        formatted_error: Option<String>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum TraceStepResult {
    #[serde(rename_all = "camelCase")]
    Step { step: TraceStep },
    #[serde(rename_all = "camelCase")]
    Finished {
        #[serde(skip_serializing_if = "Option::is_none")]
        exit_code: Option<i32>,
        stdout: String,
    },
    #[serde(rename_all = "camelCase")]
    NeedsInput {
        input_line: usize,
        #[serde(skip_serializing_if = "Option::is_none")]
        message: Option<String>,
    },
    #[serde(rename_all = "camelCase")]
    LimitExceeded {
        reason: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        stdout: Option<String>,
    },
    #[serde(rename_all = "camelCase")]
    Error {
        error: TraceErrorInfo,
        #[serde(skip_serializing_if = "Option::is_none")]
        formatted_error: Option<String>,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ForPhase {
    Init,
    Cond,
    Body,
    Step,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum WhilePhase {
    Cond,
    Body,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum DoWhilePhase {
    Body,
    Cond,
}

#[derive(Debug, Clone)]
struct FuncFrameCtx {
    is_main: bool,
}

#[derive(Debug, Clone)]
enum CondOwner {
    If {
        then_branch: Stmt,
        else_branch: Option<Stmt>,
    },
    WhileLoop,
    ForLoop,
    DoWhileLoop,
}

#[derive(Debug, Clone)]
enum PendingTarget {
    Stmt {
        stmt: Stmt,
        step_kind: &'static str,
    },
    Cond {
        expr: Expr,
        owner: CondOwner,
    },
}

#[derive(Debug, Clone)]
enum RangeSourceData {
    StringRef { block_id: u32, offset: i32, len: usize },
    StringVal { chars: Vec<char> },
    ArrayOrVec { block_id: u32, len: usize },
    Map { block_id: u32, keys: Vec<String> },
    Values(Vec<Value>),
}

#[derive(Debug, Clone)]
enum ExecFrame {
    Block {
        stmts: Vec<Stmt>,
        pc: usize,
        func_ctx: Option<FuncFrameCtx>,
    },
    If {
        cond: Expr,
        then_branch: Stmt,
        else_branch: Option<Stmt>,
    },
    For {
        init: Option<Stmt>,
        cond: Option<Expr>,
        step: Option<Expr>,
        body: Stmt,
        phase: ForPhase,
    },
    While {
        cond: Expr,
        body: Stmt,
        phase: WhilePhase,
    },
    DoWhile {
        body: Stmt,
        cond: Expr,
        phase: DoWhilePhase,
    },
    RangeFor {
        var_type: Type,
        var_name: String,
        is_ref: bool,
        source: RangeSourceData,
        total_len: usize,
        idx: usize,
        body: Stmt,
        span: Span,
        prev_binding: Option<Pointer>,
        allocated_local_block: Option<u32>,
        in_body: bool,
    },
    PendingCall {
        target: PendingTarget,
        temp_name: String,
        temp_names_to_free: Vec<String>,
        orig_span: Span,
        received_return: Option<Value>,
    },
}

pub struct CoreTraceSession {
    custom_max_depth: Option<usize>,
    mode: EngineMode,
    extension_factory: Option<fn() -> Box<dyn VmExtension>>,

    vm: Option<VirtualMachine>,
    source: String,
    watch_vars: Vec<String>,
    limits: ResolvedTraceLimits,
    exec_stack: Vec<ExecFrame>,

    step_index: u32,
    total_draws: usize,
    total_output_chars: usize,
    total_stdout: String,
    start_epoch_ms: f64,
    temp_counter: u32,
    terminated: bool,
    terminal_result: Option<TraceStepResult>,
}

impl CoreTraceSession {
    pub fn new(max_depth: Option<usize>, mode: Option<String>) -> Self {
        let engine_mode = mode
            .as_deref()
            .map(EngineMode::from_str_loose)
            .unwrap_or(EngineMode::Auto);
        Self {
            custom_max_depth: max_depth,
            mode: engine_mode,
            extension_factory: None,
            vm: None,
            source: String::new(),
            watch_vars: Vec::new(),
            limits: ResolvedTraceLimits::from_option(None),
            exec_stack: Vec::new(),
            step_index: 0,
            total_draws: 0,
            total_output_chars: 0,
            total_stdout: String::new(),
            start_epoch_ms: 0.0,
            temp_counter: 0,
            terminated: false,
            terminal_result: None,
        }
    }

    pub fn with_extension_factory(mut self, factory: fn() -> Box<dyn VmExtension>) -> Self {
        self.extension_factory = Some(factory);
        self
    }

    pub fn reset(&mut self) {
        self.vm = None;
        self.source.clear();
        self.watch_vars.clear();
        self.exec_stack.clear();
        self.step_index = 0;
        self.total_draws = 0;
        self.total_output_chars = 0;
        self.total_stdout.clear();
        self.start_epoch_ms = 0.0;
        self.temp_counter = 0;
        self.terminated = false;
        self.terminal_result = None;
    }

    pub fn feed_input(&mut self, text: &str) {
        if let Some(ref mut vm) = self.vm {
            vm.builtins.append_stdin(text);
        }
    }

    fn extension_hints(&self) -> ExtensionHints {
        match self.extension_factory {
            Some(factory) => factory().lexer_hints(),
            None => ExtensionHints::default(),
        }
    }

    pub fn init(
        &mut self,
        source: &str,
        stdin: Option<&str>,
        mode_override: Option<&str>,
        watch_vars: Option<Vec<String>>,
        limits: Option<TraceLimits>,
    ) -> TraceInitResult {
        self.reset();
        self.source = source.to_string();
        self.watch_vars = watch_vars.unwrap_or_default();
        self.limits = ResolvedTraceLimits::from_option_for_session(limits);

        let target_mode = mode_override
            .map(EngineMode::from_str_loose)
            .unwrap_or(self.mode);

        let hints = self.extension_hints();
        let mut lexer = Lexer::with_hints(source, hints);
        let tokens = match lexer.tokenize() {
            Ok(toks) => toks,
            Err(diag) => {
                let fmt = diag.format_gcc("main.cpp", source);
                return TraceInitResult::Error {
                    error: TraceErrorInfo::from_diag(&diag),
                    formatted_error: Some(fmt),
                };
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
                return TraceInitResult::Error {
                    error: TraceErrorInfo::from_diag(&diag),
                    formatted_error: Some(fmt),
                };
            }
        };

        let mut vm = VirtualMachine::new_with_mode(program, self.custom_max_depth, target_mode);
        vm.recording_mode = true;
        vm.trace_eof_policy = self.limits.eof_policy;
        vm.step_limit = (self.limits.max_steps as u64).saturating_mul(50).max(50_000);
        if let Some(factory) = self.extension_factory {
            vm.set_extension(factory());
        }
        if let Some(input_text) = stdin {
            vm.builtins.set_stdin(input_text);
        }

        if let Err(diag) = vm.initialize() {
            let fmt = diag.format_gcc("main.cpp", source);
            return TraceInitResult::Error {
                error: TraceErrorInfo::from_diag(&diag),
                formatted_error: Some(fmt),
            };
        }

        let main_fn = match vm.find_function("main").cloned() {
            Some(f) => f,
            None => {
                let diag = Diagnostic::error(
                    "程序缺少 main 函数入口：int main() { ... }",
                    Span::default(),
                );
                let fmt = diag.format_gcc("main.cpp", source);
                return TraceInitResult::Error {
                    error: TraceErrorInfo::from_diag(&diag),
                    formatted_error: Some(fmt),
                };
            }
        };

        let main_body = main_fn.body.clone().unwrap_or_default();
        let (next_line, next_col) = peek_first_span(&main_body)
            .map(|sp| (sp.start_line, sp.start_col))
            .unwrap_or((main_fn.span.start_line, main_fn.span.start_col));

        let main_frame = CallFrame {
            function_name: "main".to_string(),
            locals: HashMap::new(),
            allocated_blocks: Vec::new(),
            struct_field_names: Vec::new(),
            current_line: next_line,
        };
        vm.call_stack.push(main_frame);
        vm.current_line = next_line;

        let initial_vars = capture_vars_snapshot(&vm, &self.watch_vars);

        self.exec_stack.push(ExecFrame::Block {
            stmts: main_body,
            pc: 0,
            func_ctx: Some(FuncFrameCtx { is_main: true }),
        });
        self.start_epoch_ms = current_epoch_ms();
        self.vm = Some(vm);

        TraceInitResult::Ready {
            next_line,
            next_col,
            vars: initial_vars,
        }
    }

    pub fn next(&mut self) -> TraceStepResult {
        if self.terminated {
            if let Some(ref res) = self.terminal_result {
                return res.clone();
            }
            return TraceStepResult::Finished {
                exit_code: self.vm.as_ref().map(|v| v.exit_code),
                stdout: self.total_stdout.clone(),
            };
        }

        let Some(mut vm) = self.vm.take() else {
            return TraceStepResult::Error {
                error: TraceErrorInfo {
                    message: "TraceSession 尚未初始化，请先调用 init()".to_string(),
                    line: None,
                    col: None,
                },
                formatted_error: Some("TraceSession 尚未初始化，请先调用 init()".to_string()),
            };
        };

        if vm.is_finished {
            let res = TraceStepResult::Finished {
                exit_code: Some(vm.exit_code),
                stdout: self.total_stdout.clone(),
            };
            self.terminated = true;
            self.terminal_result = Some(res.clone());
            self.vm = Some(vm);
            return res;
        }

        // 检查步数上限与墙钟超时（每 64 步抽样检查，避免 wasm32 下高频跨边界）
        if self.step_index >= self.limits.max_steps {
            vm.is_finished = true;
            let res = TraceStepResult::LimitExceeded {
                reason: "steps".to_string(),
                stdout: Some(self.total_stdout.clone()),
            };
            self.terminated = true;
            self.terminal_result = Some(res.clone());
            self.vm = Some(vm);
            return res;
        }
        if self.step_index > 0 && self.step_index % 64 == 0 {
            let elapsed = current_epoch_ms() - self.start_epoch_ms;
            if elapsed >= self.limits.max_wall_time_ms as f64 {
                vm.is_finished = true;
                let res = TraceStepResult::LimitExceeded {
                    reason: "wall_time".to_string(),
                    stdout: Some(self.total_stdout.clone()),
                };
                self.terminated = true;
                self.terminal_result = Some(res.clone());
                self.vm = Some(vm);
                return res;
            }
        }

        let outcome = self.advance_one_step(&mut vm);
        match &outcome {
            TraceStepResult::Finished { .. }
            | TraceStepResult::LimitExceeded { .. }
            | TraceStepResult::Error { .. } => {
                vm.is_finished = true;
                self.terminated = true;
                self.terminal_result = Some(outcome.clone());
            }
            TraceStepResult::NeedsInput { .. } => {
                // 不置 terminated，允许调用方 feedInput() 后继续 next()
            }
            TraceStepResult::Step { .. } => {}
        }

        self.vm = Some(vm);
        outcome
    }

    fn alloc_temp_name(&mut self) -> String {
        let id = self.temp_counter;
        self.temp_counter = self.temp_counter.wrapping_add(1);
        format!("{}{}", TEMP_VAR_PREFIX, id)
    }

    fn make_error(&self, diag: Diagnostic) -> TraceStepResult {
        let fmt = diag.format_gcc("main.cpp", &self.source);
        TraceStepResult::Error {
            error: TraceErrorInfo::from_diag(&diag),
            formatted_error: Some(fmt),
        }
    }

    fn finish_step_with_limits(
        &mut self,
        vm: &mut VirtualMachine,
        span: Span,
        step_kind: &'static str,
        cond_result: Option<bool>,
        function_name: String,
        call_depth: u32,
        vars_before: BTreeMap<String, TraceValue>,
        vars_after: BTreeMap<String, TraceValue>,
    ) -> TraceStepResult {
        let stdout_after = vm.builtins.flush_stdout();
        let draws_after = vm.builtins.flush_draw_commands();
        let delay_val = vm.pending_delay_ms;
        vm.pending_delay_ms = 0;

        let new_draws = self.total_draws + draws_after.len();
        if new_draws > self.limits.max_draws as usize {
            return TraceStepResult::LimitExceeded {
                reason: "draws".to_string(),
                stdout: Some(self.total_stdout.clone()),
            };
        }
        let new_out_chars = self.total_output_chars + stdout_after.chars().count();
        if new_out_chars > self.limits.max_output_chars as usize {
            return TraceStepResult::LimitExceeded {
                reason: "output".to_string(),
                stdout: Some(self.total_stdout.clone()),
            };
        }

        self.total_draws = new_draws;
        self.total_output_chars = new_out_chars;
        self.total_stdout.push_str(&stdout_after);

        let idx = self.step_index;
        self.step_index += 1;

        let step = TraceStep {
            index: idx,
            line: span.start_line,
            col: span.start_col,
            end_line: if span.end_line > 0 {
                Some(span.end_line)
            } else {
                None
            },
            stmt_id: Some((span.start_pos as u32).saturating_add(1)),
            step_kind: step_kind.to_string(),
            cond_result,
            function_name: Some(function_name),
            call_depth: Some(call_depth),
            delay_ms: if delay_val > 0 { Some(delay_val) } else { None },
            vars: vars_before,
            vars_after,
            stdout_after,
            draws_after,
        };

        TraceStepResult::Step { step }
    }

    fn current_fn_and_depth(vm: &VirtualMachine) -> (String, u32) {
        let depth = vm.call_stack.len().saturating_sub(1) as u32;
        let name = vm
            .call_stack
            .last()
            .map(|f| f.function_name.clone())
            .unwrap_or_else(|| "main".to_string());
        (name, depth)
    }

    fn bind_temp_in_current_frame(vm: &mut VirtualMachine, temp_name: &str, val: Value) {
        let block_id = match &val {
            Value::Pointer(p) if vm.memory.is_struct(p.block_id) => {
                // 直接绑定同一指针，避免重复释放原块
                if let Some(top) = vm.call_stack.last_mut() {
                    top.locals.insert(temp_name.to_string(), p.clone());
                }
                return;
            }
            _ => vm.memory.allocate(1, val, temp_name),
        };
        if let Some(top) = vm.call_stack.last_mut() {
            top.locals
                .insert(temp_name.to_string(), Pointer::new(block_id, 0));
            top.allocated_blocks.push(block_id);
        }
    }

    fn cleanup_temps_in_current_frame(vm: &mut VirtualMachine, temp_names: &[String]) {
        if temp_names.is_empty() {
            return;
        }
        if let Some(top) = vm.call_stack.last_mut() {
            for name in temp_names {
                if let Some(ptr) = top.locals.remove(name) {
                    if let Some(pos) = top
                        .allocated_blocks
                        .iter()
                        .position(|&bid| bid == ptr.block_id)
                    {
                        top.allocated_blocks.remove(pos);
                        vm.memory.free(ptr.block_id);
                    }
                }
            }
        }
    }

    fn push_user_call_frame(
        &mut self,
        vm: &mut VirtualMachine,
        callee: &str,
        args: &[Expr],
        span: Span,
    ) -> Result<(), Diagnostic> {
        let target_func = vm
            .find_function_with_args(callee, args.len())
            .cloned()
            .ok_or_else(|| Diagnostic::error(format!("未定义的函数 '{}'", callee), span))?;

        if vm.call_stack.len() >= vm.max_recursion_depth {
            return Err(Diagnostic::error(
                format!(
                    "运行时错误：递归调用深度超限（已达到上限 {} 层）！请检查递归终止条件 (Base Case) 是否缺失。",
                    vm.max_recursion_depth
                ),
                span,
            ));
        }

        let mut new_locals = HashMap::new();
        let mut allocated_blocks = Vec::new();

        for (i, param) in target_func.params.iter().enumerate() {
            if i >= args.len() {
                return Err(Diagnostic::error(
                    format!(
                        "函数 '{}' 调用实参不足，期望 {} 个，实际提供 {} 个",
                        callee,
                        target_func.params.len(),
                        args.len()
                    ),
                    span,
                ));
            }
            match &param.param_type {
                Type::Reference(inner) => {
                    let mut arg_ptr = vm.evaluate_lvalue(&args[i])?;
                    if matches!(inner.as_ref(), Type::Struct(_))
                        && !vm.memory.is_struct(arg_ptr.block_id)
                    {
                        if let Ok(Value::Pointer(ref p)) = vm.memory.read(&arg_ptr, span) {
                            if vm.memory.is_struct(p.block_id) {
                                arg_ptr = p.clone();
                            }
                        }
                    } else if VirtualMachine::is_container_type(inner) {
                        arg_ptr = vm.unwrap_container_ptr(arg_ptr, span)?;
                    }
                    new_locals.insert(param.name.clone(), arg_ptr);
                }
                Type::Struct(sname) => {
                    let val = vm.evaluate_expr(&args[i])?;
                    let elems = match &val {
                        Value::Pointer(p) if vm.memory.is_struct(p.block_id) => {
                            vm.memory.get_block_elements(p.block_id).unwrap_or_default()
                        }
                        Value::Array(items) => items.clone(),
                        _ => vec![val],
                    };
                    let block_id =
                        vm.memory
                            .allocate_struct(elems, &param.name, false, Some(sname.clone()));
                    allocated_blocks.push(block_id);
                    new_locals.insert(param.name.clone(), Pointer::new(block_id, 0));
                }
                Type::Vector(inner) => {
                    let val = vm.evaluate_expr(&args[i])?;
                    let id = vm.allocate_vector_block(&param.name, inner, &val);
                    allocated_blocks.push(id);
                    new_locals.insert(param.name.clone(), Pointer::new(id, 0));
                }
                _ => {
                    let val = vm.evaluate_expr(&args[i])?;
                    let cast_v = vm.cast_value(val, &param.param_type);
                    let block_id = vm.memory.allocate(1, cast_v, &param.name);
                    allocated_blocks.push(block_id);
                    new_locals.insert(param.name.clone(), Pointer::new(block_id, 0));
                }
            }
        }

        let body = target_func.body.unwrap_or_default();
        let entry_line = peek_first_span(&body)
            .map(|s| s.start_line)
            .unwrap_or(target_func.span.start_line);

        let frame = CallFrame {
            function_name: callee.to_string(),
            locals: new_locals,
            allocated_blocks,
            struct_field_names: Vec::new(),
            current_line: entry_line,
        };
        vm.call_stack.push(frame);
        self.exec_stack.push(ExecFrame::Block {
            stmts: body,
            pc: 0,
            func_ctx: Some(FuncFrameCtx { is_main: false }),
        });
        Ok(())
    }

    fn deliver_return_to_caller(&mut self, vm: &mut VirtualMachine, mut ret_val: Value) {
        if let Some(popped) = vm.call_stack.pop() {
            ret_val = vm.materialize_return_value(ret_val, &popped.allocated_blocks);
            for block_id in popped.allocated_blocks {
                vm.memory.free(block_id);
            }
        }
        if let Some(ExecFrame::PendingCall {
            received_return, ..
        }) = self.exec_stack.last_mut()
        {
            *received_return = Some(ret_val);
        }
    }

    fn cleanup_range_for_binding(
        vm: &mut VirtualMachine,
        var_name: &str,
        prev_binding: Option<Pointer>,
        allocated_local_block: Option<u32>,
    ) {
        if let Some(bid) = allocated_local_block {
            vm.memory.free(bid);
        }
        if let Some(top) = vm.call_stack.last_mut() {
            if let Some(prev) = prev_binding {
                top.locals.insert(var_name.to_string(), prev);
            } else {
                top.locals.remove(var_name);
            }
        }
    }

    fn unwind_function_frames(&mut self, vm: &mut VirtualMachine) -> bool {
        while let Some(frame) = self.exec_stack.pop() {
            match frame {
                ExecFrame::Block {
                    func_ctx: Some(ctx),
                    ..
                } => {
                    return ctx.is_main;
                }
                ExecFrame::RangeFor {
                    var_name,
                    prev_binding,
                    allocated_local_block,
                    ..
                } => {
                    Self::cleanup_range_for_binding(
                        vm,
                        &var_name,
                        prev_binding,
                        allocated_local_block,
                    );
                }
                ExecFrame::PendingCall {
                    temp_names_to_free, ..
                } => {
                    Self::cleanup_temps_in_current_frame(vm, &temp_names_to_free);
                }
                _ => {}
            }
        }
        true
    }

    fn unwind_for_break(&mut self, vm: &mut VirtualMachine) -> Result<(), Diagnostic> {
        while let Some(frame) = self.exec_stack.pop() {
            match frame {
                ExecFrame::For { .. } | ExecFrame::While { .. } | ExecFrame::DoWhile { .. } => {
                    return Ok(());
                }
                ExecFrame::RangeFor {
                    var_name,
                    prev_binding,
                    allocated_local_block,
                    ..
                } => {
                    Self::cleanup_range_for_binding(
                        vm,
                        &var_name,
                        prev_binding,
                        allocated_local_block,
                    );
                    return Ok(());
                }
                ExecFrame::Block {
                    func_ctx: Some(_), ..
                } => {
                    return Err(Diagnostic::error(
                        "break/continue 只能出现在循环语句内部",
                        vm.active_span,
                    ));
                }
                _ => {}
            }
        }
        Err(Diagnostic::error(
            "break/continue 只能出现在循环语句内部",
            vm.active_span,
        ))
    }

    fn unwind_for_continue(&mut self, vm: &mut VirtualMachine) -> Result<(), Diagnostic> {
        while let Some(top) = self.exec_stack.last_mut() {
            match top {
                ExecFrame::For { phase, .. } => {
                    *phase = ForPhase::Step;
                    return Ok(());
                }
                ExecFrame::While { phase, .. } => {
                    *phase = WhilePhase::Cond;
                    return Ok(());
                }
                ExecFrame::DoWhile { phase, .. } => {
                    *phase = DoWhilePhase::Cond;
                    return Ok(());
                }
                ExecFrame::RangeFor { in_body, .. } => {
                    *in_body = false;
                    return Ok(());
                }
                ExecFrame::Block {
                    func_ctx: Some(_), ..
                } => {
                    return Err(Diagnostic::error(
                        "break/continue 只能出现在循环语句内部",
                        vm.active_span,
                    ));
                }
                _ => {
                    self.exec_stack.pop();
                }
            }
        }
        Err(Diagnostic::error(
            "break/continue 只能出现在循环语句内部",
            vm.active_span,
        ))
    }

    fn push_stmt_as_frame(&mut self, stmt: Stmt) {
        match stmt {
            Stmt::Empty(_) => {}
            Stmt::Block(stmts, _) => {
                self.exec_stack.push(ExecFrame::Block {
                    stmts,
                    pc: 0,
                    func_ctx: None,
                });
            }
            other => {
                self.exec_stack.push(ExecFrame::Block {
                    stmts: vec![other],
                    pc: 0,
                    func_ctx: None,
                });
            }
        }
    }

    fn advance_one_step(&mut self, vm: &mut VirtualMachine) -> TraceStepResult {
        loop {
            let Some(frame) = self.exec_stack.pop() else {
                vm.is_finished = true;
                return TraceStepResult::Finished {
                    exit_code: Some(vm.exit_code),
                    stdout: self.total_stdout.clone(),
                };
            };

            match frame {
                ExecFrame::PendingCall {
                    target,
                    temp_name,
                    temp_names_to_free,
                    orig_span,
                    received_return,
                } => {
                    if let Some(ret_val) = received_return {
                        Self::bind_temp_in_current_frame(vm, &temp_name, ret_val);
                    }
                    match target {
                        PendingTarget::Stmt { stmt, step_kind } => {
                            if let Some(res) = self.execute_or_step_into_stmt(
                                vm,
                                stmt,
                                step_kind,
                                orig_span,
                                temp_names_to_free,
                                false,
                            ) {
                                return res;
                            }
                            continue;
                        }
                        PendingTarget::Cond { expr, owner } => {
                            if let Some(res) = self.eval_cond_or_step_into(
                                vm,
                                expr,
                                orig_span,
                                owner,
                                temp_names_to_free,
                            ) {
                                return res;
                            }
                            continue;
                        }
                    }
                }

                ExecFrame::Block {
                    stmts,
                    mut pc,
                    func_ctx,
                } => {
                    if pc >= stmts.len() {
                        if let Some(ctx) = func_ctx {
                            if ctx.is_main {
                                if let Some(popped) = vm.call_stack.pop() {
                                    for bid in popped.allocated_blocks {
                                        vm.memory.free(bid);
                                    }
                                }
                                vm.is_finished = true;
                                return TraceStepResult::Finished {
                                    exit_code: Some(vm.exit_code),
                                    stdout: self.total_stdout.clone(),
                                };
                            } else {
                                self.deliver_return_to_caller(vm, Value::Void);
                                continue;
                            }
                        }
                        continue;
                    }

                    let stmt = stmts[pc].clone();
                    match stmt {
                        Stmt::Empty(_) => {
                            pc += 1;
                            self.exec_stack.push(ExecFrame::Block {
                                stmts,
                                pc,
                                func_ctx,
                            });
                            continue;
                        }
                        Stmt::Block(inner, _) => {
                            pc += 1;
                            self.exec_stack.push(ExecFrame::Block {
                                stmts,
                                pc,
                                func_ctx,
                            });
                            self.exec_stack.push(ExecFrame::Block {
                                stmts: inner,
                                pc: 0,
                                func_ctx: None,
                            });
                            continue;
                        }
                        Stmt::If {
                            cond,
                            then_branch,
                            else_branch,
                            ..
                        } => {
                            pc += 1;
                            self.exec_stack.push(ExecFrame::Block {
                                stmts,
                                pc,
                                func_ctx,
                            });
                            self.exec_stack.push(ExecFrame::If {
                                cond,
                                then_branch: *then_branch,
                                else_branch: else_branch.map(|b| *b),
                            });
                            continue;
                        }
                        Stmt::For {
                            init,
                            cond,
                            step,
                            body,
                            ..
                        } => {
                            pc += 1;
                            self.exec_stack.push(ExecFrame::Block {
                                stmts,
                                pc,
                                func_ctx,
                            });
                            self.exec_stack.push(ExecFrame::For {
                                init: init.map(|b| *b),
                                cond,
                                step,
                                body: *body,
                                phase: ForPhase::Init,
                            });
                            continue;
                        }
                        Stmt::While { cond, body, .. } => {
                            pc += 1;
                            self.exec_stack.push(ExecFrame::Block {
                                stmts,
                                pc,
                                func_ctx,
                            });
                            self.exec_stack.push(ExecFrame::While {
                                cond,
                                body: *body,
                                phase: WhilePhase::Cond,
                            });
                            continue;
                        }
                        Stmt::DoWhile { body, cond, .. } => {
                            pc += 1;
                            self.exec_stack.push(ExecFrame::Block {
                                stmts,
                                pc,
                                func_ctx,
                            });
                            self.exec_stack.push(ExecFrame::DoWhile {
                                body: *body,
                                cond,
                                phase: DoWhilePhase::Body,
                            });
                            continue;
                        }
                        Stmt::RangeFor {
                            var_type,
                            var_name,
                            is_ref,
                            range_expr,
                            body,
                            span,
                            ..
                        } => {
                            pc += 1;
                            self.exec_stack.push(ExecFrame::Block {
                                stmts,
                                pc,
                                func_ctx,
                            });
                            match init_range_for(
                                vm,
                                &var_type,
                                &var_name,
                                is_ref,
                                &range_expr,
                                span,
                            ) {
                                Ok(Some((source, total_len, prev_binding, allocated_local_block))) => {
                                    self.exec_stack.push(ExecFrame::RangeFor {
                                        var_type,
                                        var_name,
                                        is_ref,
                                        source,
                                        total_len,
                                        idx: 0,
                                        body: *body,
                                        span,
                                        prev_binding,
                                        allocated_local_block,
                                        in_body: false,
                                    });
                                }
                                Ok(None) => {}
                                Err(diag) => return self.make_error(diag),
                            }
                            continue;
                        }
                        Stmt::Break(span) => {
                            pc += 1;
                            self.exec_stack.push(ExecFrame::Block {
                                stmts,
                                pc,
                                func_ctx,
                            });
                            vm.current_line = span.start_line;
                            vm.active_span = span;
                            let (fn_name, depth) = Self::current_fn_and_depth(vm);
                            let vars_before = capture_vars_snapshot(vm, &self.watch_vars);
                            if let Err(diag) = self.unwind_for_break(vm) {
                                return self.make_error(diag);
                            }
                            let vars_after = capture_vars_snapshot(vm, &self.watch_vars);
                            return self.finish_step_with_limits(
                                vm,
                                span,
                                "stmt",
                                None,
                                fn_name,
                                depth,
                                vars_before,
                                vars_after,
                            );
                        }
                        Stmt::Continue(span) => {
                            pc += 1;
                            self.exec_stack.push(ExecFrame::Block {
                                stmts,
                                pc,
                                func_ctx,
                            });
                            vm.current_line = span.start_line;
                            vm.active_span = span;
                            let (fn_name, depth) = Self::current_fn_and_depth(vm);
                            let vars_before = capture_vars_snapshot(vm, &self.watch_vars);
                            if let Err(diag) = self.unwind_for_continue(vm) {
                                return self.make_error(diag);
                            }
                            let vars_after = capture_vars_snapshot(vm, &self.watch_vars);
                            return self.finish_step_with_limits(
                                vm,
                                span,
                                "stmt",
                                None,
                                fn_name,
                                depth,
                                vars_before,
                                vars_after,
                            );
                        }
                        other_stmt => {
                            // 保留当前 Block，仅在不触发 NeedsInput 时推进 pc
                            let orig_span = other_stmt.span();
                            // 先放回 pc+1；若遇到 NeedsInput 会回退 pc
                            self.exec_stack.push(ExecFrame::Block {
                                stmts,
                                pc: pc + 1,
                                func_ctx,
                            });
                            if let Some(res) = self.execute_or_step_into_stmt(
                                vm,
                                other_stmt,
                                "stmt",
                                orig_span,
                                Vec::new(),
                                true,
                            ) {
                                if matches!(res, TraceStepResult::NeedsInput { .. }) {
                                    // 回退 pc，确保下次 next() 重试同一条输入语句
                                    if let Some(ExecFrame::Block { pc: top_pc, .. }) =
                                        self.exec_stack.last_mut()
                                    {
                                        *top_pc = top_pc.saturating_sub(1);
                                    }
                                }
                                return res;
                            }
                            continue;
                        }
                    }
                }

                ExecFrame::If {
                    cond,
                    then_branch,
                    else_branch,
                } => {
                    let span = cond.span();
                    if let Some(res) = self.eval_cond_or_step_into(
                        vm,
                        cond,
                        span,
                        CondOwner::If {
                            then_branch,
                            else_branch,
                        },
                        Vec::new(),
                    ) {
                        return res;
                    }
                    continue;
                }

                ExecFrame::For {
                    init,
                    cond,
                    step,
                    body,
                    phase,
                } => match phase {
                    ForPhase::Init => {
                        self.exec_stack.push(ExecFrame::For {
                            init: None,
                            cond,
                            step,
                            body,
                            phase: ForPhase::Cond,
                        });
                        if let Some(init_stmt) = init {
                            if !matches!(init_stmt, Stmt::Empty(_)) {
                                let span = init_stmt.span();
                                if let Some(res) = self.execute_or_step_into_stmt(
                                    vm,
                                    init_stmt,
                                    "init",
                                    span,
                                    Vec::new(),
                                    false,
                                ) {
                                    return res;
                                }
                            }
                        }
                        continue;
                    }
                    ForPhase::Cond => {
                        if let Some(cond_expr) = cond {
                            let span = cond_expr.span();
                            self.exec_stack.push(ExecFrame::For {
                                init: None,
                                cond: Some(cond_expr.clone()),
                                step,
                                body,
                                phase: ForPhase::Cond,
                            });
                            if let Some(res) = self.eval_cond_or_step_into(
                                vm,
                                cond_expr,
                                span,
                                CondOwner::ForLoop,
                                Vec::new(),
                            ) {
                                return res;
                            }
                            continue;
                        } else {
                            let body_clone = body.clone();
                            self.exec_stack.push(ExecFrame::For {
                                init: None,
                                cond: None,
                                step,
                                body,
                                phase: ForPhase::Body,
                            });
                            self.push_stmt_as_frame(body_clone);
                            continue;
                        }
                    }
                    ForPhase::Body => {
                        self.exec_stack.push(ExecFrame::For {
                            init: None,
                            cond,
                            step,
                            body,
                            phase: ForPhase::Step,
                        });
                        continue;
                    }
                    ForPhase::Step => {
                        let step_opt = step.clone();
                        self.exec_stack.push(ExecFrame::For {
                            init: None,
                            cond,
                            step,
                            body,
                            phase: ForPhase::Cond,
                        });
                        if let Some(step_expr) = step_opt {
                            let span = step_expr.span();
                            if let Some(res) = self.execute_or_step_into_stmt(
                                vm,
                                Stmt::Expr(step_expr),
                                "step",
                                span,
                                Vec::new(),
                                false,
                            ) {
                                return res;
                            }
                        }
                        continue;
                    }
                },

                ExecFrame::While { cond, body, phase } => match phase {
                    WhilePhase::Cond => {
                        let span = cond.span();
                        let cond_clone = cond.clone();
                        self.exec_stack.push(ExecFrame::While {
                            cond,
                            body,
                            phase: WhilePhase::Cond,
                        });
                        if let Some(res) = self.eval_cond_or_step_into(
                            vm,
                            cond_clone,
                            span,
                            CondOwner::WhileLoop,
                            Vec::new(),
                        ) {
                            return res;
                        }
                        continue;
                    }
                    WhilePhase::Body => {
                        self.exec_stack.push(ExecFrame::While {
                            cond,
                            body,
                            phase: WhilePhase::Cond,
                        });
                        continue;
                    }
                },

                ExecFrame::DoWhile { body, cond, phase } => match phase {
                    DoWhilePhase::Body => {
                        let body_clone = body.clone();
                        self.exec_stack.push(ExecFrame::DoWhile {
                            body,
                            cond,
                            phase: DoWhilePhase::Cond,
                        });
                        self.push_stmt_as_frame(body_clone);
                        continue;
                    }
                    DoWhilePhase::Cond => {
                        let span = cond.span();
                        let cond_clone = cond.clone();
                        self.exec_stack.push(ExecFrame::DoWhile {
                            body,
                            cond,
                            phase: DoWhilePhase::Cond,
                        });
                        if let Some(res) = self.eval_cond_or_step_into(
                            vm,
                            cond_clone,
                            span,
                            CondOwner::DoWhileLoop,
                            Vec::new(),
                        ) {
                            return res;
                        }
                        continue;
                    }
                },

                ExecFrame::RangeFor {
                    var_type,
                    var_name,
                    is_ref,
                    source,
                    total_len,
                    mut idx,
                    body,
                    span,
                    prev_binding,
                    allocated_local_block,
                    in_body,
                } => {
                    if in_body {
                        idx += 1;
                    }
                    if idx >= total_len {
                        Self::cleanup_range_for_binding(
                            vm,
                            &var_name,
                            prev_binding,
                            allocated_local_block,
                        );
                        continue;
                    }
                    vm.current_line = span.start_line;
                    vm.active_span = span;
                    let (fn_name, depth) = Self::current_fn_and_depth(vm);
                    let vars_before = capture_vars_snapshot(vm, &self.watch_vars);
                    if let Err(diag) = bind_range_for_iter(
                        vm,
                        &var_type,
                        &var_name,
                        is_ref,
                        &source,
                        idx,
                        span,
                        allocated_local_block,
                    ) {
                        Self::cleanup_range_for_binding(
                            vm,
                            &var_name,
                            prev_binding,
                            allocated_local_block,
                        );
                        return self.make_error(diag);
                    }
                    let vars_after = capture_vars_snapshot(vm, &self.watch_vars);
                    let body_clone = body.clone();
                    self.exec_stack.push(ExecFrame::RangeFor {
                        var_type,
                        var_name,
                        is_ref,
                        source,
                        total_len,
                        idx,
                        body,
                        span,
                        prev_binding,
                        allocated_local_block,
                        in_body: true,
                    });
                    self.push_stmt_as_frame(body_clone);
                    return self.finish_step_with_limits(
                        vm,
                        span,
                        "step",
                        None,
                        fn_name,
                        depth,
                        vars_before,
                        vars_after,
                    );
                }
            }
        }
    }

    fn eval_cond_or_step_into(
        &mut self,
        vm: &mut VirtualMachine,
        mut expr: Expr,
        orig_span: Span,
        owner: CondOwner,
        mut temp_names_to_free: Vec<String>,
    ) -> Option<TraceStepResult> {
        if let Some((callee, args, call_span, temp_name)) =
            self.try_extract_user_call_in_expr(vm, &mut expr)
        {
            temp_names_to_free.push(temp_name.clone());
            self.exec_stack.push(ExecFrame::PendingCall {
                target: PendingTarget::Cond { expr, owner },
                temp_name,
                temp_names_to_free,
                orig_span,
                received_return: None,
            });
            if let Err(diag) = self.push_user_call_frame(vm, &callee, &args, call_span) {
                return Some(self.make_error(diag));
            }
            return None;
        }

        vm.current_line = orig_span.start_line;
        vm.active_span = orig_span;
        if let Some(top) = vm.call_stack.last_mut() {
            top.current_line = orig_span.start_line;
        }
        let (fn_name, depth) = Self::current_fn_and_depth(vm);
        let vars_before = capture_vars_snapshot(vm, &self.watch_vars);

        vm.in_cond_context = true;
        let eval_res = vm.evaluate_expr(&expr);
        vm.in_cond_context = false;

        Self::cleanup_temps_in_current_frame(vm, &temp_names_to_free);

        let is_true = match eval_res {
            Ok(v) => v.is_truthy(),
            Err(diag) => return Some(self.make_error(diag)),
        };

        let vars_after = capture_vars_snapshot(vm, &self.watch_vars);

        match owner {
            CondOwner::If {
                then_branch,
                else_branch,
            } => {
                if is_true {
                    self.push_stmt_as_frame(then_branch);
                } else if let Some(else_b) = else_branch {
                    self.push_stmt_as_frame(else_b);
                }
            }
            CondOwner::ForLoop => {
                if is_true {
                    if let Some(ExecFrame::For { body, phase, .. }) = self.exec_stack.last_mut() {
                        *phase = ForPhase::Body;
                        let body_clone = body.clone();
                        self.push_stmt_as_frame(body_clone);
                    }
                } else {
                    self.exec_stack.pop();
                }
            }
            CondOwner::WhileLoop => {
                if is_true {
                    if let Some(ExecFrame::While { body, phase, .. }) = self.exec_stack.last_mut() {
                        *phase = WhilePhase::Body;
                        let body_clone = body.clone();
                        self.push_stmt_as_frame(body_clone);
                    }
                } else {
                    self.exec_stack.pop();
                }
            }
            CondOwner::DoWhileLoop => {
                if is_true {
                    if let Some(ExecFrame::DoWhile { phase, .. }) = self.exec_stack.last_mut() {
                        *phase = DoWhilePhase::Body;
                    }
                } else {
                    self.exec_stack.pop();
                }
            }
        }

        Some(self.finish_step_with_limits(
            vm,
            orig_span,
            "cond",
            Some(is_true),
            fn_name,
            depth,
            vars_before,
            vars_after,
        ))
    }

    fn execute_or_step_into_stmt(
        &mut self,
        vm: &mut VirtualMachine,
        mut stmt: Stmt,
        step_kind: &'static str,
        orig_span: Span,
        mut temp_names_to_free: Vec<String>,
        allow_stdin_rollback: bool,
    ) -> Option<TraceStepResult> {
        // 1. 单独的函数调用语句（如 drawStar();）：直接发出本行调用步，再步入被调函数体
        if let Stmt::Expr(Expr::Call {
            callee,
            args,
            span: call_span,
        }) = &stmt
        {
            if is_user_function(vm, callee, args.len())
                && !args.iter().any(|a| expr_has_user_call(vm, a))
            {
                let callee_name = callee.clone();
                let args_clone = args.clone();
                let cspan = *call_span;

                vm.current_line = orig_span.start_line;
                vm.active_span = orig_span;
                if let Some(top) = vm.call_stack.last_mut() {
                    top.current_line = orig_span.start_line;
                }
                let (fn_name, depth) = Self::current_fn_and_depth(vm);
                let vars_before = capture_vars_snapshot(vm, &self.watch_vars);

                if let Err(diag) = self.push_user_call_frame(vm, &callee_name, &args_clone, cspan) {
                    Self::cleanup_temps_in_current_frame(vm, &temp_names_to_free);
                    return Some(self.make_error(diag));
                }

                // 在清理调用者临时变量时，调用者处于 call_stack 倒数第二帧
                if !temp_names_to_free.is_empty() && vm.call_stack.len() >= 2 {
                    let caller_idx = vm.call_stack.len() - 2;
                    for tname in &temp_names_to_free {
                        if let Some(ptr) = vm.call_stack[caller_idx].locals.remove(tname) {
                            if let Some(pos) = vm.call_stack[caller_idx]
                                .allocated_blocks
                                .iter()
                                .position(|&bid| bid == ptr.block_id)
                            {
                                vm.call_stack[caller_idx].allocated_blocks.remove(pos);
                                vm.memory.free(ptr.block_id);
                            }
                        }
                    }
                }

                // 调用步本身展示调用者视角变量
                let vars_after = vars_before.clone();
                return Some(self.finish_step_with_limits(
                    vm,
                    orig_span,
                    step_kind,
                    None,
                    fn_name,
                    depth,
                    vars_before,
                    vars_after,
                ));
            }
        }

        // 2. 含有用户函数调用的复合表达式语句（如 int b = addOne(a); / return n * f(n - 1);）
        if let Some((callee, args, call_span, temp_name)) =
            self.try_extract_user_call_in_stmt(vm, &mut stmt)
        {
            temp_names_to_free.push(temp_name.clone());
            self.exec_stack.push(ExecFrame::PendingCall {
                target: PendingTarget::Stmt { stmt, step_kind },
                temp_name,
                temp_names_to_free,
                orig_span,
                received_return: None,
            });
            if let Err(diag) = self.push_user_call_frame(vm, &callee, &args, call_span) {
                return Some(self.make_error(diag));
            }
            return None;
        }

        // 3. Return 语句
        if let Stmt::Return(expr_opt, span) = stmt {
            vm.current_line = orig_span.start_line;
            vm.active_span = orig_span;
            if let Some(top) = vm.call_stack.last_mut() {
                top.current_line = orig_span.start_line;
            }
            let (fn_name, depth) = Self::current_fn_and_depth(vm);
            let vars_before = capture_vars_snapshot(vm, &self.watch_vars);

            let ret_val = match expr_opt {
                Some(ref e) => match vm.evaluate_expr(e) {
                    Ok(v) => v,
                    Err(diag) => {
                        Self::cleanup_temps_in_current_frame(vm, &temp_names_to_free);
                        return Some(self.make_error(diag));
                    }
                },
                None => Value::Void,
            };

            Self::cleanup_temps_in_current_frame(vm, &temp_names_to_free);
            let vars_after = capture_vars_snapshot(vm, &self.watch_vars);
            let is_main = self.unwind_function_frames(vm);
            if is_main {
                vm.exit_code = ret_val.to_i64() as i32;
                vm.is_finished = true;
                if let Some(popped) = vm.call_stack.pop() {
                    for bid in popped.allocated_blocks {
                        vm.memory.free(bid);
                    }
                }
                return Some(self.finish_step_with_limits(
                    vm,
                    span,
                    "exit",
                    None,
                    fn_name,
                    depth,
                    vars_before,
                    vars_after,
                ));
            } else {
                self.deliver_return_to_caller(vm, ret_val);
                return Some(self.finish_step_with_limits(
                    vm,
                    span,
                    "stmt",
                    None,
                    fn_name,
                    depth,
                    vars_before,
                    vars_after,
                ));
            }
        }

        // 4. 普通叶子语句（赋值、声明、cout、cin、海龟绘图等）
        vm.current_line = orig_span.start_line;
        vm.active_span = orig_span;
        if let Some(top) = vm.call_stack.last_mut() {
            top.current_line = orig_span.start_line;
        }
        let (fn_name, depth) = Self::current_fn_and_depth(vm);
        let vars_before = capture_vars_snapshot(vm, &self.watch_vars);

        let need_rollback = allow_stdin_rollback
            && self.limits.eof_policy == EofPolicy::Pause
            && stmt_may_read_stdin(&stmt);

        let saved_state = if need_rollback {
            Some((
                vm.builtins.stdin_buffer.clone(),
                vm.memory.clone(),
                vm.builtins.stdout_buffer.len(),
                vm.builtins.draw_commands.len(),
                vm.pending_delay_ms,
            ))
        } else {
            None
        };

        vm.trace_needs_input = false;
        let exec_res = vm.execute_stmt(&stmt);

        if vm.trace_needs_input {
            vm.trace_needs_input = false;
            if let Some((saved_stdin, saved_mem, saved_out_len, saved_draws_len, saved_delay)) =
                saved_state
            {
                vm.builtins.stdin_buffer = saved_stdin;
                vm.memory = saved_mem;
                vm.builtins.stdout_buffer.truncate(saved_out_len);
                vm.builtins.draw_commands.truncate(saved_draws_len);
                vm.pending_delay_ms = saved_delay;
            }
            Self::cleanup_temps_in_current_frame(vm, &temp_names_to_free);
            return Some(TraceStepResult::NeedsInput {
                input_line: orig_span.start_line,
                message: Some(format!("第 {} 行等待 cin 输入数据", orig_span.start_line)),
            });
        }

        Self::cleanup_temps_in_current_frame(vm, &temp_names_to_free);

        match exec_res {
            Ok(ControlFlow::None) => {}
            Ok(ControlFlow::Return(v)) => {
                vm.exit_code = v.to_i64() as i32;
                vm.is_finished = true;
            }
            Ok(ControlFlow::Break) | Ok(ControlFlow::Continue) => {}
            Err(diag) => return Some(self.make_error(diag)),
        }

        let vars_after = capture_vars_snapshot(vm, &self.watch_vars);
        Some(self.finish_step_with_limits(
            vm,
            orig_span,
            step_kind,
            None,
            fn_name,
            depth,
            vars_before,
            vars_after,
        ))
    }

    fn try_extract_user_call_in_stmt(
        &mut self,
        vm: &VirtualMachine,
        stmt: &mut Stmt,
    ) -> Option<(String, Vec<Expr>, Span, String)> {
        match stmt {
            Stmt::Expr(expr) => self.try_extract_user_call_in_expr(vm, expr),
            Stmt::Return(Some(expr), _) => self.try_extract_user_call_in_expr(vm, expr),
            Stmt::VarDecls(decls) => {
                for decl in decls.iter_mut() {
                    if let Some(ref mut init_expr) = decl.init {
                        if let Some(found) = self.try_extract_user_call_in_expr(vm, init_expr) {
                            return Some(found);
                        }
                    }
                }
                None
            }
            _ => None,
        }
    }

    fn try_extract_user_call_in_expr(
        &mut self,
        vm: &VirtualMachine,
        expr: &mut Expr,
    ) -> Option<(String, Vec<Expr>, Span, String)> {
        match expr {
            Expr::Literal(_, _) | Expr::Variable(_, _) => None,
            Expr::Call { callee, args, span } => {
                for arg in args.iter_mut() {
                    if let Some(found) = self.try_extract_user_call_in_expr(vm, arg) {
                        return Some(found);
                    }
                }
                if is_user_function(vm, callee, args.len()) {
                    let temp_name = self.alloc_temp_name();
                    let found_callee = callee.clone();
                    let found_args = args.clone();
                    let found_span = *span;
                    *expr = Expr::Variable(temp_name.clone(), found_span);
                    return Some((found_callee, found_args, found_span, temp_name));
                }
                None
            }
            Expr::Binary { left, right, op, .. } => {
                if let Some(found) = self.try_extract_user_call_in_expr(vm, left) {
                    return Some(found);
                }
                // 短路逻辑运算符不盲目提前求值右侧（保留普通执行回退）
                if matches!(op, BinaryOp::And | BinaryOp::Or) {
                    return None;
                }
                self.try_extract_user_call_in_expr(vm, right)
            }
            Expr::Unary { operand, .. } => self.try_extract_user_call_in_expr(vm, operand),
            Expr::Index { array, index, .. } => {
                if let Some(found) = self.try_extract_user_call_in_expr(vm, array) {
                    return Some(found);
                }
                self.try_extract_user_call_in_expr(vm, index)
            }
            Expr::Member { object, .. } => self.try_extract_user_call_in_expr(vm, object),
            Expr::MethodCall { object, args, .. } => {
                if let Some(found) = self.try_extract_user_call_in_expr(vm, object) {
                    return Some(found);
                }
                for arg in args.iter_mut() {
                    if let Some(found) = self.try_extract_user_call_in_expr(vm, arg) {
                        return Some(found);
                    }
                }
                None
            }
            Expr::Ternary { cond, .. } => self.try_extract_user_call_in_expr(vm, cond),
            Expr::Cast { expr: inner, .. } => self.try_extract_user_call_in_expr(vm, inner),
            Expr::VectorCtor { args, .. } | Expr::InitList(args, _) => {
                for arg in args.iter_mut() {
                    if let Some(found) = self.try_extract_user_call_in_expr(vm, arg) {
                        return Some(found);
                    }
                }
                None
            }
        }
    }
}

/// 一次性同步录制完整执行轨迹（内部创建干净独立的 CoreTraceSession，不污染外部 VM）
pub fn record_trace_source(
    source: &str,
    stdin: Option<&str>,
    max_depth: Option<usize>,
    mode: EngineMode,
    mode_override: Option<&str>,
    watch_vars: Option<Vec<String>>,
    limits: Option<TraceLimits>,
    extension_factory: Option<fn() -> Box<dyn VmExtension>>,
) -> TraceResult {
    let mut session = CoreTraceSession::new(max_depth, Some(mode.as_str().to_string()));
    if let Some(factory) = extension_factory {
        session = session.with_extension_factory(factory);
    }

    if let TraceInitResult::Error {
        error,
        formatted_error,
    } = session.init(source, stdin, mode_override, watch_vars, limits)
    {
        return TraceResult {
            status: "error".to_string(),
            reason: None,
            input_line: None,
            exit_code: None,
            stdout: String::new(),
            steps: Vec::new(),
            error: Some(error),
            formatted_error,
        };
    }

    let mut steps = Vec::new();
    loop {
        match session.next() {
            TraceStepResult::Step { step } => {
                steps.push(step);
            }
            TraceStepResult::Finished { exit_code, stdout } => {
                return TraceResult {
                    status: "finished".to_string(),
                    reason: None,
                    input_line: None,
                    exit_code,
                    stdout,
                    steps,
                    error: None,
                    formatted_error: None,
                };
            }
            TraceStepResult::NeedsInput { input_line, .. } => {
                return TraceResult {
                    status: "needs_input".to_string(),
                    reason: None,
                    input_line: Some(input_line),
                    exit_code: None,
                    stdout: session.total_stdout.clone(),
                    steps,
                    error: None,
                    formatted_error: None,
                };
            }
            TraceStepResult::LimitExceeded { reason, stdout } => {
                return TraceResult {
                    status: "limit_exceeded".to_string(),
                    reason: Some(reason),
                    input_line: None,
                    exit_code: None,
                    stdout: stdout.unwrap_or_else(|| session.total_stdout.clone()),
                    steps,
                    error: None,
                    formatted_error: None,
                };
            }
            TraceStepResult::Error {
                error,
                formatted_error,
            } => {
                return TraceResult {
                    status: "error".to_string(),
                    reason: None,
                    input_line: None,
                    exit_code: None,
                    stdout: session.total_stdout.clone(),
                    steps,
                    error: Some(error),
                    formatted_error,
                };
            }
        }
    }
}

fn is_user_function(vm: &VirtualMachine, callee: &str, arg_count: usize) -> bool {
    if matches!(
        callee,
        "printf" | "scanf" | "getline" | "freopen" | "sscanf" | "sprintf"
    ) {
        return false;
    }
    vm.find_function_with_args(callee, arg_count)
        .and_then(|f| f.body.as_ref())
        .is_some()
}

fn expr_has_user_call(vm: &VirtualMachine, expr: &Expr) -> bool {
    match expr {
        Expr::Literal(_, _) | Expr::Variable(_, _) => false,
        Expr::Call { callee, args, .. } => {
            is_user_function(vm, callee, args.len())
                || args.iter().any(|a| expr_has_user_call(vm, a))
        }
        Expr::Binary { left, right, op, .. } => {
            if expr_has_user_call(vm, left) {
                return true;
            }
            if matches!(op, BinaryOp::And | BinaryOp::Or) {
                return false;
            }
            expr_has_user_call(vm, right)
        }
        Expr::Unary { operand, .. } => expr_has_user_call(vm, operand),
        Expr::Index { array, index, .. } => {
            expr_has_user_call(vm, array) || expr_has_user_call(vm, index)
        }
        Expr::Member { object, .. } => expr_has_user_call(vm, object),
        Expr::MethodCall { object, args, .. } => {
            expr_has_user_call(vm, object) || args.iter().any(|a| expr_has_user_call(vm, a))
        }
        Expr::Ternary { cond, .. } => expr_has_user_call(vm, cond),
        Expr::Cast { expr: inner, .. } => expr_has_user_call(vm, inner),
        Expr::VectorCtor { args, .. } | Expr::InitList(args, _) => {
            args.iter().any(|a| expr_has_user_call(vm, a))
        }
    }
}

fn stmt_may_read_stdin(stmt: &Stmt) -> bool {
    match stmt {
        Stmt::Expr(e) => expr_may_read_stdin(e),
        Stmt::VarDecls(decls) => decls
            .iter()
            .any(|d| d.init.as_ref().map(expr_may_read_stdin).unwrap_or(false)),
        Stmt::Return(Some(e), _) => expr_may_read_stdin(e),
        _ => false,
    }
}

fn expr_may_read_stdin(expr: &Expr) -> bool {
    match expr {
        Expr::Binary { op, left, right, .. } => {
            *op == BinaryOp::StreamIn || expr_may_read_stdin(left) || expr_may_read_stdin(right)
        }
        Expr::Call { callee, args, .. } => {
            matches!(callee.as_str(), "getline" | "scanf" | "getchar")
                || args.iter().any(expr_may_read_stdin)
        }
        Expr::Unary { operand, .. } => expr_may_read_stdin(operand),
        Expr::Index { array, index, .. } => {
            expr_may_read_stdin(array) || expr_may_read_stdin(index)
        }
        Expr::Member { object, .. } => expr_may_read_stdin(object),
        Expr::MethodCall { object, args, .. } => {
            expr_may_read_stdin(object) || args.iter().any(expr_may_read_stdin)
        }
        Expr::Ternary {
            cond,
            then_expr,
            else_expr,
            ..
        } => {
            expr_may_read_stdin(cond)
                || expr_may_read_stdin(then_expr)
                || expr_may_read_stdin(else_expr)
        }
        Expr::Cast { expr: inner, .. } => expr_may_read_stdin(inner),
        Expr::VectorCtor { args, .. } | Expr::InitList(args, _) => {
            args.iter().any(expr_may_read_stdin)
        }
        _ => false,
    }
}

fn peek_first_span(stmts: &[Stmt]) -> Option<Span> {
    for stmt in stmts {
        match stmt {
            Stmt::Empty(_) => continue,
            Stmt::Block(inner, _) => {
                if let Some(sp) = peek_first_span(inner) {
                    return Some(sp);
                }
            }
            Stmt::If { cond, .. } | Stmt::While { cond, .. } => return Some(cond.span()),
            Stmt::For {
                init, cond, body, ..
            } => {
                if let Some(ref i) = init {
                    if !matches!(i.as_ref(), Stmt::Empty(_)) {
                        return Some(i.span());
                    }
                }
                if let Some(ref c) = cond {
                    return Some(c.span());
                }
                return Some(body.span());
            }
            Stmt::DoWhile { body, .. } => {
                if let Stmt::Block(inner, _) = body.as_ref() {
                    if let Some(sp) = peek_first_span(inner) {
                        return Some(sp);
                    }
                }
                return Some(body.span());
            }
            other => return Some(other.span()),
        }
    }
    None
}

fn read_scalar_from_ptr(vm: &VirtualMachine, ptr: &Pointer) -> Option<TraceValue> {
    if ptr.block_id == 0 {
        return None;
    }
    let block = vm.memory.get_block(ptr.block_id)?;
    // 跳过数组/结构体/容器本体（标量或结构体单槽位除外）
    if (block.is_array || block.is_map || block.is_queue || block.is_priority_queue)
        && ptr.char_offset.is_none()
    {
        return None;
    }
    if block.struct_name.is_some() && block.elements.len() > 1 && ptr.offset == 0 {
        return None;
    }
    let offset = ptr.offset.max(0) as usize;
    if ptr.char_offset.is_none()
        && block.is_uninitialized_local
        && offset < block.initialized.len()
        && !block.initialized[offset]
    {
        return None;
    }
    let val = vm.memory.read(ptr, Span::default()).ok()?;
    TraceValue::from_value(&val)
}

fn eval_watch_expr(vm: &VirtualMachine, expr_str: &str) -> Option<TraceValue> {
    let trimmed = expr_str.trim();
    if trimmed.is_empty() {
        return None;
    }

    // 1. 解析数组下标形式：如 "a[0]"、"g[1][2]"、"a[i]"
    if let Some(bracket_pos) = trimmed.find('[') {
        let base_name = trimmed[..bracket_pos].trim();
        let rest = &trimmed[bracket_pos..];
        let mut indices = Vec::new();
        let mut cur = rest;
        while !cur.is_empty() {
            let cur_t = cur.trim_start();
            if !cur_t.starts_with('[') {
                return None;
            }
            let close = cur_t.find(']')?;
            let idx_str = cur_t[1..close].trim();
            let idx_val: i64 = if let Ok(n) = idx_str.parse::<i64>() {
                n
            } else {
                // 允许用当前作用域整型变量做下标（如 a[i]）
                let idx_ptr = resolve_ptr_for_snapshot(vm, idx_str)?;
                match read_scalar_from_ptr(vm, &idx_ptr)? {
                    TraceValue::Int(i) => i as i64,
                    TraceValue::Float(f) => f as i64,
                    _ => return None,
                }
            };
            if idx_val < 0 {
                return None;
            }
            indices.push(idx_val as usize);
            cur = &cur_t[close + 1..];
        }
        if indices.is_empty() {
            return None;
        }

        let mut ptr = resolve_ptr_for_snapshot(vm, base_name)?;
        // 若变量本身是指向数组块的指针槽位，先解引用
        if let Some(b) = vm.memory.get_block(ptr.block_id) {
            if !b.is_array {
                if let Ok(Value::Pointer(p)) = vm.memory.read(&ptr, Span::default()) {
                    ptr = p;
                }
            }
        }
        let block = vm.memory.get_block(ptr.block_id)?;
        if !block.is_array && block.elements.len() <= 1 {
            // 可能是 string 下标 s[0]
            if indices.len() == 1 {
                if let Ok(Value::String(ref s)) = vm.memory.read(&ptr, Span::default()) {
                    let ch = s.chars().nth(indices[0])?;
                    return Some(TraceValue::Str(ch.to_string()));
                }
            }
            return None;
        }

        // 计算多维/一维线性偏移
        let flat_offset: usize = if block.dims.len() == indices.len() && block.dims.len() > 1 {
            let mut off = 0usize;
            let mut stride = 1usize;
            for d in (0..block.dims.len()).rev() {
                if indices[d] >= block.dims[d] {
                    return None;
                }
                off += indices[d] * stride;
                stride *= block.dims[d];
            }
            off
        } else if indices.len() == 1 {
            indices[0]
        } else {
            return None;
        };

        let target_offset = (ptr.offset.max(0) as usize) + flat_offset;
        if target_offset >= block.elements.len() {
            return None;
        }
        if block.is_uninitialized_local
            && target_offset < block.initialized.len()
            && !block.initialized[target_offset]
        {
            return None;
        }
        return TraceValue::from_value(&block.elements[target_offset]);
    }

    // 2. 简单结构体字段访问：如 "p.x"
    if let Some(dot_pos) = trimmed.find('.') {
        let base_name = trimmed[..dot_pos].trim();
        let field_name = trimmed[dot_pos + 1..].trim();
        let mut ptr = resolve_ptr_for_snapshot(vm, base_name)?;
        if !vm.memory.is_struct(ptr.block_id) {
            if let Ok(Value::Pointer(p)) = vm.memory.read(&ptr, Span::default()) {
                ptr = p;
            }
        }
        let sname = vm.memory.get_struct_name(ptr.block_id)?.to_string();
        let sdef = vm.program.structs.iter().find(|s| s.name == sname)?;
        let field_idx = sdef.fields.iter().position(|(n, _)| n == field_name)?;
        let block = vm.memory.get_block(ptr.block_id)?;
        let val = block.elements.get(field_idx)?;
        return TraceValue::from_value(val);
    }

    // 3. 普通标量变量
    let ptr = resolve_ptr_for_snapshot(vm, trimmed)?;
    read_scalar_from_ptr(vm, &ptr)
}

fn resolve_ptr_for_snapshot(vm: &VirtualMachine, name: &str) -> Option<Pointer> {
    if let Some(top) = vm.call_stack.last() {
        if let Some(p) = top.locals.get(name) {
            return Some(p.clone());
        }
    }
    vm.globals.get(name).cloned()
}

pub fn capture_vars_snapshot(
    vm: &VirtualMachine,
    watch_vars: &[String],
) -> BTreeMap<String, TraceValue> {
    let mut map = BTreeMap::new();

    // 1. 全局可见标量变量
    for (name, ptr) in &vm.globals {
        if name.starts_with(TEMP_VAR_PREFIX) {
            continue;
        }
        if let Some(tv) = read_scalar_from_ptr(vm, ptr) {
            map.insert(name.clone(), tv);
        }
    }

    // 2. 当前活动栈帧的局部变量（覆盖同名全局变量）
    if let Some(top) = vm.call_stack.last() {
        for (name, ptr) in &top.locals {
            if name.starts_with(TEMP_VAR_PREFIX) {
                continue;
            }
            let is_struct_field = top.struct_field_names.iter().any(|n| n == name);
            let tv = if is_struct_field {
                vm.memory
                    .read(ptr, Span::default())
                    .ok()
                    .and_then(|v| TraceValue::from_value(&v))
            } else {
                read_scalar_from_ptr(vm, ptr)
            };
            if let Some(v) = tv {
                map.insert(name.clone(), v);
            }
        }
    }

    // 3. 额外指定的 watchVars（含数组元素如 "a[0]"、二维数组 "g[1][2]"、结构体字段 "p.x"）
    for watch in watch_vars {
        if let Some(v) = eval_watch_expr(vm, watch) {
            map.insert(watch.clone(), v);
        }
    }

    map
}

fn init_range_for(
    vm: &mut VirtualMachine,
    var_type: &Type,
    var_name: &str,
    is_ref: bool,
    range_expr: &Expr,
    span: Span,
) -> Result<Option<(RangeSourceData, usize, Option<Pointer>, Option<u32>)>, Diagnostic> {
    let source = if let Ok(raw_ptr) = vm.evaluate_lvalue(range_expr) {
        let ptr = vm.unwrap_container_ptr(raw_ptr, span)?;
        if vm.memory.is_map(ptr.block_id) {
            let keys = vm.memory.map_keys(ptr.block_id);
            RangeSourceData::Map {
                block_id: ptr.block_id,
                keys,
            }
        } else if vm.memory.is_array(ptr.block_id) {
            let len = vm.memory.get_block_len(ptr.block_id);
            RangeSourceData::ArrayOrVec {
                block_id: ptr.block_id,
                len,
            }
        } else {
            match vm.memory.read(&ptr, span) {
                Ok(Value::String(ref s)) => RangeSourceData::StringRef {
                    block_id: ptr.block_id,
                    offset: ptr.offset,
                    len: s.len(),
                },
                Ok(Value::Pointer(p)) if vm.memory.is_array(p.block_id) => {
                    let len = vm.memory.get_block_len(p.block_id);
                    RangeSourceData::ArrayOrVec {
                        block_id: p.block_id,
                        len,
                    }
                }
                _ => {
                    let v = vm.evaluate_expr(range_expr)?;
                    match v {
                        Value::String(s) => RangeSourceData::StringVal {
                            chars: s.chars().collect(),
                        },
                        Value::Array(items) => RangeSourceData::Values(items),
                        _ => {
                            return Err(Diagnostic::error(
                                "范围 for 循环的目标表达式不可遍历",
                                span,
                            ));
                        }
                    }
                }
            }
        }
    } else {
        let v = vm.evaluate_expr(range_expr)?;
        match v {
            Value::String(s) => RangeSourceData::StringVal {
                chars: s.chars().collect(),
            },
            Value::Array(items) => RangeSourceData::Values(items),
            Value::Pointer(p) if vm.memory.is_array(p.block_id) => {
                let len = vm.memory.get_block_len(p.block_id);
                RangeSourceData::ArrayOrVec {
                    block_id: p.block_id,
                    len,
                }
            }
            _ => {
                return Err(Diagnostic::error(
                    "范围 for 循环的目标表达式不可遍历",
                    span,
                ));
            }
        }
    };

    let total_len = match &source {
        RangeSourceData::StringRef { len, .. } => *len,
        RangeSourceData::StringVal { chars } => chars.len(),
        RangeSourceData::ArrayOrVec { len, .. } => *len,
        RangeSourceData::Map { keys, .. } => keys.len(),
        RangeSourceData::Values(items) => items.len(),
    };

    if total_len == 0 {
        return Ok(None);
    }

    let prev_binding = vm
        .call_stack
        .last()
        .and_then(|top| top.locals.get(var_name).cloned());

    let mut allocated_local_block = None;
    if !is_ref {
        let default_val = if *var_type == Type::Auto {
            match &source {
                RangeSourceData::StringRef { .. } | RangeSourceData::StringVal { .. } => {
                    Value::Char('\0')
                }
                RangeSourceData::ArrayOrVec { block_id, .. } => vm
                    .memory
                    .read(&Pointer::new(*block_id, 0), span)
                    .unwrap_or(Value::Int(0)),
                RangeSourceData::Values(items) => items.first().cloned().unwrap_or(Value::Int(0)),
                RangeSourceData::Map { .. } => Value::Pointer(Pointer::new(0, 0)),
            }
        } else {
            vm.default_value_for_type(var_type)
        };
        let bid = vm.memory.allocate(1, default_val, var_name);
        allocated_local_block = Some(bid);
        if let Some(top) = vm.call_stack.last_mut() {
            top.locals.insert(var_name.to_string(), Pointer::new(bid, 0));
        }
    }

    Ok(Some((source, total_len, prev_binding, allocated_local_block)))
}

fn bind_range_for_iter(
    vm: &mut VirtualMachine,
    var_type: &Type,
    var_name: &str,
    is_ref: bool,
    source: &RangeSourceData,
    idx: usize,
    span: Span,
    allocated_local_block: Option<u32>,
) -> Result<(), Diagnostic> {
    if is_ref {
        let elem_ptr = match source {
            RangeSourceData::StringRef {
                block_id, offset, ..
            } => Pointer::with_char(*block_id, *offset, idx as i32),
            RangeSourceData::ArrayOrVec { block_id, .. } => Pointer::new(*block_id, idx as i32),
            RangeSourceData::Map { block_id, keys } => {
                let key = keys[idx].clone();
                let slot = vm
                    .memory
                    .map_get_or_insert_slot(*block_id, &key, Value::Int(0));
                Pointer::new(*block_id, slot as i32)
            }
            RangeSourceData::StringVal { chars } => {
                let bid = vm.memory.allocate(1, Value::Char(chars[idx]), var_name);
                Pointer::new(bid, 0)
            }
            RangeSourceData::Values(items) => {
                let bid = vm.memory.allocate(1, items[idx].clone(), var_name);
                Pointer::new(bid, 0)
            }
        };
        if let Some(top) = vm.call_stack.last_mut() {
            top.locals.insert(var_name.to_string(), elem_ptr);
        }
    } else if let Some(bid) = allocated_local_block {
        let raw_val = match source {
            RangeSourceData::StringRef {
                block_id, offset, ..
            } => {
                let p = Pointer::with_char(*block_id, *offset, idx as i32);
                vm.memory.read(&p, span).unwrap_or(Value::Char('\0'))
            }
            RangeSourceData::StringVal { chars } => Value::Char(chars[idx]),
            RangeSourceData::ArrayOrVec { block_id, .. } => vm
                .memory
                .read(&Pointer::new(*block_id, idx as i32), span)
                .unwrap_or(Value::Int(0)),
            RangeSourceData::Map { block_id, keys } => {
                let key = keys[idx].clone();
                let slot = vm
                    .memory
                    .map_get_or_insert_slot(*block_id, &key, Value::Int(0));
                vm.memory
                    .read(&Pointer::new(*block_id, slot as i32), span)
                    .unwrap_or(Value::Int(0))
            }
            RangeSourceData::Values(items) => items[idx].clone(),
        };
        let cast_val = vm.cast_value(raw_val, var_type);
        vm.memory.write(&Pointer::new(bid, 0), cast_val, span)?;
    }
    Ok(())
}
