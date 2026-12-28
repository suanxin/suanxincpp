pub mod memory;
pub mod value;
pub mod telemetry;
#[cfg(feature = "step-trace")]
pub mod trace;

use crate::ast::*;
use crate::builtins::{BuiltinManager, DrawCommand, MockEvent};
use crate::diagnostics::{Diagnostic, Span};
use crate::engine_mode::EngineMode;
use memory::VirtualMemory;
use std::collections::HashMap;
pub use telemetry::{BoundingBox, GeometricTelemetry};
pub use value::{Pointer, StreamManipulator, Value};

/// 外部扩展指令集注入接口 (由 packages/creative/crate 等上层扩展包实现并注入)
pub trait VmExtension {
    /// 扩展包声明给词法/语法分析器的提示（专属头文件、关键字、全局对象名、内建类型名）。
    /// 核心解释器用它在编译期识别扩展代码，核心自身不认识任何具体扩展的名字。
    fn lexer_hints(&self) -> crate::lexer::ExtensionHints {
        crate::lexer::ExtensionHints::default()
    }

    /// 解析扩展模式专属内置常量或全局对象（由扩展包自行声明）
    fn resolve_identifier(&self, name: &str) -> Option<Value>;

    /// 尝试执行扩展全局函数（指令名由扩展包自行声明）
    /// 若第三个参数为 Some(Pointer) 等属于标准库（如 std::fill），返回 Ok(None) 交回核心引擎处理
    fn try_call_global(
        &mut self,
        vm: &mut VirtualMachine,
        callee: &str,
        args: &[Value],
        span: Span,
    ) -> Result<Option<Value>, Diagnostic>;

    /// 扩展是否接管某个「已声明类型」的对象：例如 turtle t; 里的 t。
    /// 返回扩展内部使用的对象标记（与 resolve_identifier 返回的标记一致），None 表示不接管。
    fn declared_type_object_tag(&self, _type_name: &str) -> Option<String> {
        None
    }

    /// 尝试执行扩展对象的方法调用（对象与方法名由扩展包自行声明）
    fn try_call_method(
        &mut self,
        vm: &mut VirtualMachine,
        object_tag: &str,
        method: &str,
        args: &[Value],
        span: Span,
    ) -> Result<Option<Value>, Diagnostic>;
}


#[derive(Debug, Clone, PartialEq)]
pub enum StepResult {
    Running,
    Paused(usize /* 当前执行行号 */),
    Yielded,
    NeedsInput,
    Delayed(u32 /* 毫秒数 */),
    Finished(i32 /* 退出码 */),
    Error(Diagnostic),
}

#[derive(Debug, Clone)]
pub struct CallFrame {
    pub function_name: String,
    pub locals: HashMap<String, Pointer>,
    pub allocated_blocks: Vec<u32>,
    pub struct_field_names: Vec<String>,
    pub current_line: usize,
}

#[derive(Debug, Clone)]
pub enum ControlFlow {
    None,
    Return(Value),
    Break,
    Continue,
}

#[derive(Clone, Copy)]
enum SortCmp<'a> {
    Func(&'a str),
    StructLt(&'a str),
}

enum ResolvedStructArg {
    Value(Value),
    LValue(Pointer),
}

pub struct VirtualMachine {
    pub program: Program,
    pub memory: VirtualMemory,
    pub builtins: BuiltinManager,
    pub globals: HashMap<String, Pointer>,
    pub call_stack: Vec<CallFrame>,
    pub max_recursion_depth: usize,
    pub current_line: usize,
    pub active_span: Span,
    pub is_finished: bool,
    pub exit_code: i32,
    pub step_counter: u64,
    pub step_limit: u64,
    pub rng_state: u64,
    pub requested_mode: EngineMode,
    pub effective_mode: EngineMode,
    pub step_mode: bool,
    pub extension: Option<Box<dyn VmExtension>>,
    #[cfg(feature = "step-trace")]
    pub recording_mode: bool,
    #[cfg(feature = "step-trace")]
    pub pending_delay_ms: u32,
    #[cfg(feature = "step-trace")]
    pub trace_eof_policy: trace::EofPolicy,
    #[cfg(feature = "step-trace")]
    pub in_cond_context: bool,
    #[cfg(feature = "step-trace")]
    pub trace_needs_input: bool,
}

impl VirtualMachine {
    pub fn new(program: Program, custom_max_depth: Option<usize>) -> Self {
        Self::new_with_mode(program, custom_max_depth, EngineMode::Auto)
    }

    pub fn new_with_mode(program: Program, custom_max_depth: Option<usize>, requested_mode: EngineMode) -> Self {
        let max_depth = program
            .max_recursion_depth
            .or(custom_max_depth)
            .unwrap_or(1000);

        let effective_mode = match requested_mode {
            EngineMode::Csp => EngineMode::Csp,
            EngineMode::Creative => EngineMode::Creative,
            EngineMode::Auto => {
                if let Some(ref h) = program.header_info {
                    if h.has_extension_header {
                        EngineMode::Creative
                    } else if h.has_bits_stdcxx {
                        EngineMode::Csp
                    } else if h.has_extension_keywords {
                        EngineMode::Creative
                    } else {
                        EngineMode::Csp
                    }
                } else {
                    EngineMode::Csp
                }
            }
        };

        Self {
            program,
            memory: VirtualMemory::new(),
            builtins: BuiltinManager::new(),
            globals: HashMap::new(),
            call_stack: Vec::new(),
            max_recursion_depth: max_depth,
            current_line: 1,
            active_span: Span::default(),
            is_finished: false,
            exit_code: 0,
            step_counter: 0,
            step_limit: 5_000_000,
            rng_state: 123456789,
            requested_mode,
            effective_mode,
            step_mode: false,
            extension: None,
            #[cfg(feature = "step-trace")]
            recording_mode: false,
            #[cfg(feature = "step-trace")]
            pending_delay_ms: 0,
            #[cfg(feature = "step-trace")]
            trace_eof_policy: trace::EofPolicy::Pause,
            #[cfg(feature = "step-trace")]
            in_cond_context: false,
            #[cfg(feature = "step-trace")]
            trace_needs_input: false,
        }
    }

    #[inline(always)]
    pub fn is_recording_mode(&self) -> bool {
        #[cfg(feature = "step-trace")]
        {
            self.recording_mode
        }
        #[cfg(not(feature = "step-trace"))]
        {
            false
        }
    }

    #[inline(always)]
    pub fn record_delay_ms(&mut self, _ms: u32) {
        #[cfg(feature = "step-trace")]
        {
            self.pending_delay_ms = self.pending_delay_ms.saturating_add(_ms);
        }
    }

    pub fn with_extension(mut self, ext: Box<dyn VmExtension>) -> Self {
        self.extension = Some(ext);
        self
    }

    pub fn set_extension(&mut self, ext: Box<dyn VmExtension>) {
        self.extension = Some(ext);
    }

    pub fn next_rand(&mut self) -> i32 {
        self.rng_state = self.rng_state.wrapping_mul(1103515245).wrapping_add(12345);
        ((self.rng_state / 65536) % 32768) as i32
    }

    pub fn ensure_stdin_token(&mut self) {
        if self.builtins.has_stdin_token() || self.is_recording_mode() {
            return;
        }

        #[cfg(target_arch = "wasm32")]
        {
            let stdout = self.builtins.flush_stdout();
            let draw_cmds = self.builtins.flush_draw_commands();
            let draws_json = crate::json::draw_commands_json(&draw_cmds);
            let line = self.current_line;
            let frames = self.get_visual_call_stack();
            let stack_json = crate::json::call_stack_json(&frames);
            if let Some(input_text) = crate::wasm::trigger_host_request_input(&stdout, &draws_json, line, &stack_json) {
                if !input_text.is_empty() {
                    self.builtins.append_stdin(&input_text);
                }
            }
        }
    }

    pub fn initialize(&mut self) -> Result<(), Diagnostic> {
        // 严格 CSP 模式校验：必须包含标准头文件与 using namespace std;
        if self.effective_mode == EngineMode::Csp {
            let is_explicit_csp = self.requested_mode == EngineMode::Csp;
            if let Some(ref h) = self.program.header_info {
                if is_explicit_csp {
                    if !h.has_bits_stdcxx && !h.has_std_header {
                        return Err(Diagnostic::error(
                            "编译错误：CSP 模式下必须包含标准头文件（推荐 '#include <bits/stdc++.h>' 或 '#include <iostream>'）。",
                            Span::default(),
                        ));
                    }
                    if !h.has_using_namespace_std {
                        return Err(Diagnostic::error(
                            "编译错误：CSP 模式下必须显式声明命名空间 'using namespace std;'。",
                            Span::default(),
                        ));
                    }
                } else {
                    // Auto 模式下判定为 CSP 的情况：如果用户写了标准库头文件，必须配对 using namespace std;
                    if (h.has_bits_stdcxx || h.has_std_header) && !h.has_using_namespace_std {
                        return Err(Diagnostic::error(
                            "编译错误：CSP 模式下必须显式声明命名空间 'using namespace std;'。",
                            Span::default(),
                        ));
                    }
                }
            }
        }

        // 1. 初始化全局变量
        for global_stmt in self.program.globals.clone() {
            self.execute_stmt(&global_stmt)?;
        }
        Ok(())
    }

    pub fn get_visual_call_stack(&self) -> Vec<crate::wasm::VisualCallFrame> {
        let mut frames = Vec::with_capacity(self.call_stack.len() + 1);

        // 若存在全局变量，以特殊底帧 "<全局>" 附加在调用栈底部，保证旧前端 topFrame 语义完全兼容
        if !self.globals.is_empty() {
            let mut global_entries: Vec<(&String, &Pointer)> = self.globals.iter().collect();
            global_entries.sort_by(|a, b| a.0.cmp(b.0));
            let mut globals_formatted = Vec::with_capacity(global_entries.len());
            for (k, ptr) in global_entries {
                let val_str = self.format_watch_pointer(ptr, false, 0);
                globals_formatted.push((k.clone(), val_str));
            }
            frames.push(crate::wasm::VisualCallFrame {
                function_name: "<全局>".to_string(),
                line: 0,
                locals: globals_formatted,
            });
        }

        for f in &self.call_stack {
            let mut entries: Vec<(&String, &Pointer)> = f.locals.iter().collect();
            entries.sort_by(|a, b| a.0.cmp(b.0));
            let mut locals = Vec::with_capacity(entries.len());
            for (k, ptr) in entries {
                // 结构体成员方法内直接绑定的字段指向所属结构体块的某个偏移，按单槽位读取，避免把字段误展开为整块结构体
                let is_struct_field_slot = f.struct_field_names.iter().any(|n| n == k);
                let val_str = self.format_watch_pointer(ptr, is_struct_field_slot, 0);
                locals.push((k.clone(), val_str));
            }
            frames.push(crate::wasm::VisualCallFrame {
                function_name: f.function_name.clone(),
                line: f.current_line,
                locals,
            });
        }

        frames
    }

    fn format_watch_pointer(&self, ptr: &Pointer, is_scalar_slot: bool, depth: usize) -> String {
        if ptr.block_id == 0 {
            return "nullptr".to_string();
        }
        let block = match self.memory.get_block(ptr.block_id) {
            Some(b) => b,
            None => return "<已释放>".to_string(),
        };

        if ptr.char_offset.is_some() || is_scalar_slot {
            if let Ok(val) = self.memory.read(ptr, Span::default()) {
                let offset = ptr.offset.max(0) as usize;
                if ptr.char_offset.is_none()
                    && block.is_uninitialized_local
                    && offset < block.initialized.len()
                    && !block.initialized[offset]
                {
                    return "<未初始化>".to_string();
                }
                return self.format_watch_value(&val, depth);
            }
            return "<越界>".to_string();
        }

        // 1. map / unordered_map
        if block.is_map {
            let keys = self.memory.map_keys(block.id);
            if keys.is_empty() {
                return "{}".to_string();
            }
            let max_items = if depth == 0 { 12 } else { 4 };
            let mut parts = Vec::with_capacity(keys.len().min(max_items));
            for key in keys.iter().take(max_items) {
                let val_str = block
                    .map_keys
                    .get(key)
                    .and_then(|&idx| block.elements.get(idx))
                    .map(|v| self.format_watch_value(v, depth + 1))
                    .unwrap_or_else(|| "<无效>".to_string());
                parts.push(format!("{}: {}", key, val_str));
            }
            if keys.len() > max_items {
                parts.push(format!("...共{}项", keys.len()));
            }
            return format!("{{{}}}", parts.join(", "));
        }

        // 2. 数组 / vector / stack / queue / priority_queue
        if block.is_array && ptr.offset == 0 {
            let len = block.elements.len();
            if len == 0 {
                return "[]".to_string();
            }

            // 二维定长数组按行紧凑展示
            if depth == 0
                && block.dims.len() == 2
                && block.dims[0] > 0
                && block.dims[1] > 0
                && block.dims[0].saturating_mul(block.dims[1]) == len
            {
                let rows = block.dims[0];
                let cols = block.dims[1];
                let max_rows = 4usize;
                let max_cols = 8usize;
                let mut row_strs = Vec::with_capacity(rows.min(max_rows));
                for r in 0..rows.min(max_rows) {
                    let mut col_strs = Vec::with_capacity(cols.min(max_cols));
                    for c in 0..cols.min(max_cols) {
                        let idx = r * cols + c;
                        let item_str = if block.is_uninitialized_local
                            && idx < block.initialized.len()
                            && !block.initialized[idx]
                        {
                            "<未初始化>".to_string()
                        } else {
                            self.format_watch_value(&block.elements[idx], depth + 1)
                        };
                        col_strs.push(item_str);
                    }
                    if cols > max_cols {
                        col_strs.push(format!("...共{}", cols));
                    }
                    row_strs.push(format!("[{}]", col_strs.join(", ")));
                }
                if rows > max_rows {
                    row_strs.push(format!("...共{}行", rows));
                }
                return format!("({}×{}) [{}]", rows, cols, row_strs.join(", "));
            }

            let max_items = if depth == 0 { 16 } else { 6 };
            let mut parts = Vec::with_capacity(len.min(max_items));
            for i in 0..len.min(max_items) {
                let item_str = if block.is_uninitialized_local
                    && i < block.initialized.len()
                    && !block.initialized[i]
                {
                    "<未初始化>".to_string()
                } else {
                    self.format_watch_value(&block.elements[i], depth + 1)
                };
                parts.push(item_str);
            }
            if len > max_items {
                parts.push(format!("...共{}项", len));
            }
            return format!("[{}]", parts.join(", "));
        }

        // 3. 结构体
        if let Some(ref sname) = block.struct_name {
            if ptr.offset == 0 {
                let max_fields = if depth == 0 { 10 } else { 4 };
                let field_names: Vec<String> = self
                    .program
                    .structs
                    .iter()
                    .find(|s| &s.name == sname)
                    .map(|s| s.fields.iter().map(|(n, _)| n.clone()).collect())
                    .unwrap_or_default();
                let count = block.elements.len();
                let mut parts = Vec::with_capacity(count.min(max_fields));
                for i in 0..count.min(max_fields) {
                    let v_str = if block.is_uninitialized_local
                        && i < block.initialized.len()
                        && !block.initialized[i]
                    {
                        "<未初始化>".to_string()
                    } else {
                        self.format_watch_value(&block.elements[i], depth + 1)
                    };
                    if let Some(fname) = field_names.get(i) {
                        parts.push(format!("{}: {}", fname, v_str));
                    } else {
                        parts.push(v_str);
                    }
                }
                if count > max_fields {
                    parts.push(format!("...共{}字段", count));
                }
                return format!("{{{}}}", parts.join(", "));
            }
        }

        // 4. pair<T1, T2>（非数组/非 map/非结构体且固定 2 槽位）
        if !block.is_array && !block.is_map && block.struct_name.is_none() && block.elements.len() == 2 && ptr.offset == 0 {
            let first = self.format_watch_value(&block.elements[0], depth + 1);
            let second = self.format_watch_value(&block.elements[1], depth + 1);
            return format!("{{{}, {}}}", first, second);
        }

        // 5. 普通标量或带偏移的单个元素
        if ptr.offset < 0 || (ptr.offset as usize) >= block.elements.len() {
            return "<越界>".to_string();
        }
        let offset = ptr.offset as usize;
        if block.is_uninitialized_local
            && offset < block.initialized.len()
            && !block.initialized[offset]
        {
            return "<未初始化>".to_string();
        }
        self.format_watch_value(&block.elements[offset], depth)
    }

    fn format_watch_value(&self, val: &Value, depth: usize) -> String {
        match val {
            Value::Int(i) => i.to_string(),
            Value::UInt(u) => u.to_string(),
            Value::LongLong(l) => l.to_string(),
            Value::ULongLong(ul) => ul.to_string(),
            Value::Float(f) => f.to_string(),
            Value::Double(d) => d.to_string(),
            Value::Bool(b) => if *b { "true".to_string() } else { "false".to_string() },
            Value::Char(c) => match *c {
                '\0' => "'\\0'".to_string(),
                '\n' => "'\\n'".to_string(),
                '\r' => "'\\r'".to_string(),
                '\t' => "'\\t'".to_string(),
                '\'' => "'\\''".to_string(),
                '\\' => "'\\\\'".to_string(),
                other => format!("'{}'", other),
            },
            Value::String(s) => {
                let mut escaped = String::with_capacity(s.len().min(48) + 2);
                escaped.push('"');
                let mut count = 0usize;
                let mut truncated = false;
                for ch in s.chars() {
                    if count >= 40 {
                        truncated = true;
                        break;
                    }
                    match ch {
                        '"' => escaped.push_str("\\\""),
                        '\\' => escaped.push_str("\\\\"),
                        '\n' => escaped.push_str("\\n"),
                        '\r' => escaped.push_str("\\r"),
                        '\t' => escaped.push_str("\\t"),
                        other => escaped.push(other),
                    }
                    count += 1;
                }
                if truncated {
                    escaped.push_str("...");
                }
                escaped.push('"');
                escaped
            }
            Value::Array(items) => {
                if items.is_empty() {
                    return "[]".to_string();
                }
                let max_items = if depth == 0 { 16 } else { 6 };
                let mut parts: Vec<String> = items
                    .iter()
                    .take(max_items)
                    .map(|it| self.format_watch_value(it, depth + 1))
                    .collect();
                if items.len() > max_items {
                    parts.push(format!("...共{}项", items.len()));
                }
                format!("[{}]", parts.join(", "))
            }
            Value::Pointer(p) => {
                if p.block_id == 0 {
                    return "nullptr".to_string();
                }
                if depth < 2 {
                    if let Some(target_block) = self.memory.get_block(p.block_id) {
                        // 数组/vector/结构体嵌套子块（如 vector<vector<int>>、Point a[5]）直接展开显示
                        if depth > 0 && (target_block.is_array || target_block.struct_name.is_some() || target_block.is_map) {
                            return self.format_watch_pointer(p, false, depth + 1);
                        }
                        // 顶层指针变量：同时展示指向目标值和虚拟地址
                        let addr = p.block_id.wrapping_mul(16).wrapping_add(p.offset as u32);
                        let target_preview = self.format_watch_pointer(p, false, depth + 1);
                        return format!("→ {} (0x{:x})", target_preview, addr);
                    }
                }
                format!("0x{:x}", p.block_id.wrapping_mul(16).wrapping_add(p.offset as u32))
            }
            Value::Void => String::new(),
            Value::Manipulator(_) => String::new(),
        }
    }

 
    pub fn get_geometric_telemetry(&self) -> GeometricTelemetry {
        self.builtins.telemetry.compute_telemetry()
    }


    pub fn get_variable_value(&self, name: &str) -> Option<Value> {
        let ptr = if let Some(top) = self.call_stack.last() {
            top.locals.get(name).cloned().or_else(|| self.globals.get(name).cloned())
        } else {
            self.globals.get(name).cloned()
        }?;

        let val = self.memory.read(&ptr, Span::default()).ok()?;
        if let Value::Pointer(ref p) = val {
            if let Ok(deref_val) = self.memory.read(p, Span::default()) {
                return Some(deref_val);
            }
        }
        Some(val)
    }

    pub fn read_variables(&self, names: &[String]) -> HashMap<String, Value> {
        let mut res = HashMap::new();
        for name in names {
            if let Some(val) = self.get_variable_value(name) {
                res.insert(name.clone(), val);
            }
        }
        res
    }

    pub fn inject_mock_event(&mut self, event: MockEvent) {
        self.builtins.feed_mock_event(event);
    }

    pub fn step_frames(&mut self, frame_count: u32) -> Result<u32, Diagnostic> {
        let mut frames_executed = 0;

        let frame_fn_name = if self.find_function("update").is_some() {
            Some("update")
        } else if self.find_function("tick").is_some() {
            Some("tick")
        } else if self.find_function("frame").is_some() {
            Some("frame")
        } else {
            None
        };

        if let Some(fname) = frame_fn_name {
            for _ in 0..frame_count {
                self.call_function(fname, &[], Span::default())?;
                frames_executed += 1;
            }
            return Ok(frames_executed);
        }

        let mut steps = 0;
        let max_steps = 100_000 * (frame_count as u64).max(1);

        while !self.is_finished && steps < max_steps {
            let res = self.run_slice(100);
            steps += 100;
            match res {
                StepResult::Finished(_) | StepResult::Error(_) => break,
                StepResult::Delayed(_) => {
                    frames_executed += 1;
                    if frames_executed >= frame_count {
                        break;
                    }
                }
                _ => {}
            }
        }

        Ok(frames_executed)
    }

    pub fn run_slice(&mut self, max_steps: u64) -> StepResult {
        if self.is_finished {
            return StepResult::Finished(self.exit_code);
        }

        // 如果调用栈为空，则启动 main 函数
        if self.call_stack.is_empty() {
            if let Some(main_fn) = self.find_function("main") {
                let frame = CallFrame {
                    function_name: "main".to_string(),
                    locals: HashMap::new(),
                    allocated_blocks: Vec::new(),
                    struct_field_names: Vec::new(),
                    current_line: main_fn.span.start_line,
                };
                self.call_stack.push(frame);
            } else {
                return StepResult::Error(Diagnostic::error(
                    "程序缺少 main 函数入口：int main() { ... }",
                    Span::default(),
                ));
            }
        }

        let start_steps = self.step_counter;
        while self.step_counter - start_steps < max_steps {
            self.step_counter += 1;

            let result = self.execute_one_step();
            match result {
                StepResult::Running => continue,
                other => return other,
            }
        }

        StepResult::Yielded
    }

    fn execute_one_step(&mut self) -> StepResult {
        if self.call_stack.is_empty() {
            self.is_finished = true;
            return StepResult::Finished(self.exit_code);
        }

        // 执行 main 函数或当前顶层函数
        let main_fn = match self.find_function("main") {
            Some(f) => f,
            None => {
                return StepResult::Error(Diagnostic::error(
                    "未找到 main 函数",
                    Span::default(),
                ));
            }
        };

        if let Some(ref body) = main_fn.body.clone() {
            for stmt in body {
                self.current_line = stmt.span().start_line;
                match self.execute_stmt(stmt) {
                    Ok(ControlFlow::Return(val)) => {
                        self.is_finished = true;
                        self.exit_code = val.to_i64() as i32;
                        return StepResult::Finished(self.exit_code);
                    }
                    Ok(_) => {}
                    Err(diag) => return StepResult::Error(diag),
                }
            }
        }

        self.is_finished = true;
        StepResult::Finished(self.exit_code)
    }

    pub fn execute_stmt(&mut self, stmt: &Stmt) -> Result<ControlFlow, Diagnostic> {
        self.current_line = stmt.span().start_line;
        self.active_span = stmt.span();
        if let Some(top) = self.call_stack.last_mut() {
            top.current_line = self.current_line;
        }

        self.step_counter += 1;
        if self.step_counter >= self.step_limit {
            return Err(Diagnostic::error(
                "运行超时/死循环：程序执行步数超过 5,000,000 步上限！",
                stmt.span(),
            ));
        }

        // 异步检查暂停信号（如用户在全速运行时点击“暂停”）
        if !self.is_recording_mode()
            && self.step_counter % 200 == 0
            && !self.step_mode
            && crate::wasm::trigger_host_is_paused()
        {
            self.step_mode = true;
        }

        // ── 单步调试拦截（仅拦截真实代码语句，跳过空语句与代码块容器） ──
        if !self.is_recording_mode()
            && self.step_mode
            && !self.call_stack.is_empty()
            && !matches!(stmt, Stmt::Empty(_) | Stmt::Block(_, _))
        {
            let line = stmt.span().start_line;
            let col = stmt.span().start_col;
            if line > 0 {
                let stdout = self.builtins.flush_stdout();
                let draws = crate::json::draw_commands_json(&self.builtins.flush_draw_commands());
                let stack = crate::json::call_stack_json(&self.get_visual_call_stack());
                crate::wasm::trigger_host_step(line, col, &stdout, &draws, &stack);
            }
        }

        match stmt {
            Stmt::Empty(_) => Ok(ControlFlow::None),
            Stmt::Expr(expr) => {
                self.evaluate_expr(expr)?;
                Ok(ControlFlow::None)
            }
            Stmt::VarDecls(decls) => {
                for decl in decls {
                    let is_global = self.call_stack.is_empty();
                    let block_id = match &decl.var_type {
                        Type::Vector(inner) | Type::Stack(inner) | Type::Queue(inner) | Type::PriorityQueue(inner, _) => {
                            let is_vec = matches!(&decl.var_type, Type::Vector(_));
                            let is_q = matches!(&decl.var_type, Type::Queue(_));
                            let is_pq = matches!(&decl.var_type, Type::PriorityQueue(_, _));
                            let is_min_heap = if let Type::PriorityQueue(_, is_min) = &decl.var_type { *is_min } else { false };
                            let default_elem = self.default_value_for_type(inner);
                            let id = self.memory.allocate_array(0, default_elem.clone(), &decl.name);
                            if is_q {
                                self.memory.set_is_queue(id, true);
                            }
                            if is_pq {
                                self.memory.set_is_priority_queue(id, is_min_heap);
                            }
                            self.memory.set_elem_type(id, Some((**inner).clone()));
                            if let Some(sname) = Self::get_base_struct_name(inner) {
                                self.memory.set_elem_struct_name(id, Some(sname.to_string()));
                            }
                            let owns_children = is_vec && Self::type_needs_owned_block(inner);
                            if owns_children {
                                self.memory.set_owns_child_blocks(id, true);
                            }
                            if let Some(ref init_expr) = decl.init {
                                match init_expr {
                                    Expr::Call { callee, args, .. } if callee == &decl.name => {
                                        if !args.is_empty() {
                                            let first_val = self.evaluate_expr(&args[0])?;
                                            if args.len() == 1
                                                && matches!(first_val, Value::Pointer(_) | Value::Array(_))
                                            {
                                                let _ = self.assign_array_block(id, &first_val);
                                            } else {
                                                let count = first_val.to_i64().max(0) as usize;
                                                let fill_opt = if args.len() > 1 {
                                                    Some(self.evaluate_expr(&args[1])?)
                                                } else {
                                                    None
                                                };
                                                if owns_children {
                                                    let tmpl_opt = fill_opt
                                                        .as_ref()
                                                        .map(|v| self.snapshot_value_for_template(v, inner));
                                                    let mut ptrs = Vec::with_capacity(count);
                                                    for idx in 0..count {
                                                        ptrs.push(self.allocate_owned_elem(
                                                            inner,
                                                            tmpl_opt.as_ref(),
                                                            format!("{}[{}]", decl.name, idx),
                                                        ));
                                                    }
                                                    self.memory.set_block_elements(id, ptrs);
                                                } else {
                                                    let fill_val = match fill_opt {
                                                        Some(v) => self.cast_value(v, inner),
                                                        None => default_elem,
                                                    };
                                                    self.memory.resize_block(id, count, fill_val);
                                                }
                                            }
                                        }
                                    }
                                    _ => {
                                        let val = self.evaluate_expr(init_expr)?;
                                        let _ = self.assign_array_block(id, &val);
                                    }
                                }
                            }
                            id
                        }
                        Type::Map(_, _) | Type::UnorderedMap(_, _) => {
                            self.memory.allocate_map(&decl.name)
                        }
                        Type::Array(_, _) => {
                            let mut dims = decl.var_type.get_array_dims();
                            let total_count = decl.var_type.element_count();

                            if let Some(sname) = Self::get_base_struct_name(&decl.var_type) {
                                let actual_size = if total_count > 0 { total_count } else { 1 };
                                let s_opt = self.program.structs.iter().find(|s| s.name == sname).cloned();
                                let initial_elements: Vec<Value> = if let Some(ref s) = s_opt {
                                    s.fields.iter().map(|(_, ftype)| self.default_value_for_type(ftype)).collect()
                                } else {
                                    vec![Value::Int(0)]
                                };

                                let id = self.memory.allocate_array_with_dims(
                                    actual_size,
                                    Value::Pointer(Pointer::new(0, 0)),
                                    &decl.name,
                                    dims,
                                );
                                for idx in 0..actual_size {
                                    let elem_block_id = self.memory.allocate_struct(
                                        initial_elements.clone(),
                                        format!("{}[{}]", decl.name, idx),
                                        false,
                                        Some(sname.to_string()),
                                    );
                                    if !is_global {
                                        if let Some(top) = self.call_stack.last_mut() {
                                            top.allocated_blocks.push(elem_block_id);
                                        }
                                    }
                                    let ptr = Pointer::new(id, idx as i32);
                                    let _ = self.memory.write(
                                        &ptr,
                                        Value::Pointer(Pointer::new(elem_block_id, 0)),
                                        decl.span,
                                    );
                                }
                                id
                            } else if Self::type_needs_owned_block(Self::get_array_base_type(&decl.var_type)) {
                                let base_elem_type = Self::get_array_base_type(&decl.var_type).clone();
                                let actual_size = if total_count > 0 { total_count } else { 1 };
                                let id = self.memory.allocate_array_with_dims(
                                    actual_size,
                                    Value::Pointer(Pointer::new(0, 0)),
                                    &decl.name,
                                    dims,
                                );
                                self.memory.set_elem_type(id, Some(base_elem_type.clone()));
                                self.memory.set_owns_child_blocks(id, true);
                                for idx in 0..actual_size {
                                    let elem_val = self.allocate_owned_elem(
                                        &base_elem_type,
                                        None,
                                        format!("{}[{}]", decl.name, idx),
                                    );
                                    let ptr = Pointer::new(id, idx as i32);
                                    let _ = self.memory.write(&ptr, elem_val, decl.span);
                                }
                                id
                            } else {
                                let default_elem = self.default_value_for_type(&decl.var_type);
                                let init_items = if let Some(ref init_expr) = decl.init {
                                    match self.evaluate_expr(init_expr)? {
                                        Value::Array(items) => Some(items),
                                        _ => None,
                                    }
                                } else {
                                    None
                                };

                                let actual_size = if total_count > 0 {
                                    total_count
                                } else if let Some(ref items) = init_items {
                                    if !dims.is_empty() && dims[0] == 0 {
                                        dims[0] = items.len();
                                    }
                                    items.len()
                                } else {
                                    1
                                };

                                let id = self.memory.allocate_array_with_dims(actual_size, default_elem, &decl.name, dims);
                                if let Some(items) = init_items {
                                    for (idx, val) in items.into_iter().enumerate().take(actual_size) {
                                        let ptr = Pointer::new(id, idx as i32);
                                        let _ = self.memory.write(&ptr, val, decl.span);
                                    }
                                }
                                id
                            }
                        }
                        Type::Struct(ref sname) => {
                            let s_opt = self.program.structs.iter().find(|s| &s.name == sname).cloned();
                            let initial_elements: Vec<Value> = if let Some(ref s) = s_opt {
                                s.fields.iter().map(|(_, ftype)| self.default_value_for_type(ftype)).collect()
                            } else {
                                vec![Value::Int(0)]
                            };
                            let is_uninit = !is_global && decl.init.is_none();
                            let id = self.memory.allocate_struct(
                                initial_elements,
                                &decl.name,
                                is_uninit,
                                Some(sname.clone()),
                            );
                            if let Some(ref init_expr) = decl.init {
                                if let Ok(val) = self.evaluate_expr(init_expr) {
                                    match val {
                                        Value::Array(items) => {
                                            for (idx, item) in items.into_iter().enumerate() {
                                                let ptr = Pointer::new(id, idx as i32);
                                                let _ = self.memory.write(&ptr, item, decl.span);
                                            }
                                        }
                                        Value::Pointer(src_p) => {
                                            if let Some(src_elems) = self.memory.get_block_elements(src_p.block_id) {
                                                self.memory.set_block_elements(id, src_elems);
                                            }
                                        }
                                        _ => {}
                                    }
                                }
                            }
                            id
                        }
                        Type::Pair(_, _) => {
                            let initial_val = self.default_value_for_type(&decl.var_type);
                            let id = self.memory.allocate(2, initial_val, &decl.name);
                            if let Some(ref init_expr) = decl.init {
                                if let Ok(val) = self.evaluate_expr(init_expr) {
                                    if let Value::Pointer(src_p) = val {
                                        for i in 0..2 {
                                            if let Ok(sv) = self.memory.read(&Pointer::new(src_p.block_id, i), decl.span) {
                                                let _ = self.memory.write(&Pointer::new(id, i), sv, decl.span);
                                            }
                                        }
                                    }
                                }
                            }
                            id
                        }
                        Type::Auto => {
                            if let Some(ref init_expr) = decl.init {
                                let v = self.evaluate_expr(init_expr)?;
                                if let Expr::VectorCtor { elem_type, .. } = init_expr {
                                    self.allocate_vector_block(&decl.name, elem_type, &v)
                                } else if let (Expr::Call { callee, .. }, Value::Array(elems)) = (init_expr, &v) {
                                    match self.find_function(callee).map(|f| f.return_type.clone()) {
                                        Some(Type::Vector(inner)) => {
                                            self.allocate_vector_block(&decl.name, &inner, &v)
                                        }
                                        Some(Type::Struct(sname)) => {
                                            self.allocate_struct_elem(&sname, Some(&Value::Array(elems.clone())), decl.name.clone())
                                        }
                                        _ => self.memory.allocate(1, v, &decl.name),
                                    }
                                } else if let Value::Pointer(src_p) = v {
                                    let is_value_expr = match init_expr {
                                        Expr::Variable(n, s) => self
                                            .resolve_variable(n, *s)
                                            .map(|vp| {
                                                self.memory.is_array(vp.block_id)
                                                    || (self.memory.is_struct(vp.block_id)
                                                        && vp.offset == 0
                                                        && !self.is_current_struct_field_ptr(n, &vp))
                                            })
                                            .unwrap_or(false),
                                        Expr::Index { .. } | Expr::Member { is_arrow: false, .. } => true,
                                        Expr::MethodCall { method, .. } => {
                                            matches!(method.as_str(), "front" | "back" | "top")
                                        }
                                        _ => false,
                                    };
                                    if is_value_expr && src_p.block_id != 0 && src_p.offset == 0 && src_p.dim_index == 0 {
                                        if self.memory.is_array(src_p.block_id) {
                                            if let Some(elem_t) = self.memory.get_elem_type(src_p.block_id) {
                                                self.allocate_vector_block(&decl.name, &elem_t, &Value::Pointer(src_p))
                                            } else {
                                                self.memory.allocate(1, Value::Pointer(src_p), &decl.name)
                                            }
                                        } else if self.memory.is_struct(src_p.block_id) {
                                            if let Some(sname) = self.memory.get_struct_name(src_p.block_id).map(|s| s.to_string()) {
                                                self.allocate_struct_elem(&sname, Some(&Value::Pointer(src_p)), decl.name.clone())
                                            } else {
                                                self.memory.allocate(1, Value::Pointer(src_p), &decl.name)
                                            }
                                        } else {
                                            self.memory.allocate(1, Value::Pointer(src_p), &decl.name)
                                        }
                                    } else {
                                        self.memory.allocate(1, Value::Pointer(src_p), &decl.name)
                                    }
                                } else {
                                    self.memory.allocate(1, v, &decl.name)
                                }
                            } else {
                                self.memory.allocate(1, Value::Int(0), &decl.name)
                            }
                        }
                        _ => {
                            let initial_val = if let Some(ref init_expr) = decl.init {
                                let v = self.evaluate_expr(init_expr)?;
                                self.cast_value(v, &decl.var_type)
                            } else {
                                self.default_value_for_type(&decl.var_type)
                            };
                            if !is_global && decl.init.is_none() {
                                self.memory.allocate_local_uninit(1, initial_val, &decl.name)
                            } else {
                                self.memory.allocate(1, initial_val, &decl.name)
                            }
                        }
                    };

                    let ptr = Pointer::new(block_id, 0);

                    if is_global {
                        self.globals.insert(decl.name.clone(), ptr);
                    } else {
                        let top = self.call_stack.last_mut().unwrap();
                        top.locals.insert(decl.name.clone(), ptr);
                        top.allocated_blocks.push(block_id);
                        top.struct_field_names.retain(|n| n != &decl.name);
                    }
                }
                Ok(ControlFlow::None)
            }
            Stmt::Block(stmts, _) => {
                for s in stmts {
                    let cf = self.execute_stmt(s)?;
                    if !matches!(cf, ControlFlow::None) {
                        return Ok(cf);
                    }
                }
                Ok(ControlFlow::None)
            }
            Stmt::If {
                cond,
                then_branch,
                else_branch,
                ..
            } => {
                let cond_val = self.evaluate_expr(cond)?;
                if cond_val.is_truthy() {
                    self.execute_stmt(then_branch)
                } else if let Some(ref else_b) = else_branch {
                    self.execute_stmt(else_b)
                } else {
                    Ok(ControlFlow::None)
                }
            }
            Stmt::While { cond, body, span } => {
                while self.evaluate_expr(cond)?.is_truthy() {
                    self.step_counter += 1;
                    if self.step_counter >= self.step_limit {
                        return Err(Diagnostic::error(
                            format!("运行时错误：循环执行步数超限 (超过 {} 步)，疑似发生死循环", self.step_limit),
                            *span,
                        ));
                    }
                    let cf = self.execute_stmt(body)?;
                    match cf {
                        ControlFlow::Break => break,
                        ControlFlow::Continue => continue,
                        ControlFlow::Return(v) => return Ok(ControlFlow::Return(v)),
                        ControlFlow::None => {}
                    }
                }
                Ok(ControlFlow::None)
            }
            Stmt::DoWhile { body, cond, span } => {
                loop {
                    self.step_counter += 1;
                    if self.step_counter >= self.step_limit {
                        return Err(Diagnostic::error(
                            format!("运行时错误：循环执行步数超限 (超过 {} 步)，疑似发生死循环", self.step_limit),
                            *span,
                        ));
                    }
                    let cf = self.execute_stmt(body)?;
                    match cf {
                        ControlFlow::Break => break,
                        ControlFlow::Continue => {}
                        ControlFlow::Return(v) => return Ok(ControlFlow::Return(v)),
                        ControlFlow::None => {}
                    }
                    if !self.evaluate_expr(cond)?.is_truthy() {
                        break;
                    }
                }
                Ok(ControlFlow::None)
            }
            Stmt::For {
                init,
                cond,
                step,
                body,
                span,
            } => {
                if let Some(ref init_s) = init {
                    self.execute_stmt(init_s)?;
                }

                loop {
                    self.step_counter += 1;
                    if self.step_counter >= self.step_limit {
                        return Err(Diagnostic::error(
                            format!("运行时错误：循环执行步数超限 (超过 {} 步)，疑似发生死循环", self.step_limit),
                            *span,
                        ));
                    }
                    if let Some(ref cond_e) = cond {
                        if !self.evaluate_expr(cond_e)?.is_truthy() {
                            break;
                        }
                    }

                    let cf = self.execute_stmt(body)?;
                    match cf {
                        ControlFlow::Break => break,
                        ControlFlow::Continue => {}
                        ControlFlow::Return(v) => return Ok(ControlFlow::Return(v)),
                        ControlFlow::None => {}
                    }

                    if let Some(ref step_e) = step {
                        self.evaluate_expr(step_e)?;
                    }
                }
                Ok(ControlFlow::None)
            }
            Stmt::RangeFor {
                var_type,
                var_name,
                is_ref,
                is_const: _,
                range_expr,
                body,
                span,
            } => {
                enum RangeSource {
                    StringRef { block_id: u32, offset: i32, len: usize },
                    StringVal { chars: Vec<char> },
                    ArrayOrVec { block_id: u32, len: usize },
                    Map { block_id: u32, keys: Vec<String> },
                    Values(Vec<Value>),
                }

                let source = if let Ok(raw_ptr) = self.evaluate_lvalue(range_expr) {
                    let ptr = self.unwrap_container_ptr(raw_ptr, *span)?;
                    if self.memory.is_map(ptr.block_id) {
                        let keys = self.memory.map_keys(ptr.block_id);
                        RangeSource::Map { block_id: ptr.block_id, keys }
                    } else if self.memory.is_array(ptr.block_id) {
                        let len = self.memory.get_block_len(ptr.block_id);
                        RangeSource::ArrayOrVec { block_id: ptr.block_id, len }
                    } else {
                        match self.memory.read(&ptr, *span) {
                            Ok(Value::String(ref s)) => RangeSource::StringRef {
                                block_id: ptr.block_id,
                                offset: ptr.offset,
                                len: s.len(),
                            },
                            Ok(Value::Pointer(p)) if self.memory.is_array(p.block_id) => {
                                let len = self.memory.get_block_len(p.block_id);
                                RangeSource::ArrayOrVec { block_id: p.block_id, len }
                            }
                            _ => {
                                let v = self.evaluate_expr(range_expr)?;
                                match v {
                                    Value::String(s) => RangeSource::StringVal { chars: s.chars().collect() },
                                    Value::Array(items) => RangeSource::Values(items),
                                    _ => return Err(Diagnostic::error("范围 for 循环的目标表达式不可遍历", *span)),
                                }
                            }
                        }
                    }
                } else {
                    let v = self.evaluate_expr(range_expr)?;
                    match v {
                        Value::String(s) => RangeSource::StringVal { chars: s.chars().collect() },
                        Value::Array(items) => RangeSource::Values(items),
                        Value::Pointer(p) if self.memory.is_array(p.block_id) => {
                            let len = self.memory.get_block_len(p.block_id);
                            RangeSource::ArrayOrVec { block_id: p.block_id, len }
                        }
                        _ => return Err(Diagnostic::error("范围 for 循环的目标表达式不可遍历", *span)),
                    }
                };

                let total_len = match &source {
                    RangeSource::StringRef { len, .. } => *len,
                    RangeSource::StringVal { chars } => chars.len(),
                    RangeSource::ArrayOrVec { len, .. } => *len,
                    RangeSource::Map { keys, .. } => keys.len(),
                    RangeSource::Values(items) => items.len(),
                };

                if total_len == 0 {
                    return Ok(ControlFlow::None);
                }

                let is_global = self.call_stack.is_empty();
                let prev_binding = if is_global {
                    self.globals.get(var_name).cloned()
                } else {
                    self.call_stack.last().unwrap().locals.get(var_name).cloned()
                };

                let range_elem_type = if *var_type != Type::Auto {
                    Some(var_type.clone())
                } else if let RangeSource::ArrayOrVec { block_id, .. } = &source {
                    self.memory.get_elem_type(*block_id).or_else(|| {
                        self.memory
                            .get_elem_struct_name(*block_id)
                            .map(|s| Type::Struct(s.to_string()))
                    })
                } else {
                    None
                };

                let mut allocated_local_block = None;
                if !*is_ref {
                    let bid = match &range_elem_type {
                        Some(Type::Vector(inner)) => {
                            self.allocate_vector_block(var_name, inner, &Value::Array(Vec::new()))
                        }
                        Some(Type::Struct(sname)) => {
                            self.allocate_struct_elem(sname, None, var_name.clone())
                        }
                        _ => {
                            let default_val = if *var_type == Type::Auto {
                                match &source {
                                    RangeSource::StringRef { .. } | RangeSource::StringVal { .. } => Value::Char('\0'),
                                    RangeSource::ArrayOrVec { block_id, .. } => {
                                        self.memory.read(&Pointer::new(*block_id, 0), *span).unwrap_or(Value::Int(0))
                                    }
                                    RangeSource::Values(items) => items.first().cloned().unwrap_or(Value::Int(0)),
                                    RangeSource::Map { .. } => Value::Pointer(Pointer::new(0, 0)),
                                }
                            } else {
                                self.default_value_for_type(var_type)
                            };
                            self.memory.allocate(1, default_val, var_name)
                        }
                    };
                    allocated_local_block = Some(bid);
                    let ptr = Pointer::new(bid, 0);
                    if is_global {
                        self.globals.insert(var_name.clone(), ptr);
                    } else {
                        let top = self.call_stack.last_mut().unwrap();
                        top.locals.insert(var_name.clone(), ptr);
                    }
                }

                let mut loop_cf = ControlFlow::None;

                for i in 0..total_len {
                    self.step_counter += 1;
                    if self.step_counter >= self.step_limit {
                        if let Some(bid) = allocated_local_block {
                            self.memory.free(bid);
                        }
                        if is_global {
                            if let Some(prev) = prev_binding {
                                self.globals.insert(var_name.clone(), prev);
                            } else {
                                self.globals.remove(var_name);
                            }
                        } else if let Some(top) = self.call_stack.last_mut() {
                            if let Some(prev) = prev_binding {
                                top.locals.insert(var_name.clone(), prev);
                            } else {
                                top.locals.remove(var_name);
                            }
                        }
                        return Err(Diagnostic::error(
                            format!("运行时错误：循环执行步数超限 (超过 {} 步)，疑似发生死循环", self.step_limit),
                            *span,
                        ));
                    }

                    if *is_ref {
                        let elem_ptr = match &source {
                            RangeSource::StringRef { block_id, offset, .. } => {
                                Pointer::with_char(*block_id, *offset, i as i32)
                            }
                            RangeSource::ArrayOrVec { block_id, .. } => {
                                let slot_ptr = Pointer::new(*block_id, i as i32);
                                if self.memory.owns_child_blocks(*block_id) {
                                    if let Ok(Value::Pointer(child_p)) = self.memory.read(&slot_ptr, *span) {
                                        if child_p.block_id != 0
                                            && (self.memory.is_array(child_p.block_id)
                                                || self.memory.is_struct(child_p.block_id)
                                                || self.memory.is_map(child_p.block_id))
                                        {
                                            child_p
                                        } else {
                                            slot_ptr
                                        }
                                    } else {
                                        slot_ptr
                                    }
                                } else {
                                    slot_ptr
                                }
                            }
                            RangeSource::StringVal { chars } => {
                                let bid = self.memory.allocate(1, Value::Char(chars[i]), var_name);
                                Pointer::new(bid, 0)
                            }
                            RangeSource::Values(items) => {
                                let bid = self.memory.allocate(1, items[i].clone(), var_name);
                                Pointer::new(bid, 0)
                            }
                            RangeSource::Map { block_id, keys } => {
                                let key = &keys[i];
                                let slot_idx = self.memory.map_get_or_insert_slot(*block_id, key, Value::Int(0));
                                let val = self.memory.read(&Pointer::new(*block_id, slot_idx as i32), *span)?;
                                let pair_bid = self.memory.allocate(2, Value::String(key.clone()), var_name);
                                let _ = self.memory.write(&Pointer::new(pair_bid, 0), Value::String(key.clone()), *span);
                                let _ = self.memory.write(&Pointer::new(pair_bid, 1), val, *span);
                                Pointer::new(pair_bid, 0)
                            }
                        };

                        if is_global {
                            self.globals.insert(var_name.clone(), elem_ptr);
                        } else {
                            self.call_stack.last_mut().unwrap().locals.insert(var_name.clone(), elem_ptr);
                        }
                    } else {
                        let item_val = match &source {
                            RangeSource::StringRef { block_id, offset, .. } => {
                                self.memory.read(&Pointer::with_char(*block_id, *offset, i as i32), *span)?
                            }
                            RangeSource::StringVal { chars } => Value::Char(chars[i]),
                            RangeSource::ArrayOrVec { block_id, .. } => {
                                self.memory.read(&Pointer::new(*block_id, i as i32), *span)?
                            }
                            RangeSource::Values(items) => items[i].clone(),
                            RangeSource::Map { block_id, keys } => {
                                let key = &keys[i];
                                let slot_idx = self.memory.map_get_or_insert_slot(*block_id, key, Value::Int(0));
                                let val = self.memory.read(&Pointer::new(*block_id, slot_idx as i32), *span)?;
                                let pair_bid = self.memory.allocate(2, Value::String(key.clone()), var_name);
                                let _ = self.memory.write(&Pointer::new(pair_bid, 0), Value::String(key.clone()), *span);
                                let _ = self.memory.write(&Pointer::new(pair_bid, 1), val, *span);
                                Value::Pointer(Pointer::new(pair_bid, 0))
                            }
                        };

                        match &range_elem_type {
                            Some(Type::Vector(_)) => {
                                if let Some(bid) = allocated_local_block {
                                    let _ = self.assign_array_block(bid, &item_val);
                                }
                            }
                            Some(Type::Struct(_)) => {
                                if let Some(bid) = allocated_local_block {
                                    let elems = match &item_val {
                                        Value::Pointer(p) if self.memory.is_struct(p.block_id) => {
                                            self.memory.get_block_elements(p.block_id).unwrap_or_default()
                                        }
                                        Value::Array(items) => items.clone(),
                                        _ => vec![item_val],
                                    };
                                    self.memory.set_block_elements(bid, elems);
                                }
                            }
                            _ => {
                                let final_val = if *var_type == Type::Auto {
                                    item_val
                                } else {
                                    self.cast_value(item_val, var_type)
                                };

                                if let Some(bid) = allocated_local_block {
                                    self.memory.write(&Pointer::new(bid, 0), final_val, *span)?;
                                }
                            }
                        }
                    }

                    let cf = self.execute_stmt(body)?;
                    match cf {
                        ControlFlow::Break => break,
                        ControlFlow::Continue => {}
                        ControlFlow::Return(v) => {
                            loop_cf = ControlFlow::Return(v);
                            break;
                        }
                        ControlFlow::None => {}
                    }
                }

                let loop_cf = match loop_cf {
                    ControlFlow::Return(v) => {
                        let materialized = match allocated_local_block {
                            Some(bid) => self.materialize_return_value(v, &[bid]),
                            None => v,
                        };
                        ControlFlow::Return(materialized)
                    }
                    other => other,
                };

                if let Some(bid) = allocated_local_block {
                    self.memory.free(bid);
                }
                if is_global {
                    if let Some(prev) = prev_binding {
                        self.globals.insert(var_name.clone(), prev);
                    } else {
                        self.globals.remove(var_name);
                    }
                } else if let Some(top) = self.call_stack.last_mut() {
                    if let Some(prev) = prev_binding {
                        top.locals.insert(var_name.clone(), prev);
                    } else {
                        top.locals.remove(var_name);
                    }
                }

                Ok(loop_cf)
            }
            Stmt::Return(expr, _) => {
                let val = if let Some(ref e) = expr {
                    self.evaluate_expr(e)?
                } else {
                    Value::Void
                };
                Ok(ControlFlow::Return(val))
            }
            Stmt::Break(_) => Ok(ControlFlow::Break),
            Stmt::Continue(_) => Ok(ControlFlow::Continue),
        }
    }

    pub fn evaluate_expr(&mut self, expr: &Expr) -> Result<Value, Diagnostic> {
        self.active_span = expr.span();
        match expr {
            Expr::Literal(lit, _) => Ok(match lit {
                Literal::Int(i) => {
                    if *i > i32::MAX as i64 || *i < i32::MIN as i64 {
                        Value::LongLong(*i)
                    } else {
                        Value::Int(*i as i32)
                    }
                }
                Literal::LongLong(i) => Value::LongLong(*i),
                Literal::Float(f) => Value::Double(*f),
                Literal::Char(c) => Value::Char(*c),
                Literal::String(s) => Value::String(s.clone()),
                Literal::Bool(b) => Value::Bool(*b),
            }),
            Expr::Variable(name, span) => {
                // 特殊全局字面量：endl
                if name == "endl" {
                    return Ok(Value::String("\n".to_string()));
                }
                // 空指针字面量
                if name == "NULL" || name == "nullptr" {
                    return Ok(Value::Pointer(Pointer::new(0, 0)));
                }
                // C++ I/O 流操纵符（Stream Manipulators）
                if matches!(
                    name.as_str(),
                    "fixed"
                        | "scientific"
                        | "defaultfloat"
                        | "hex"
                        | "dec"
                        | "oct"
                        | "boolalpha"
                        | "noboolalpha"
                        | "left"
                        | "right"
                        | "uppercase"
                        | "nouppercase"
                        | "flush"
                        | "ends"
                        | "ws"
                ) {
                    // 若存在用户自定义同名变量，优先解析为局部/全局变量
                    if let Ok(ptr) = self.resolve_variable(name, *span) {
                        return self.memory.read(&ptr, *span);
                    }
                    return Ok(match name.as_str() {
                        "fixed" => Value::Manipulator(StreamManipulator::Fixed),
                        "scientific" => Value::Manipulator(StreamManipulator::Scientific),
                        "defaultfloat" => Value::Manipulator(StreamManipulator::DefaultFloat),
                        "hex" => Value::Manipulator(StreamManipulator::Hex),
                        "dec" => Value::Manipulator(StreamManipulator::Dec),
                        "oct" => Value::Manipulator(StreamManipulator::Oct),
                        "boolalpha" => Value::Manipulator(StreamManipulator::BoolAlpha),
                        "noboolalpha" => Value::Manipulator(StreamManipulator::NoBoolAlpha),
                        "left" => Value::Manipulator(StreamManipulator::Left),
                        "right" => Value::Manipulator(StreamManipulator::Right),
                        "uppercase" => Value::Manipulator(StreamManipulator::Uppercase),
                        "nouppercase" => Value::Manipulator(StreamManipulator::NoUppercase),
                        "flush" => Value::Manipulator(StreamManipulator::Flush),
                        "ends" => Value::Manipulator(StreamManipulator::Ends),
                        "ws" => Value::Manipulator(StreamManipulator::Ws),
                        _ => unreachable!(),
                    });
                }
                // <climits> 常用常量
                if name == "INT_MAX" {
                    return Ok(Value::Int(2147483647));
                }
                if name == "INT_MIN" {
                    return Ok(Value::Int(-2147483648));
                }
                if name == "LLONG_MAX" {
                    return Ok(Value::LongLong(i64::MAX));
                }
                if name == "LLONG_MIN" {
                    return Ok(Value::LongLong(i64::MIN));
                }
                // cin / cout 作为流对象
                if name == "cin" || name == "cout" {
                    return Ok(Value::String(name.clone()));
                }
                // 若用户已声明同名变量，优先读取用户变量；否则尝试由注入的扩展插件解析内置符号/对象
                if self.effective_mode == EngineMode::Creative {
                    if let Ok(ptr) = self.resolve_variable(name, *span) {
                        if self.memory.is_array(ptr.block_id)
                            || (self.memory.is_struct(ptr.block_id)
                                && ptr.offset == 0
                                && !self.is_current_struct_field_ptr(name, &ptr))
                        {
                            return Ok(Value::Pointer(ptr));
                        }
                        if let Ok(val) = self.memory.read(&ptr, *span) {
                            return Ok(val);
                        }
                    }
                    if let Some(ref ext) = self.extension {
                        if let Some(val) = ext.resolve_identifier(name) {
                            return Ok(val);
                        }
                    }
                }

                let ptr = self.resolve_variable(name, *span)?;
                // 如果是数组名，在表达式中衰减为指向首元素的指针
                if self.memory.is_array(ptr.block_id) {
                    return Ok(Value::Pointer(ptr));
                }
                // 如果是结构体变量整体，作为右值表达式时返回指向结构体的指针对象
                if self.memory.is_struct(ptr.block_id)
                    && ptr.offset == 0
                    && !self.is_current_struct_field_ptr(name, &ptr)
                {
                    return Ok(Value::Pointer(ptr));
                }
                if let Some(warn) = self.memory.check_and_mark_uninit(&ptr, self.current_line) {
                    self.builtins.stdout_buffer.push_str(&warn);
                }
                self.memory.read(&ptr, *span)
            }
            Expr::MethodCall {
                object,
                method,
                args,
                is_arrow,
                span,
            } => self.evaluate_method_call(object, method, args, *is_arrow, *span),
            Expr::Binary {
                op,
                left,
                right,
                span,
            } => self.evaluate_binary(*op, left, right, *span),
            Expr::Unary { op, operand, span } => self.evaluate_unary(*op, operand, *span),
            Expr::Call { callee, args, span } => self.call_function(callee, args, *span),
            Expr::Index { span, .. } => {
                let ptr = self.evaluate_lvalue(expr)?;
                let dims = self.memory.get_dims(ptr.block_id);
                if !dims.is_empty() && ptr.dim_index < dims.len() {
                    Ok(Value::Pointer(ptr))
                } else {
                    self.memory.read(&ptr, *span)
                }
            }
            Expr::Member {
                object,
                member,
                is_arrow,
                span,
            } => {
                // 支持 vector / stack / queue / map 方法
                if matches!(
                    member.as_str(),
                    "push_back"
                        | "push"
                        | "emplace"
                        | "emplace_back"
                        | "pop_back"
                        | "pop"
                        | "front"
                        | "back"
                        | "top"
                        | "resize"
                        | "size"
                        | "length"
                        | "clear"
                        | "empty"
                        | "count"
                        | "begin"
                        | "end"
                ) {
                    // 方法调用由 Call / MethodCall 统一处理
                    return Ok(Value::String(member.clone()));
                }
                if !*is_arrow {
                    if let Ok(base_ptr) = self.evaluate_lvalue(object) {
                        if !self.memory.is_struct(base_ptr.block_id) {
                            if let Some(sname) = self.memory.get_elem_struct_name(base_ptr.block_id).map(|s| s.to_string()) {
                                if let Ok(Value::Array(elems)) = self.memory.read(&base_ptr, *span) {
                                    if let Some(sdef) = self.program.structs.iter().find(|s| s.name == sname) {
                                        for (idx, (fname, _)) in sdef.fields.iter().enumerate() {
                                            if fname == member {
                                                return Ok(elems.get(idx).cloned().unwrap_or(Value::Int(0)));
                                            }
                                        }
                                        return Err(Diagnostic::error(
                                            format!("结构体 '{}' 没有名为 '{}' 的成员", sname, member),
                                            *span,
                                        ));
                                    }
                                }
                            }
                        }
                    }
                }
                let ptr = self.evaluate_lvalue(expr)?;
                self.memory.read(&ptr, *span)
            }
            Expr::Ternary {
                cond,
                then_expr,
                else_expr,
                ..
            } => {
                let c = self.evaluate_expr(cond)?;
                if c.is_truthy() {
                    self.evaluate_expr(then_expr)
                } else {
                    self.evaluate_expr(else_expr)
                }
            }
            Expr::Cast {
                target_type,
                expr,
                ..
            } => {
                let val = self.evaluate_expr(expr)?;
                Ok(self.cast_value(val, target_type))
            }
            Expr::VectorCtor {
                elem_type,
                args,
                ..
            } => {
                if args.is_empty() {
                    Ok(Value::Array(Vec::new()))
                } else {
                    let count = self.evaluate_expr(&args[0])?.to_i64().max(0) as usize;
                    let fill = if args.len() > 1 {
                        let raw_fill = self.evaluate_expr(&args[1])?;
                        self.snapshot_value_for_template(&raw_fill, elem_type)
                    } else {
                        self.default_value_for_type_materialized(elem_type)
                    };
                    Ok(Value::Array(vec![fill; count]))
                }
            }
            Expr::InitList(items, _) => {
                let mut vals = Vec::new();
                for it in items {
                    vals.push(self.evaluate_expr(it)?);
                }
                Ok(Value::Array(vals))
            }
        }
    }

    fn evaluate_binary(
        &mut self,
        op: BinaryOp,
        left_expr: &Expr,
        right_expr: &Expr,
        span: Span,
    ) -> Result<Value, Diagnostic> {
        // 特殊处理 I/O 流操作符
        if op == BinaryOp::StreamOut {
            // cout << x
            let left_val = self.evaluate_expr(left_expr)?;
            let right_val = self.evaluate_expr(right_expr)?;
            if let Value::String(ref s) = left_val {
                if s == "cout" {
                    match right_val {
                        Value::Manipulator(m) => {
                            self.builtins.apply_manipulator(m);
                        }
                        Value::String(ref s) if s == "\n" => {
                            self.builtins.stdout_buffer.push('\n');
                        }
                        _ => {
                            let formatted = self.builtins.format_value_for_stream(&right_val);
                            self.builtins.stdout_buffer.push_str(&formatted);
                        }
                    }
                    return Ok(Value::String("cout".to_string()));
                }
            }
            // 否则为位运算 <<
            let is_long_long = matches!(left_val, Value::LongLong(_) | Value::ULongLong(_)) || matches!(right_val, Value::LongLong(_) | Value::ULongLong(_));
            let is_uint = matches!(left_val, Value::UInt(_)) || matches!(right_val, Value::UInt(_));
            let res = left_val.to_i64() << right_val.to_i64();
            if is_long_long {
                return Ok(Value::LongLong(res));
            } else if is_uint {
                return Ok(Value::UInt(res as u32));
            } else {
                return Ok(Value::Int(res as i32));
            }
        }

        if op == BinaryOp::StreamIn {
            // cin >> x
            let left_val = self.evaluate_expr(left_expr)?;
            if let Value::String(ref s) = left_val {
                if s.is_empty() && matches!(left_expr, Expr::Binary { op: BinaryOp::StreamIn, .. }) {
                    return Ok(Value::String(String::new()));
                }
                if s == "cin" {
                    if let Expr::Variable(name, span) = right_expr {
                        if matches!(name.as_str(), "ws" | "hex" | "dec" | "oct") && self.resolve_variable(name, *span).is_err() {
                            let m = match name.as_str() {
                                "ws" => StreamManipulator::Ws,
                                "hex" => StreamManipulator::Hex,
                                "dec" => StreamManipulator::Dec,
                                "oct" => StreamManipulator::Oct,
                                _ => unreachable!(),
                            };
                            self.builtins.apply_manipulator(m);
                            return Ok(Value::String("cin".to_string()));
                        }
                    }
                    let ptr = self.evaluate_lvalue(right_expr)?;
                    self.ensure_stdin_token();
                    if let Some(token) = self.builtins.read_next_token() {
                        let cur_val = self.memory.read(&ptr, span).unwrap_or(Value::Int(0));
                        let parsed_val = match cur_val {
                            Value::Double(_) | Value::Float(_) => {
                                Value::Double(token.parse::<f64>().unwrap_or(0.0))
                            }
                            Value::LongLong(_) | Value::ULongLong(_) => {
                                Value::LongLong(token.parse::<i64>().unwrap_or(0))
                            }
                            Value::UInt(_) => {
                                Value::UInt(token.parse::<u32>().unwrap_or(0))
                            }
                            Value::String(_) => Value::String(token),
                            Value::Char(_) => {
                                Value::Char(token.chars().next().unwrap_or(' '))
                            }
                            _ => Value::Int(token.parse::<i32>().unwrap_or(0)),
                        };
                        self.memory.write(&ptr, parsed_val, span)?;
                        return Ok(Value::String("cin".to_string()));
                    }
                    #[cfg(feature = "step-trace")]
                    if self.recording_mode
                        && !self.in_cond_context
                        && self.trace_eof_policy == trace::EofPolicy::Pause
                    {
                        self.trace_needs_input = true;
                    }
                    return Ok(Value::String(String::new()));
                }
            }
            // 否则为位运算 >>
            let right_val = self.evaluate_expr(right_expr)?;
            let is_long_long = matches!(left_val, Value::LongLong(_) | Value::ULongLong(_)) || matches!(right_val, Value::LongLong(_) | Value::ULongLong(_));
            let is_uint = matches!(left_val, Value::UInt(_)) || matches!(right_val, Value::UInt(_));
            let res = if let Value::UInt(u) = left_val {
                (u >> (right_val.to_i64() as u32)) as i64
            } else if let Value::ULongLong(ul) = left_val {
                (ul >> (right_val.to_i64() as u64)) as i64
            } else {
                left_val.to_i64() >> right_val.to_i64()
            };
            if is_long_long {
                return Ok(Value::LongLong(res));
            } else if is_uint {
                return Ok(Value::UInt(res as u32));
            } else {
                return Ok(Value::Int(res as i32));
            }
        }


        // 赋值操作符 (=, +=, -=, *=, /=, %=, <<=, >>=, &=, |=, ^=)
        if matches!(
            op,
            BinaryOp::Assign
                | BinaryOp::AddAssign
                | BinaryOp::SubAssign
                | BinaryOp::MulAssign
                | BinaryOp::DivAssign
                | BinaryOp::ModAssign
                | BinaryOp::ShlAssign
                | BinaryOp::ShrAssign
                | BinaryOp::BitAndAssign
                | BinaryOp::BitOrAssign
                | BinaryOp::BitXorAssign
        ) {
            let target_ptr = self.evaluate_lvalue(left_expr)?;
            let rval = self.evaluate_expr(right_expr)?;

            if op == BinaryOp::Assign {
                // 仅当左值为整个数组容器对象自身（dim_index == 0）时才允许整体重设，避免空 vector 读取越界或下标 0 误伤
                if self.memory.is_array(target_ptr.block_id) && target_ptr.offset == 0 && target_ptr.dim_index == 0 {
                    if self.assign_array_block(target_ptr.block_id, &rval) {
                        return Ok(rval);
                    }
                } else if self.memory.is_struct(target_ptr.block_id)
                    && target_ptr.offset == 0
                    && matches!(left_expr, Expr::Variable(n, _) if !self.is_current_struct_field_ptr(n, &target_ptr))
                {
                    match &rval {
                        Value::Pointer(src_p) if self.memory.is_struct(src_p.block_id) => {
                            if let Some(items) = self.memory.get_block_elements(src_p.block_id) {
                                self.memory.set_block_elements(target_ptr.block_id, items);
                                return Ok(rval);
                            }
                        }
                        Value::Array(items) => {
                            self.memory.set_block_elements(target_ptr.block_id, items.clone());
                            return Ok(rval);
                        }
                        _ => {}
                    }
                }
            }

            let cur = self.memory.read(&target_ptr, span)?;

            let final_val = match op {
                BinaryOp::Assign => {
                    if let Value::Pointer(ref dest_p) = cur {
                        if self.memory.is_struct(dest_p.block_id) {
                            match &rval {
                                Value::Pointer(src_p) if self.memory.is_struct(src_p.block_id) => {
                                    if let Some(items) = self.memory.get_block_elements(src_p.block_id) {
                                        self.memory.set_block_elements(dest_p.block_id, items);
                                        return Ok(rval);
                                    }
                                }
                                Value::Array(items) => {
                                    self.memory.set_block_elements(dest_p.block_id, items.clone());
                                    return Ok(rval);
                                }
                                _ => {}
                            }
                        } else if self.memory.is_array(dest_p.block_id) && self.assign_array_block(dest_p.block_id, &rval) {
                            return Ok(rval);
                        }
                    }

                    if target_ptr.dim_index > 0 {
                        // 左值是数组元素，如果尝试将初始化列表 (Value::Array) 直接赋给复合结构体元素，说明为结构体列表赋值语法
                        if let Value::Array(_) = rval {
                            return Err(Diagnostic::error(
                                "[FALLBACK: UNSUPPORTED_SYNTAX] 结构体/聚合体列表赋值超出端测当前支持范围，已触发云端降级",
                                span,
                            ));
                        }
                    }
                    match cur {
                        Value::UInt(_) => Value::UInt(rval.to_i64() as u32),
                        Value::ULongLong(_) => Value::ULongLong(rval.to_i64() as u64),
                        Value::LongLong(_) => Value::LongLong(rval.to_i64()),
                        Value::Double(_) => Value::Double(rval.to_f64()),
                        Value::Float(_) => Value::Float(rval.to_f64() as f32),
                        _ => rval,
                    }
                }
                BinaryOp::AddAssign => {
                    if let Value::String(s) = cur {
                        let append_str = match &rval {
                            Value::String(rs) => rs.clone(),
                            Value::Char(c) => c.to_string(),
                            _ => rval.format_for_stdout(),
                        };
                        Value::String(format!("{}{}", s, append_str))
                    } else if matches!(cur, Value::Double(_) | Value::Float(_)) || matches!(rval, Value::Double(_) | Value::Float(_)) {
                        Value::Double(cur.to_f64() + rval.to_f64())
                    } else if let Value::ULongLong(u) = cur {
                        Value::ULongLong(u.wrapping_add(rval.to_i64() as u64))
                    } else if matches!(cur, Value::LongLong(_)) || matches!(rval, Value::LongLong(_) | Value::ULongLong(_)) {
                        Value::LongLong(cur.to_i64() + rval.to_i64())
                    } else if matches!(cur, Value::UInt(_)) {
                        Value::UInt((cur.to_i64() + rval.to_i64()) as u32)
                    } else {
                        Value::Int((cur.to_i64() + rval.to_i64()) as i32)
                    }
                }
                BinaryOp::SubAssign => {
                    if matches!(cur, Value::Double(_) | Value::Float(_)) || matches!(rval, Value::Double(_) | Value::Float(_)) {
                        Value::Double(cur.to_f64() - rval.to_f64())
                    } else if let Value::ULongLong(u) = cur {
                        Value::ULongLong(u.wrapping_sub(rval.to_i64() as u64))
                    } else if matches!(cur, Value::LongLong(_)) || matches!(rval, Value::LongLong(_) | Value::ULongLong(_)) {
                        Value::LongLong(cur.to_i64() - rval.to_i64())
                    } else if matches!(cur, Value::UInt(_)) {
                        Value::UInt((cur.to_i64() - rval.to_i64()) as u32)
                    } else {
                        Value::Int((cur.to_i64() - rval.to_i64()) as i32)
                    }
                }
                BinaryOp::MulAssign => {
                    if matches!(cur, Value::Double(_) | Value::Float(_)) || matches!(rval, Value::Double(_) | Value::Float(_)) {
                        Value::Double(cur.to_f64() * rval.to_f64())
                    } else if let Value::ULongLong(u) = cur {
                        Value::ULongLong(u.wrapping_mul(rval.to_i64() as u64))
                    } else if matches!(cur, Value::LongLong(_)) || matches!(rval, Value::LongLong(_) | Value::ULongLong(_)) {
                        Value::LongLong(cur.to_i64() * rval.to_i64())
                    } else if matches!(cur, Value::UInt(_)) {
                        Value::UInt((cur.to_i64() * rval.to_i64()) as u32)
                    } else {
                        Value::Int((cur.to_i64() * rval.to_i64()) as i32)
                    }
                }
                BinaryOp::DivAssign => {
                    if matches!(cur, Value::Double(_) | Value::Float(_)) || matches!(rval, Value::Double(_) | Value::Float(_)) {
                        if rval.to_f64() == 0.0 {
                            return Err(Diagnostic::error("运行时错误：除数为 0", span));
                        }
                        Value::Double(cur.to_f64() / rval.to_f64())
                    } else {
                        if rval.to_i64() == 0 {
                            return Err(Diagnostic::error("运行时错误：除数为 0", span));
                        }
                        if let Value::ULongLong(u) = cur {
                            Value::ULongLong(u / (rval.to_i64() as u64))
                        } else if matches!(cur, Value::LongLong(_)) || matches!(rval, Value::LongLong(_) | Value::ULongLong(_)) {
                            Value::LongLong(cur.to_i64() / rval.to_i64())
                        } else if matches!(cur, Value::UInt(_)) {
                            Value::UInt((cur.to_i64() / rval.to_i64()) as u32)
                        } else {
                            Value::Int((cur.to_i64() / rval.to_i64()) as i32)
                        }
                    }
                }
                BinaryOp::ModAssign => {
                    if rval.to_i64() == 0 {
                        return Err(Diagnostic::error("运行时错误：模数为 0", span));
                    }
                    if let Value::ULongLong(u) = cur {
                        Value::ULongLong(u % (rval.to_i64() as u64))
                    } else if matches!(cur, Value::LongLong(_)) || matches!(rval, Value::LongLong(_) | Value::ULongLong(_)) {
                        Value::LongLong(cur.to_i64() % rval.to_i64())
                    } else if matches!(cur, Value::UInt(_)) {
                        Value::UInt((cur.to_i64() % rval.to_i64()) as u32)
                    } else {
                        Value::Int((cur.to_i64() % rval.to_i64()) as i32)
                    }
                }
                BinaryOp::ShlAssign => {
                    let res = cur.to_i64() << rval.to_i64();
                    if matches!(cur, Value::LongLong(_) | Value::ULongLong(_)) {
                        Value::LongLong(res)
                    } else if matches!(cur, Value::UInt(_)) {
                        Value::UInt(res as u32)
                    } else {
                        Value::Int(res as i32)
                    }
                }
                BinaryOp::ShrAssign => {
                    if let Value::UInt(u) = cur {
                        Value::UInt(u >> (rval.to_i64() as u32))
                    } else if let Value::ULongLong(ul) = cur {
                        Value::ULongLong(ul >> (rval.to_i64() as u64))
                    } else if matches!(cur, Value::LongLong(_)) {
                        Value::LongLong(cur.to_i64() >> rval.to_i64())
                    } else {
                        Value::Int((cur.to_i64() >> rval.to_i64()) as i32)
                    }
                }
                BinaryOp::BitAndAssign => {
                    let res = cur.to_i64() & rval.to_i64();
                    if matches!(cur, Value::LongLong(_) | Value::ULongLong(_)) {
                        Value::LongLong(res)
                    } else if matches!(cur, Value::UInt(_)) {
                        Value::UInt(res as u32)
                    } else {
                        Value::Int(res as i32)
                    }
                }
                BinaryOp::BitOrAssign => {
                    let res = cur.to_i64() | rval.to_i64();
                    if matches!(cur, Value::LongLong(_) | Value::ULongLong(_)) {
                        Value::LongLong(res)
                    } else if matches!(cur, Value::UInt(_)) {
                        Value::UInt(res as u32)
                    } else {
                        Value::Int(res as i32)
                    }
                }
                BinaryOp::BitXorAssign => {
                    let res = cur.to_i64() ^ rval.to_i64();
                    if matches!(cur, Value::LongLong(_) | Value::ULongLong(_)) {
                        Value::LongLong(res)
                    } else if matches!(cur, Value::UInt(_)) {
                        Value::UInt(res as u32)
                    } else {
                        Value::Int(res as i32)
                    }
                }
                _ => unreachable!(),
            };

            if let Value::Pointer(ref rptr) = final_val {
                let src_len = self.memory.get_block_len(rptr.block_id);
                let dst_len = self.memory.get_block_len(target_ptr.block_id);
                if src_len == dst_len && src_len > 1 {
                    for i in 0..src_len {
                        let sv = self.memory.read(&Pointer::new(rptr.block_id, i as i32), span)?;
                        self.memory.write(&Pointer::new(target_ptr.block_id, i as i32), sv, span)?;
                    }
                    return Ok(final_val);
                }
            }

            self.memory.write(&target_ptr, final_val.clone(), span)?;
            return Ok(final_val);
        }

        // 短路求值: && 和 ||
        if op == BinaryOp::And {
            let lval = self.evaluate_expr(left_expr)?;
            if !lval.is_truthy() {
                return Ok(Value::Bool(false));
            }
            let rval = self.evaluate_expr(right_expr)?;
            return Ok(Value::Bool(rval.is_truthy()));
        }
        if op == BinaryOp::Or {
            let lval = self.evaluate_expr(left_expr)?;
            if lval.is_truthy() {
                return Ok(Value::Bool(true));
            }
            let rval = self.evaluate_expr(right_expr)?;
            return Ok(Value::Bool(rval.is_truthy()));
        }

        let cmp_op_name = match op {
            BinaryOp::Eq => Some("operator=="),
            BinaryOp::Ne => Some("operator!="),
            BinaryOp::Lt => Some("operator<"),
            BinaryOp::Le => Some("operator<="),
            BinaryOp::Gt => Some("operator>"),
            BinaryOp::Ge => Some("operator>="),
            _ => None,
        };

        let (lval, rval) = if let Some(op_name) = cmp_op_name {
            let (lval, left_struct) = self.eval_comparison_operand(left_expr, span)?;
            let (rval, right_struct) = self.eval_comparison_operand(right_expr, span)?;
            if let Some(sname) = left_struct {
                if right_struct.is_some() || matches!(rval, Value::Array(_)) {
                    if self.find_struct_method(&sname, op_name, 1).is_some() {
                        let res = self.execute_struct_method_with_values(&sname, &lval, op_name, &[rval], None, span)?;
                        return Ok(Value::Bool(res.is_truthy()));
                    }
                }
            }
            (lval, rval)
        } else {
            (self.evaluate_expr(left_expr)?, self.evaluate_expr(right_expr)?)
        };

        // 浮点运算与整型运算自动判定
        let is_float = matches!(lval, Value::Double(_) | Value::Float(_))
            || matches!(rval, Value::Double(_) | Value::Float(_));
        let is_long_long = matches!(lval, Value::LongLong(_) | Value::ULongLong(_)) || matches!(rval, Value::LongLong(_) | Value::ULongLong(_));
        let is_uint = matches!(lval, Value::UInt(_)) || matches!(rval, Value::UInt(_));

        match op {
            BinaryOp::Add => {
                if let (Value::String(s1), Value::String(s2)) = (&lval, &rval) {
                    return Ok(Value::String(format!("{}{}", s1, s2)));
                }
                if let (Value::String(s), Value::Char(c)) = (&lval, &rval) {
                    return Ok(Value::String(format!("{}{}", s, c)));
                }
                if let (Value::Char(c), Value::String(s)) = (&lval, &rval) {
                    return Ok(Value::String(format!("{}{}", c, s)));
                }
                if let (Value::String(s), right) = (&lval, &rval) {
                    if !matches!(right, Value::Pointer(_)) {
                        return Ok(Value::String(format!("{}{}", s, right.format_for_stdout())));
                    }
                }
                if let (left, Value::String(s)) = (&lval, &rval) {
                    if !matches!(left, Value::Pointer(_)) {
                        return Ok(Value::String(format!("{}{}", left.format_for_stdout(), s)));
                    }
                }
                if let (Value::Pointer(p), right) = (&lval, &rval) {
                    return Ok(Value::Pointer(Pointer::new(p.block_id, p.offset + right.to_i64() as i32)));
                }
                if let (left, Value::Pointer(p)) = (&lval, &rval) {
                    return Ok(Value::Pointer(Pointer::new(p.block_id, p.offset + left.to_i64() as i32)));
                }
                if is_float {
                    Ok(Value::Double(lval.to_f64() + rval.to_f64()))
                } else if is_long_long {
                    Ok(Value::LongLong(lval.to_i64() + rval.to_i64()))
                } else if is_uint {
                    Ok(Value::UInt((lval.to_i64() + rval.to_i64()) as u32))
                } else {
                    Ok(Value::Int((lval.to_i64() + rval.to_i64()) as i32))
                }
            }
            BinaryOp::Sub => {
                if let (Value::Pointer(p1), Value::Pointer(p2)) = (&lval, &rval) {
                    if p1.block_id != p2.block_id {
                        return Err(Diagnostic::error("不能计算不同内存块之间的指针距离", span));
                    }
                    return Ok(Value::Int(p1.offset - p2.offset));
                }
                if let (Value::Pointer(p), right) = (&lval, &rval) {
                    return Ok(Value::Pointer(Pointer::new(p.block_id, p.offset - right.to_i64() as i32)));
                }
                if is_float {
                    Ok(Value::Double(lval.to_f64() - rval.to_f64()))
                } else if is_long_long {
                    Ok(Value::LongLong(lval.to_i64() - rval.to_i64()))
                } else if is_uint {
                    Ok(Value::UInt((lval.to_i64() - rval.to_i64()) as u32))
                } else {
                    Ok(Value::Int((lval.to_i64() - rval.to_i64()) as i32))
                }
            }
            BinaryOp::Mul => {
                if is_float {
                    Ok(Value::Double(lval.to_f64() * rval.to_f64()))
                } else if is_long_long {
                    Ok(Value::LongLong(lval.to_i64() * rval.to_i64()))
                } else if is_uint {
                    Ok(Value::UInt((lval.to_i64() * rval.to_i64()) as u32))
                } else {
                    Ok(Value::Int((lval.to_i64() * rval.to_i64()) as i32))
                }
            }
            BinaryOp::Div => {
                if is_float {
                    if rval.to_f64() == 0.0 {
                        return Err(Diagnostic::error("运行时错误：浮点除以 0", span));
                    }
                    Ok(Value::Double(lval.to_f64() / rval.to_f64()))
                } else {
                    if rval.to_i64() == 0 {
                        return Err(Diagnostic::error("运行时错误：除数为 0", span));
                    }
                    if is_long_long {
                        Ok(Value::LongLong(lval.to_i64() / rval.to_i64()))
                    } else if is_uint {
                        Ok(Value::UInt((lval.to_i64() / rval.to_i64()) as u32))
                    } else {
                        Ok(Value::Int((lval.to_i64() / rval.to_i64()) as i32))
                    }
                }
            }
            BinaryOp::Mod => {
                if rval.to_i64() == 0 {
                    return Err(Diagnostic::error("运行时错误：模数为 0", span));
                }
                if is_long_long {
                    Ok(Value::LongLong(lval.to_i64() % rval.to_i64()))
                } else if is_uint {
                    Ok(Value::UInt((lval.to_i64() % rval.to_i64()) as u32))
                } else {
                    Ok(Value::Int((lval.to_i64() % rval.to_i64()) as i32))
                }
            }
            BinaryOp::Eq => {
                if let (Value::String(s1), Value::String(s2)) = (&lval, &rval) {
                    return Ok(Value::Bool(s1 == s2));
                }
                if let (Value::Char(c1), Value::Char(c2)) = (&lval, &rval) {
                    return Ok(Value::Bool(c1 == c2));
                }
                if let (Value::Pointer(p1), Value::Pointer(p2)) = (&lval, &rval) {
                    return Ok(Value::Bool(p1 == p2));
                }
                Ok(Value::Bool(lval.to_i64() == rval.to_i64()))
            }
            BinaryOp::Ne => {
                if let (Value::String(s1), Value::String(s2)) = (&lval, &rval) {
                    return Ok(Value::Bool(s1 != s2));
                }
                if let (Value::Char(c1), Value::Char(c2)) = (&lval, &rval) {
                    return Ok(Value::Bool(c1 != c2));
                }
                if let (Value::Pointer(p1), Value::Pointer(p2)) = (&lval, &rval) {
                    return Ok(Value::Bool(p1 != p2));
                }
                Ok(Value::Bool(lval.to_i64() != rval.to_i64()))
            }
            BinaryOp::Lt => {
                if let (Value::String(s1), Value::String(s2)) = (&lval, &rval) {
                    return Ok(Value::Bool(s1 < s2));
                }
                if let (Value::Char(c1), Value::Char(c2)) = (&lval, &rval) {
                    return Ok(Value::Bool(c1 < c2));
                }
                Ok(Value::Bool(if is_float { lval.to_f64() < rval.to_f64() } else { lval.to_i64() < rval.to_i64() }))
            }
            BinaryOp::Le => {
                if let (Value::String(s1), Value::String(s2)) = (&lval, &rval) {
                    return Ok(Value::Bool(s1 <= s2));
                }
                if let (Value::Char(c1), Value::Char(c2)) = (&lval, &rval) {
                    return Ok(Value::Bool(c1 <= c2));
                }
                Ok(Value::Bool(if is_float { lval.to_f64() <= rval.to_f64() } else { lval.to_i64() <= rval.to_i64() }))
            }
            BinaryOp::Gt => {
                if let (Value::String(s1), Value::String(s2)) = (&lval, &rval) {
                    return Ok(Value::Bool(s1 > s2));
                }
                if let (Value::Char(c1), Value::Char(c2)) = (&lval, &rval) {
                    return Ok(Value::Bool(c1 > c2));
                }
                Ok(Value::Bool(if is_float { lval.to_f64() > rval.to_f64() } else { lval.to_i64() > rval.to_i64() }))
            }
            BinaryOp::Ge => {
                if let (Value::String(s1), Value::String(s2)) = (&lval, &rval) {
                    return Ok(Value::Bool(s1 >= s2));
                }
                if let (Value::Char(c1), Value::Char(c2)) = (&lval, &rval) {
                    return Ok(Value::Bool(c1 >= c2));
                }
                Ok(Value::Bool(if is_float { lval.to_f64() >= rval.to_f64() } else { lval.to_i64() >= rval.to_i64() }))
            }
            BinaryOp::BitAnd => {
                let res = lval.to_i64() & rval.to_i64();
                if is_long_long { Ok(Value::LongLong(res)) } else if is_uint { Ok(Value::UInt(res as u32)) } else { Ok(Value::Int(res as i32)) }
            }
            BinaryOp::BitOr => {
                let res = lval.to_i64() | rval.to_i64();
                if is_long_long { Ok(Value::LongLong(res)) } else if is_uint { Ok(Value::UInt(res as u32)) } else { Ok(Value::Int(res as i32)) }
            }
            BinaryOp::BitXor => {
                let res = lval.to_i64() ^ rval.to_i64();
                if is_long_long { Ok(Value::LongLong(res)) } else if is_uint { Ok(Value::UInt(res as u32)) } else { Ok(Value::Int(res as i32)) }
            }
            BinaryOp::Comma => Ok(rval),
            _ => Ok(Value::Int(0)),
        }
    }

    fn evaluate_unary(&mut self, op: UnaryOp, operand_expr: &Expr, span: Span) -> Result<Value, Diagnostic> {
        match op {
            UnaryOp::Neg => {
                let v = self.evaluate_expr(operand_expr)?;
                if matches!(v, Value::Double(_) | Value::Float(_)) {
                    Ok(Value::Double(-v.to_f64()))
                } else if matches!(v, Value::LongLong(_) | Value::ULongLong(_)) {
                    Ok(Value::LongLong(-v.to_i64()))
                } else if matches!(v, Value::UInt(_)) {
                    Ok(Value::Int((-v.to_i64()) as i32))
                } else {
                    Ok(Value::Int(-v.to_i64() as i32))
                }
            }
            UnaryOp::Not => {
                let v = self.evaluate_expr(operand_expr)?;
                Ok(Value::Bool(!v.is_truthy()))
            }
            UnaryOp::BitNot => {
                let v = self.evaluate_expr(operand_expr)?;
                if matches!(v, Value::LongLong(_) | Value::ULongLong(_)) {
                    Ok(Value::LongLong(!v.to_i64()))
                } else if matches!(v, Value::UInt(_)) {
                    Ok(Value::UInt((!v.to_i64()) as u32))
                } else {
                    Ok(Value::Int((!v.to_i64()) as i32))
                }
            }
            UnaryOp::AddrOf => {
                let ptr = self.evaluate_lvalue(operand_expr)?;
                Ok(Value::Pointer(ptr))
            }
            UnaryOp::Deref => {
                let val = self.evaluate_expr(operand_expr)?;
                if let Value::Pointer(ptr) = val {
                    if self.memory.is_struct(ptr.block_id)
                        && ptr.offset == 0
                        && matches!(operand_expr, Expr::Variable(n, _) if n == "this")
                    {
                        Ok(Value::Pointer(ptr))
                    } else {
                        self.memory.read(&ptr, span)
                    }
                } else {
                    Err(Diagnostic::error("解引用 '*' 只能作用于指针变量", span))
                }
            }
            UnaryOp::PreInc => {
                let ptr = self.evaluate_lvalue(operand_expr)?;
                let cur = self.memory.read(&ptr, span)?;
                let next = match cur {
                    Value::ULongLong(v) => Value::ULongLong(v.wrapping_add(1)),
                    Value::LongLong(v) => Value::LongLong(v + 1),
                    Value::UInt(v) => Value::UInt(v.wrapping_add(1)),
                    Value::Double(v) => Value::Double(v + 1.0),
                    Value::Float(v) => Value::Float(v + 1.0),
                    _ => Value::Int((cur.to_i64() + 1) as i32),
                };
                self.memory.write(&ptr, next.clone(), span)?;
                Ok(next)
            }
            UnaryOp::PreDec => {
                let ptr = self.evaluate_lvalue(operand_expr)?;
                let cur = self.memory.read(&ptr, span)?;
                let next = match cur {
                    Value::ULongLong(v) => Value::ULongLong(v.wrapping_sub(1)),
                    Value::LongLong(v) => Value::LongLong(v - 1),
                    Value::UInt(v) => Value::UInt(v.wrapping_sub(1)),
                    Value::Double(v) => Value::Double(v - 1.0),
                    Value::Float(v) => Value::Float(v - 1.0),
                    _ => Value::Int((cur.to_i64() - 1) as i32),
                };
                self.memory.write(&ptr, next.clone(), span)?;
                Ok(next)
            }
            UnaryOp::PostInc => {
                let ptr = self.evaluate_lvalue(operand_expr)?;
                let cur = self.memory.read(&ptr, span)?;
                let next = match cur {
                    Value::ULongLong(v) => Value::ULongLong(v.wrapping_add(1)),
                    Value::LongLong(v) => Value::LongLong(v + 1),
                    Value::UInt(v) => Value::UInt(v.wrapping_add(1)),
                    Value::Double(v) => Value::Double(v + 1.0),
                    Value::Float(v) => Value::Float(v + 1.0),
                    _ => Value::Int((cur.to_i64() + 1) as i32),
                };
                self.memory.write(&ptr, next, span)?;
                Ok(cur)
            }
            UnaryOp::PostDec => {
                let ptr = self.evaluate_lvalue(operand_expr)?;
                let cur = self.memory.read(&ptr, span)?;
                let next = match cur {
                    Value::ULongLong(v) => Value::ULongLong(v.wrapping_sub(1)),
                    Value::LongLong(v) => Value::LongLong(v - 1),
                    Value::UInt(v) => Value::UInt(v.wrapping_sub(1)),
                    Value::Double(v) => Value::Double(v - 1.0),
                    Value::Float(v) => Value::Float(v - 1.0),
                    _ => Value::Int((cur.to_i64() - 1) as i32),
                };
                self.memory.write(&ptr, next, span)?;
                Ok(cur)
            }
        }
    }

    pub fn evaluate_lvalue(&mut self, expr: &Expr) -> Result<Pointer, Diagnostic> {
        match expr {
            Expr::Variable(name, span) => self.resolve_variable(name, *span),
            Expr::Unary {
                op: UnaryOp::Deref,
                operand,
                span,
            } => {
                let val = self.evaluate_expr(operand)?;
                if let Value::Pointer(ptr) = val {
                    Ok(ptr)
                } else {
                    Err(Diagnostic::error("只能对指针进行解引用获取左值", *span))
                }
            }
            Expr::Index { array, index, span } => {
                let base_ptr = match self.evaluate_lvalue(array) {
                    Ok(p) => {
                        let dims = self.memory.get_dims(p.block_id);
                        if !dims.is_empty() && p.dim_index < dims.len() {
                            p
                        } else if let Ok(Value::Pointer(target)) = self.memory.read(&p, *span) {
                            target
                        } else {
                            p
                        }
                    }
                    Err(_) => {
                        let val = self.evaluate_expr(array)?;
                        if let Value::Pointer(p) = val {
                            p
                        } else {
                            return Err(Diagnostic::error("只能对数组、指针或字符串进行下标访问", *span));
                        }
                    }
                };

                if self.memory.is_map(base_ptr.block_id) {
                    let key_val = self.evaluate_expr(index)?;
                    let key_str = match &key_val {
                        Value::String(s) => s.clone(),
                        _ => key_val.format_for_stdout(),
                    };
                    let slot_idx = self.memory.map_get_or_insert_slot(base_ptr.block_id, &key_str, Value::Int(0));
                    return Ok(Pointer::new(base_ptr.block_id, slot_idx as i32));
                }

                let idx_val = self.evaluate_expr(index)?;
                let idx = idx_val.to_i64() as i32;

                let dims = self.memory.get_dims(base_ptr.block_id);
                let target_val = self.memory.read(&base_ptr, *span)?;
                if let Value::String(_) = target_val {
                    if base_ptr.dim_index >= dims.len() {
                        return Ok(Pointer::with_char(base_ptr.block_id, base_ptr.offset, idx));
                    }
                }
                let stride = if !dims.is_empty() && base_ptr.dim_index + 1 < dims.len() {
                    dims[base_ptr.dim_index + 1..].iter().product::<usize>() as i32
                } else {
                    1
                };
                Ok(Pointer::with_dim(
                    base_ptr.block_id,
                    base_ptr.offset + idx * stride,
                    base_ptr.dim_index + 1,
                ))
            }
            Expr::Member {
                object,
                member,
                is_arrow,
                span,
            } => {
                let mut base_ptr = if *is_arrow {
                    let val = self.evaluate_expr(object)?;
                    if let Value::Pointer(p) = val {
                        p
                    } else {
                        return Err(Diagnostic::error("'->' 左侧必须是指针", *span));
                    }
                } else {
                    self.evaluate_lvalue(object)?
                };

                if !self.memory.is_struct(base_ptr.block_id) {
                    if let Ok(Value::Pointer(ref p)) = self.memory.read(&base_ptr, *span) {
                        if self.memory.is_struct(p.block_id) {
                            base_ptr = p.clone();
                        }
                    }
                }

                // 字段偏移映射
                let offset = self.resolve_struct_field_offset(base_ptr.block_id, member, *span)?;
                Ok(Pointer::new(
                    base_ptr.block_id,
                    base_ptr.offset + offset,
                ))
            }
            Expr::MethodCall {
                object,
                method,
                args: _,
                is_arrow: _,
                span,
            } => {
                if method == "front" {
                    let raw_ptr = self.evaluate_lvalue(object)?;
                    let base_ptr = self.unwrap_container_ptr(raw_ptr, *span)?;
                    let len = self.memory.get_block_len(base_ptr.block_id);
                    if len == 0 {
                        return Err(Diagnostic::error("front() 错误：容器为空", *span));
                    }
                    Ok(Pointer::new(base_ptr.block_id, 0))
                } else if method == "back" || method == "top" {
                    let raw_ptr = self.evaluate_lvalue(object)?;
                    let base_ptr = self.unwrap_container_ptr(raw_ptr, *span)?;
                    let len = self.memory.get_block_len(base_ptr.block_id);
                    if len == 0 {
                        return Err(Diagnostic::error(format!("{}() 错误：容器为空", method), *span));
                    }
                    let idx = if method == "top" && self.memory.is_priority_queue(base_ptr.block_id) {
                        0
                    } else {
                        len - 1
                    };
                    Ok(Pointer::new(base_ptr.block_id, idx as i32))
                } else {
                    Err(Diagnostic::error("期望左值表达式（可赋值的变量或内存位置）", expr.span()))
                }
            }
            _ => Err(Diagnostic::error("期望左值表达式（可赋值的变量或内存位置）", expr.span())),
        }
    }

    fn resolve_variable(&self, name: &str, span: Span) -> Result<Pointer, Diagnostic> {
        if let Some(top) = self.call_stack.last() {
            if let Some(ptr) = top.locals.get(name) {
                return Ok(ptr.clone());
            }
        }

        if let Some(ptr) = self.globals.get(name) {
            return Ok(ptr.clone());
        }

        Err(Diagnostic::error(
            format!("未定义的变量或标识符 '{}'", name),
            span,
        ))
    }

    fn resolve_struct_field_offset(&self, block_id: u32, member: &str, span: Span) -> Result<i32, Diagnostic> {
        if member == "first" {
            return Ok(0);
        }
        if member == "second" {
            return Ok(1);
        }
        if let Some(sname) = self.memory.get_struct_name(block_id) {
            if let Some(s) = self.program.structs.iter().find(|s| s.name == sname) {
                for (idx, (fname, _)) in s.fields.iter().enumerate() {
                    if fname == member {
                        return Ok(idx as i32);
                    }
                }
                return Err(Diagnostic::error(
                    format!("结构体 '{}' 没有名为 '{}' 的成员", sname, member),
                    span,
                ));
            }
        }
        // 查找对应结构体定义的字段偏移量
        for s in &self.program.structs {
            for (idx, (fname, _)) in s.fields.iter().enumerate() {
                if fname == member {
                    return Ok(idx as i32);
                }
            }
        }
        Ok(0)
    }

    pub fn read_cstring(&self, ptr: &Pointer, span: Span) -> String {
        let mut s = String::new();
        let mut offset = ptr.offset;
        while let Ok(v) = self.memory.read(&Pointer::new(ptr.block_id, offset), span) {
            let ch = match v {
                Value::Char(c) => c,
                Value::String(str) => return str,
                Value::Int(i) => (i as u8) as char,
                _ => '\0',
            };
            if ch == '\0' { break; }
            s.push(ch);
            offset += 1;
        }
        s
    }

    fn resolve_printf_args(&self, arg_vals: &mut [Value], span: Span) {
        if arg_vals.len() < 2 { return; }
        let fmt = match arg_vals[0] {
            Value::String(ref s) => s.clone(),
            _ => return,
        };
        let mut arg_idx = 1;
        let mut chars = fmt.chars().peekable();
        while let Some(ch) = chars.next() {
            if ch == '%' {
                if chars.peek() == Some(&'%') {
                    chars.next();
                    continue;
                }
                while let Some(&c) = chars.peek() {
                    if c.is_ascii_digit() || c == '.' || c == '-' || c == '+' || c == 'l' {
                        chars.next();
                    } else {
                        break;
                    }
                }
                let spec = chars.next().unwrap_or('%');
                if spec == 's' && arg_idx < arg_vals.len() {
                    if let Value::Pointer(ref p) = arg_vals[arg_idx] {
                        let s = self.read_cstring(p, span);
                        arg_vals[arg_idx] = Value::String(s);
                    }
                }
                arg_idx += 1;
            }
        }
    }

    pub fn execute_user_function(
        &mut self,
        target_func: &Function,
        callee: &str,
        args: &[Expr],
        span: Span,
    ) -> Result<Value, Diagnostic> {
        if self.call_stack.len() >= self.max_recursion_depth {
            return Err(Diagnostic::error(
                format!(
                    "运行时错误：递归调用深度超限（已达到上限 {} 层）！请检查递归终止条件 (Base Case) 是否缺失。",
                    self.max_recursion_depth
                ),
                span,
            ));
        }

        let mut new_locals = HashMap::new();
        let mut allocated_blocks = Vec::new();

        for (i, param) in target_func.params.iter().enumerate() {
            if i >= args.len() {
                return Err(Diagnostic::error(
                    format!("函数 '{}' 调用实参不足，期望 {} 个，实际提供 {} 个", callee, target_func.params.len(), args.len()),
                    span,
                ));
            }

            match &param.param_type {
                Type::Reference(inner) => {
                    let mut arg_ptr = self.evaluate_lvalue(&args[i])?;
                    if matches!(inner.as_ref(), Type::Struct(_)) && !self.memory.is_struct(arg_ptr.block_id) {
                        if let Ok(Value::Pointer(ref p)) = self.memory.read(&arg_ptr, span) {
                            if self.memory.is_struct(p.block_id) {
                                arg_ptr = p.clone();
                            }
                        }
                    } else if Self::is_container_type(inner) {
                        arg_ptr = self.unwrap_container_ptr(arg_ptr, span)?;
                    }
                    new_locals.insert(param.name.clone(), arg_ptr);
                }
                Type::Struct(sname) => {
                    let val = self.evaluate_expr(&args[i])?;
                    let elems = match &val {
                        Value::Pointer(p) if self.memory.is_struct(p.block_id) => {
                            self.memory.get_block_elements(p.block_id).unwrap_or_default()
                        }
                        Value::Array(items) => items.clone(),
                        _ => vec![val],
                    };
                    let block_id = self.memory.allocate_struct(elems, &param.name, false, Some(sname.clone()));
                    allocated_blocks.push(block_id);
                    new_locals.insert(param.name.clone(), Pointer::new(block_id, 0));
                }
                Type::Vector(inner) => {
                    let val = self.evaluate_expr(&args[i])?;
                    let id = self.allocate_vector_block(&param.name, inner, &val);
                    allocated_blocks.push(id);
                    new_locals.insert(param.name.clone(), Pointer::new(id, 0));
                }
                _ => {
                    let val = self.evaluate_expr(&args[i])?;
                    let block_id = self.memory.allocate(1, val, &param.name);
                    allocated_blocks.push(block_id);
                    new_locals.insert(
                        param.name.clone(),
                        Pointer::new(block_id, 0),
                    );
                }
            }
        }

        let frame = CallFrame {
            function_name: callee.to_string(),
            locals: new_locals,
            allocated_blocks: allocated_blocks.clone(),
            struct_field_names: Vec::new(),
            current_line: target_func.span.start_line,
        };
        self.call_stack.push(frame);

        let mut return_val = Value::Void;
        if let Some(ref body) = target_func.body {
            for stmt in body {
                match self.execute_stmt(stmt)? {
                    ControlFlow::Return(v) => {
                        return_val = v;
                        break;
                    }
                    ControlFlow::Break | ControlFlow::Continue => {
                        return Err(Diagnostic::error("break/continue 只能出现在循环语句内部", stmt.span()));
                    }
                    ControlFlow::None => {}
                }
            }
        }

        if let Some(popped) = self.call_stack.pop() {
            return_val = self.materialize_return_value(return_val, &popped.allocated_blocks);
            for block_id in popped.allocated_blocks {
                self.memory.free(block_id);
            }
        }

        Ok(return_val)
    }

    pub fn call_function(&mut self, callee: &str, args: &[Expr], span: Span) -> Result<Value, Diagnostic> {
        // 内置函数拦截：printf
        if callee == "printf" {
            let mut arg_vals = Vec::new();
            for a in args {
                arg_vals.push(self.evaluate_expr(a)?);
            }
            self.resolve_printf_args(&mut arg_vals, span);
            return self.builtins.execute_printf(&arg_vals, span);
        }

        // 内置函数拦截：scanf
        if callee == "scanf" {
            let mut arg_vals = Vec::new();
            for (i, a) in args.iter().enumerate() {
                if i == 0 {
                    arg_vals.push(self.evaluate_expr(a)?);
                } else {
                    // scanf 参数必须是取地址
                    if let Expr::Unary { op: UnaryOp::AddrOf, operand, .. } = a {
                        let ptr = self.evaluate_lvalue(operand)?;
                        arg_vals.push(Value::Pointer(ptr));
                    } else {
                        let val = self.evaluate_expr(a)?;
                        arg_vals.push(val);
                    }
                }
            }

            if arg_vals.is_empty() {
                return Err(Diagnostic::error("scanf 至少需要 1 个格式化字符串参数", span));
            }

            let fmt_str = match &arg_vals[0] {
                Value::String(s) => s.clone(),
                _ => return Err(Diagnostic::error("scanf 第一个参数必须为字符串", span)),
            };

            for (i, arg) in arg_vals[1..].iter().enumerate() {
                if !matches!(arg, Value::Pointer(_)) {
                    return Err(Diagnostic::error(
                        format!(
                            "scanf 第 {} 个参数必须是指针（变量地址），你是否漏写了取地址符 '&'？",
                            i + 2
                        ),
                        span,
                    ));
                }
            }

            let mut arg_idx = 1;
            let mut chars = fmt_str.chars().peekable();
            let mut read_count = 0;

            while let Some(ch) = chars.next() {
                if ch.is_whitespace() {
                    continue;
                }

                if ch == '%' {
                    while let Some(&next_c) = chars.peek() {
                        if next_c == 'l' || next_c == 'h' {
                            chars.next();
                        } else {
                            break;
                        }
                    }

                    let spec = chars.next().unwrap_or('%');
                    if arg_idx >= arg_vals.len() {
                        break;
                    }

                    let ptr = match &arg_vals[arg_idx] {
                        Value::Pointer(p) => p.clone(),
                        _ => unreachable!(),
                    };
                    arg_idx += 1;

                    // 确保有 token，如果 stdin 为空则向宿主请求输入
                    self.ensure_stdin_token();

                    if let Some(token) = self.builtins.read_next_token() {
                        let val = match spec {
                            'd' | 'i' => Value::Int(token.parse::<i32>().unwrap_or(0)),
                            'l' => Value::LongLong(token.parse::<i64>().unwrap_or(0)),
                            'f' => Value::Float(token.parse::<f32>().unwrap_or(0.0)),
                            'e' | 'g' => Value::Double(token.parse::<f64>().unwrap_or(0.0)),
                            's' => Value::String(token),
                            'c' => Value::Char(token.chars().next().unwrap_or(' ')),
                            _ => Value::Int(0),
                        };
                        self.memory.write(&ptr, val, span)?;
                        read_count += 1;
                    } else {
                        #[cfg(feature = "step-trace")]
                        if self.recording_mode
                            && !self.in_cond_context
                            && self.trace_eof_policy == trace::EofPolicy::Pause
                        {
                            self.trace_needs_input = true;
                            break;
                        }
                    }
                }
            }

            return Ok(Value::Int(read_count));
        }

        // 在结构体成员函数内部直接调用同结构体其他成员函数时，优先匹配当前对象的成员方法
        if let Some(this_slot) = self.call_stack.last().and_then(|f| f.locals.get("this").cloned()) {
            if let Ok(Value::Pointer(self_ptr)) = self.memory.read(&this_slot, span) {
                if let Some(sname) = self.memory.get_struct_name(self_ptr.block_id).map(|s| s.to_string()) {
                    if self.find_struct_method(&sname, callee, args.len()).is_some() {
                        return self.execute_struct_method_expr_args(
                            &sname,
                            &Value::Pointer(self_ptr),
                            callee,
                            args,
                            None,
                            span,
                        );
                    }
                }
            }
        }

        // 优先检查用户自定义函数，防止内置函数污染用户符号（如 void clear(), int left(), int right()）
        if let Some(target_func) = self.find_function_with_args(callee, args.len()).cloned() {
            return self.execute_user_function(&target_func, callee, args, span);
        }

        // 检查模板函数 template<typename T> ...
        if let Some(tmpl) = self.program.template_functions.iter().find(|t| t.name == callee).cloned() {
            let p_name = tmpl.template_params.first().cloned().unwrap_or_else(|| "T".to_string());
            let deduced_type = if !args.is_empty() {
                let val = self.evaluate_expr(&args[0])?;
                match val {
                    Value::Int(_) => Type::Int,
                    Value::LongLong(_) => Type::LongLong,
                    Value::Float(_) => Type::Float,
                    Value::Double(_) => Type::Double,
                    Value::Char(_) => Type::Char,
                    Value::Bool(_) => Type::Bool,
                    Value::String(_) => Type::String,
                    Value::Pointer(_) => Type::Pointer(Box::new(Type::Void)),
                    _ => Type::Int,
                }
            } else {
                Type::Int
            };

            fn replace_type_in_t(t: &mut Type, p_name: &str, concrete: &Type) {
                match t {
                    Type::TemplateParam(n) if n == p_name => {
                        *t = concrete.clone();
                    }
                    Type::Struct(n) if n == p_name => {
                        *t = concrete.clone();
                    }
                    Type::Pointer(inner) => replace_type_in_t(inner, p_name, concrete),
                    Type::Array(inner, _) => replace_type_in_t(inner, p_name, concrete),
                    Type::Reference(inner) => replace_type_in_t(inner, p_name, concrete),
                    Type::Vector(inner) | Type::Stack(inner) | Type::Queue(inner) | Type::PriorityQueue(inner, _) => replace_type_in_t(inner, p_name, concrete),
                    Type::Pair(first, second) => {
                        replace_type_in_t(first, p_name, concrete);
                        replace_type_in_t(second, p_name, concrete);
                    }
                    Type::Map(k, v) | Type::UnorderedMap(k, v) => {
                        replace_type_in_t(k, p_name, concrete);
                        replace_type_in_t(v, p_name, concrete);
                    }
                    _ => {}
                }
            }

            fn replace_type_in_stmts(stmts: &mut [Stmt], p_name: &str, concrete: &Type) {
                for s in stmts {
                    match s {
                        Stmt::VarDecls(decls) => {
                            for d in decls {
                                replace_type_in_t(&mut d.var_type, p_name, concrete);
                            }
                        }
                        Stmt::Block(inner, _) => replace_type_in_stmts(inner, p_name, concrete),
                        Stmt::If { then_branch, else_branch, .. } => {
                            replace_type_in_stmt_box(then_branch, p_name, concrete);
                            if let Some(ref mut eb) = else_branch {
                                replace_type_in_stmt_box(eb, p_name, concrete);
                            }
                        }
                        Stmt::While { body, .. } | Stmt::DoWhile { body, .. } => {
                            replace_type_in_stmt_box(body, p_name, concrete);
                        }
                        Stmt::For { init, body, .. } => {
                            if let Some(ref mut is) = init {
                                replace_type_in_stmt_box(is, p_name, concrete);
                            }
                            replace_type_in_stmt_box(body, p_name, concrete);
                        }
                        Stmt::RangeFor { var_type, body, .. } => {
                            replace_type_in_t(var_type, p_name, concrete);
                            replace_type_in_stmt_box(body, p_name, concrete);
                        }
                        _ => {}
                    }
                }
            }

            fn replace_type_in_stmt_box(stmt_box: &mut Box<Stmt>, p_name: &str, concrete: &Type) {
                match stmt_box.as_mut() {
                    Stmt::VarDecls(decls) => {
                        for d in decls {
                            replace_type_in_t(&mut d.var_type, p_name, concrete);
                        }
                    }
                    Stmt::Block(inner, _) => replace_type_in_stmts(inner, p_name, concrete),
                    Stmt::If { then_branch, else_branch, .. } => {
                        replace_type_in_stmt_box(then_branch, p_name, concrete);
                        if let Some(ref mut eb) = else_branch {
                            replace_type_in_stmt_box(eb, p_name, concrete);
                        }
                    }
                    Stmt::While { body, .. } | Stmt::DoWhile { body, .. } => {
                        replace_type_in_stmt_box(body, p_name, concrete);
                    }
                    Stmt::For { init, body, .. } => {
                        if let Some(ref mut is) = init {
                            replace_type_in_stmt_box(is, p_name, concrete);
                        }
                        replace_type_in_stmt_box(body, p_name, concrete);
                    }
                    Stmt::RangeFor { var_type, body, .. } => {
                        replace_type_in_t(var_type, p_name, concrete);
                        replace_type_in_stmt_box(body, p_name, concrete);
                    }
                    _ => {}
                }
            }

            let mut specialized_func = Function {
                name: tmpl.name.clone(),
                return_type: tmpl.return_type.clone(),
                params: tmpl.params.clone(),
                body: tmpl.body.clone(),
                span: tmpl.span,
            };

            replace_type_in_t(&mut specialized_func.return_type, &p_name, &deduced_type);
            for p in &mut specialized_func.params {
                replace_type_in_t(&mut p.param_type, &p_name, &deduced_type);
            }
            if let Some(ref mut body) = specialized_func.body {
                replace_type_in_stmts(body.as_mut_slice(), &p_name, &deduced_type);
            }

            return self.execute_user_function(&specialized_func, callee, args, span);
        }

        // 通用宿主系统调用扩展通道 (Host Syscall)
        if (callee == "__host_syscall" || callee == "host_syscall" || callee == "syscall" || callee == "host_call") && !args.is_empty() {
            let action = match self.evaluate_expr(&args[0])? {
                Value::String(s) => s,
                v => v.format_for_stdout(),
            };
            let mut params = Vec::new();
            let mut payload = String::new();
            for arg in &args[1..] {
                match self.evaluate_expr(arg)? {
                    Value::String(s) => {
                        payload = s;
                    }
                    v => {
                        params.push(v.to_f64());
                    }
                }
            }
            let cmd = DrawCommand::HostSyscall {
                action,
                params,
                payload,
            };
            self.builtins.telemetry.record_command(&cmd);
            self.builtins.draw_commands.push(cmd);
            return Ok(Value::Void);
        }

        if self.effective_mode == EngineMode::Creative && self.extension.is_some() {
            let mut eval_args = Vec::with_capacity(args.len());
            for a in args {
                eval_args.push(self.evaluate_expr(a)?);
            }
            let mut ext = self.extension.take().unwrap();
            let res = ext.try_call_global(self, callee, &eval_args, span);
            self.extension = Some(ext);
            if let Some(val) = res? {
                return Ok(val);
            }
        }

        if callee == "clock" {
            return Ok(Value::Int(self.step_counter as i32));
        }

        if callee == "getHour" {
            #[cfg(target_arch = "wasm32")]
            {
                let date = js_sys::Date::new_0();
                return Ok(Value::Int(date.get_hours() as i32));
            }
            #[cfg(not(target_arch = "wasm32"))]
            {
                let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs() + 8 * 3600;
                return Ok(Value::Int(((secs / 3600) % 24) as i32));
            }
        }

        if callee == "getMinute" {
            #[cfg(target_arch = "wasm32")]
            {
                let date = js_sys::Date::new_0();
                return Ok(Value::Int(date.get_minutes() as i32));
            }
            #[cfg(not(target_arch = "wasm32"))]
            {
                let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
                return Ok(Value::Int(((secs / 60) % 60) as i32));
            }
        }

        if callee == "getSecond" {
            #[cfg(target_arch = "wasm32")]
            {
                let date = js_sys::Date::new_0();
                return Ok(Value::Int(date.get_seconds() as i32));
            }
            #[cfg(not(target_arch = "wasm32"))]
            {
                let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
                return Ok(Value::Int((secs % 60) as i32));
            }
        }

        if callee == "max" && args.len() >= 2 {
            let a = self.evaluate_expr(&args[0])?;
            let b = self.evaluate_expr(&args[1])?;
            return if a.to_f64() >= b.to_f64() { Ok(a) } else { Ok(b) };
        }

        if callee == "min" && args.len() >= 2 {
            let a = self.evaluate_expr(&args[0])?;
            let b = self.evaluate_expr(&args[1])?;
            return if a.to_f64() <= b.to_f64() { Ok(a) } else { Ok(b) };
        }

        if callee == "abs" && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?;
            return if v.to_f64() < 0.0 {
                if matches!(v, Value::Double(_) | Value::Float(_)) {
                    Ok(Value::Double(-v.to_f64()))
                } else {
                    Ok(Value::Int(-v.to_i64() as i32))
                }
            } else {
                Ok(v)
            };
        }

        if callee == "sqrt" && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?.to_f64();
            return Ok(Value::Double(v.sqrt()));
        }

        if callee == "pow" && args.len() >= 2 {
            let a = self.evaluate_expr(&args[0])?.to_f64();
            let b = self.evaluate_expr(&args[1])?.to_f64();
            return Ok(Value::Double(a.powf(b)));
        }

        if (callee == "sin" || callee == "std::sin") && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?.to_f64();
            return Ok(Value::Double(v.sin()));
        }

        if (callee == "cos" || callee == "std::cos") && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?.to_f64();
            return Ok(Value::Double(v.cos()));
        }

        if (callee == "tan" || callee == "std::tan") && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?.to_f64();
            return Ok(Value::Double(v.tan()));
        }

        if (callee == "asin" || callee == "std::asin") && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?.to_f64();
            return Ok(Value::Double(v.asin()));
        }

        if (callee == "acos" || callee == "std::acos") && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?.to_f64();
            return Ok(Value::Double(v.acos()));
        }

        if (callee == "atan" || callee == "std::atan") && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?.to_f64();
            return Ok(Value::Double(v.atan()));
        }

        if (callee == "atan2" || callee == "std::atan2") && args.len() >= 2 {
            let y = self.evaluate_expr(&args[0])?.to_f64();
            let x = self.evaluate_expr(&args[1])?.to_f64();
            return Ok(Value::Double(y.atan2(x)));
        }

        if (callee == "fabs" || callee == "std::fabs") && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?.to_f64();
            return Ok(Value::Double(v.abs()));
        }

        if (callee == "floor" || callee == "std::floor") && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?.to_f64();
            return Ok(Value::Double(v.floor()));
        }

        if (callee == "ceil" || callee == "std::ceil") && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?.to_f64();
            return Ok(Value::Double(v.ceil()));
        }

        if (callee == "round" || callee == "std::round") && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?.to_f64();
            return Ok(Value::Double(v.round()));
        }

        if (callee == "strlen" || callee == "std::strlen") && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?;
            let len = match v {
                Value::String(s) => s.len() as i32,
                Value::Pointer(ptr) => self.read_cstring(&ptr, span).len() as i32,
                _ => 0,
            };
            return Ok(Value::Int(len));
        }

        if (callee == "to_string" || callee == "std::to_string" || callee == "d2s") && !args.is_empty() {
            let v = self.evaluate_expr(&args[0])?;
            return Ok(Value::String(v.format_for_stdout()));
        }

        if (callee == "setprecision" || callee == "std::setprecision") && !args.is_empty() {
            let p = self.evaluate_expr(&args[0])?.to_i64().max(0) as usize;
            return Ok(Value::Manipulator(StreamManipulator::SetPrecision(p)));
        }

        if (callee == "setw" || callee == "std::setw") && !args.is_empty() {
            let w = self.evaluate_expr(&args[0])?.to_i64().max(0) as usize;
            return Ok(Value::Manipulator(StreamManipulator::SetW(w)));
        }

        if (callee == "setfill" || callee == "std::setfill") && !args.is_empty() {
            let ch = self.evaluate_expr(&args[0])?.to_char();
            return Ok(Value::Manipulator(StreamManipulator::SetFill(ch)));
        }

        if (callee == "setbase" || callee == "std::setbase") && !args.is_empty() {
            let b = self.evaluate_expr(&args[0])?.to_i64() as u32;
            return Ok(Value::Manipulator(StreamManipulator::SetBase(b)));
        }

        if callee == "sync_with_stdio" || callee == "std::sync_with_stdio" || callee == "ios::sync_with_stdio" || callee == "ios_base::sync_with_stdio" {
            return Ok(Value::Bool(true));
        }

        if callee == "rand" {
            let r = self.next_rand();
            if args.len() >= 2 {
                let a = self.evaluate_expr(&args[0])?.to_i64();
                let b = self.evaluate_expr(&args[1])?.to_i64();
                let min = a.min(b);
                let max = a.max(b);
                let range = (max - min + 1).max(1);
                let res = min + (r as i64).abs() % range;
                return Ok(Value::Int(res as i32));
            }
            return Ok(Value::Int(r));
        }

        if callee == "srand" {
            let seed = if !args.is_empty() {
                self.evaluate_expr(&args[0])?.to_i64() as u64
            } else {
                1
            };
            self.rng_state = seed;
            return Ok(Value::Void);
        }

        if callee == "swap" && args.len() >= 2 {
            let p1 = self.evaluate_lvalue(&args[0])?;
            let p2 = self.evaluate_lvalue(&args[1])?;
            let v1 = self.memory.read(&p1, span)?;
            let v2 = self.memory.read(&p2, span)?;
            self.memory.write(&p1, v2, span)?;
            self.memory.write(&p2, v1, span)?;
            return Ok(Value::Void);
        }

        if callee == "sort" && args.len() >= 2 {
            let start_val = self.evaluate_expr(&args[0])?;
            let end_val = self.evaluate_expr(&args[1])?;
            let (p1, p2) = match (start_val, end_val) {
                (Value::Pointer(p1), Value::Pointer(p2)) => (p1, p2),
                _ => return Err(Diagnostic::error("sort 参数必须是指针范围（例如 sort(a, a + n)）", span)),
            };

            if p1.block_id != p2.block_id {
                return Err(Diagnostic::error("sort 范围首尾指针必须指向同一数组", span));
            }

            let block_id = p1.block_id;
            let start = p1.offset.max(0) as usize;
            let end = p2.offset.max(0) as usize;

            if start < end {
                let block_len = self.memory.get_block_len(block_id);
                if end > block_len {
                    return Err(Diagnostic::error(
                        format!("sort 范围超出数组边界（数组长度为 {}，结束位置为 {}）", block_len, end),
                        span,
                    ));
                }

                let mut items = Vec::new();
                for i in start..end {
                    let ptr = Pointer::new(block_id, i as i32);
                    items.push(self.memory.read(&ptr, span)?);
                }

                let cmp_func_name = match args.get(2) {
                    Some(Expr::Variable(name, _)) => Some(name.clone()),
                    _ => None,
                };

                if let Some(ref cmp_name) = cmp_func_name {
                    self.sort_with_cmp_mode(&mut items, SortCmp::Func(cmp_name), span)?;
                } else {
                    let struct_name = self
                        .memory
                        .get_elem_struct_name(block_id)
                        .map(|s| s.to_string())
                        .or_else(|| match items.first() {
                            Some(Value::Pointer(p)) if self.memory.is_struct(p.block_id) => {
                                self.memory.get_struct_name(p.block_id).map(|s| s.to_string())
                            }
                            _ => None,
                        });
                    if let Some(ref sname) = struct_name {
                        if self.find_struct_method(sname, "operator<", 1).is_some() {
                            self.sort_with_cmp_mode(&mut items, SortCmp::StructLt(sname), span)?;
                        } else {
                            items.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
                        }
                    } else {
                        items.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
                    }
                }

                for (idx, val) in items.into_iter().enumerate() {
                    let ptr = Pointer::new(block_id, (start + idx) as i32);
                    self.memory.write(&ptr, val, span)?;
                }
            }
            return Ok(Value::Void);
        }

        if callee == "reverse" && args.len() >= 2 {
            let start_val = self.evaluate_expr(&args[0])?;
            let end_val = self.evaluate_expr(&args[1])?;
            if let (Value::Pointer(p1), Value::Pointer(p2)) = (start_val, end_val) {
                if p1.block_id == p2.block_id {
                    let block_id = p1.block_id;
                    let start = p1.offset.max(0) as usize;
                    let end = p2.offset.max(0) as usize;
                    if start < end {
                        let mut items = Vec::new();
                        for i in start..end {
                            let ptr = Pointer::new(block_id, i as i32);
                            items.push(self.memory.read(&ptr, span)?);
                        }
                        items.reverse();
                        for (idx, val) in items.into_iter().enumerate() {
                            let ptr = Pointer::new(block_id, (start + idx) as i32);
                            self.memory.write(&ptr, val, span)?;
                        }
                    }
                }
            }
            return Ok(Value::Void);
        }

        if callee == "fill" && args.len() >= 3 {
            let start_val = self.evaluate_expr(&args[0])?;
            let end_val = self.evaluate_expr(&args[1])?;
            let fill_val = self.evaluate_expr(&args[2])?;
            if let (Value::Pointer(p1), Value::Pointer(p2)) = (start_val, end_val) {
                if p1.block_id != 0 && p1.block_id == p2.block_id && p1.offset >= 0 && p2.offset >= 0 {
                    let block_id = p1.block_id;
                    let start = p1.offset as usize;
                    let end = p2.offset as usize;
                    if start < end {
                        let block_len = self.memory.get_block_len(block_id);
                        if end > block_len {
                            return Err(Diagnostic::error(
                                format!("fill 范围超出容器边界（长度为 {}，结束位置为 {}）", block_len, end),
                                span,
                            ));
                        }
                        if self.memory.owns_child_blocks(block_id) {
                            if let Some(elem_type) = self.memory.get_elem_type(block_id) {
                                let tmpl = self.snapshot_value_for_template(&fill_val, &elem_type);
                                for i in start..end {
                                    let ptr = Pointer::new(block_id, i as i32);
                                    if let Ok(Value::Pointer(old_p)) = self.memory.read(&ptr, span) {
                                        if old_p.block_id != 0 {
                                            self.memory.free(old_p.block_id);
                                        }
                                    }
                                    let new_elem = self.allocate_owned_elem(
                                        &elem_type,
                                        Some(&tmpl),
                                        format!("vec[{}]", i),
                                    );
                                    self.memory.write(&ptr, new_elem, span)?;
                                }
                                return Ok(Value::Void);
                            }
                        }
                        for i in start..end {
                            let ptr = Pointer::new(block_id, i as i32);
                            let cur_slot = self.memory.read(&ptr, span).unwrap_or(Value::Int(0));
                            let write_val = self.cast_to_slot_type(&cur_slot, fill_val.clone());
                            self.memory.write(&ptr, write_val, span)?;
                        }
                    }
                }
            }
            return Ok(Value::Void);
        }

        if callee == "iota" && args.len() >= 3 {
            let start_val = self.evaluate_expr(&args[0])?;
            let end_val = self.evaluate_expr(&args[1])?;
            let mut cur_val = self.evaluate_expr(&args[2])?;
            let (p1, p2) = match (start_val, end_val) {
                (Value::Pointer(p1), Value::Pointer(p2)) => (p1, p2),
                _ => return Err(Diagnostic::error("iota 参数必须是指针范围（例如 iota(a.begin(), a.end(), 0)）", span)),
            };
            if p1.block_id == 0 || p1.block_id != p2.block_id {
                return Err(Diagnostic::error("iota 范围首尾指针必须指向同一容器或数组", span));
            }
            if p1.offset < 0 || p2.offset < 0 {
                return Err(Diagnostic::error("iota 指针偏移量不能为负数", span));
            }
            let block_id = p1.block_id;
            let start = p1.offset as usize;
            let end = p2.offset as usize;
            if start < end {
                let block_len = self.memory.get_block_len(block_id);
                if end > block_len {
                    return Err(Diagnostic::error(
                        format!("iota 范围超出容器边界（长度为 {}，结束位置为 {}）", block_len, end),
                        span,
                    ));
                }
                for i in start..end {
                    let ptr = Pointer::new(block_id, i as i32);
                    let cur_slot = self.memory.read(&ptr, span).unwrap_or(Value::Int(0));
                    let write_val = self.cast_to_slot_type(&cur_slot, cur_val.clone());
                    self.memory.write(&ptr, write_val, span)?;
                    cur_val = match cur_val {
                        Value::Int(v) => Value::Int(v.wrapping_add(1)),
                        Value::UInt(v) => Value::UInt(v.wrapping_add(1)),
                        Value::LongLong(v) => Value::LongLong(v.wrapping_add(1)),
                        Value::ULongLong(v) => Value::ULongLong(v.wrapping_add(1)),
                        Value::Char(c) => Value::Char(((c as u8).wrapping_add(1)) as char),
                        Value::Float(v) => Value::Float(v + 1.0),
                        Value::Double(v) => Value::Double(v + 1.0),
                        other => Value::Int((other.to_i64() + 1) as i32),
                    };
                }
            }
            return Ok(Value::Void);
        }

        if callee == "lower_bound" && args.len() >= 3 {
            let start_val = self.evaluate_expr(&args[0])?;
            let end_val = self.evaluate_expr(&args[1])?;
            let target_val = self.evaluate_expr(&args[2])?;
            if let (Value::Pointer(p1), Value::Pointer(p2)) = (start_val, end_val) {
                if p1.block_id == p2.block_id {
                    let block_id = p1.block_id;
                    let start = p1.offset.max(0) as usize;
                    let end = p2.offset.max(0) as usize;
                    let mut low = start;
                    let mut high = end;
                    while low < high {
                        let mid = low + (high - low) / 2;
                        let mid_val = self.memory.read(&Pointer::new(block_id, mid as i32), span)?;
                        if mid_val.partial_cmp(&target_val).unwrap_or(std::cmp::Ordering::Equal) == std::cmp::Ordering::Less {
                            low = mid + 1;
                        } else {
                            high = mid;
                        }
                    }
                    return Ok(Value::Pointer(Pointer::new(block_id, low as i32)));
                }
            }
            return Err(Diagnostic::error("lower_bound 参数必须是指针范围与查找值", span));
        }

        if callee == "upper_bound" && args.len() >= 3 {
            let start_val = self.evaluate_expr(&args[0])?;
            let end_val = self.evaluate_expr(&args[1])?;
            let target_val = self.evaluate_expr(&args[2])?;
            if let (Value::Pointer(p1), Value::Pointer(p2)) = (start_val, end_val) {
                if p1.block_id == p2.block_id {
                    let block_id = p1.block_id;
                    let start = p1.offset.max(0) as usize;
                    let end = p2.offset.max(0) as usize;
                    let mut low = start;
                    let mut high = end;
                    while low < high {
                        let mid = low + (high - low) / 2;
                        let mid_val = self.memory.read(&Pointer::new(block_id, mid as i32), span)?;
                        if mid_val.partial_cmp(&target_val).unwrap_or(std::cmp::Ordering::Equal) != std::cmp::Ordering::Greater {
                            low = mid + 1;
                        } else {
                            high = mid;
                        }
                    }
                    return Ok(Value::Pointer(Pointer::new(block_id, low as i32)));
                }
            }
            return Err(Diagnostic::error("upper_bound 参数必须是指针范围与查找值", span));
        }

        if callee == "unique" && args.len() >= 2 {
            let start_val = self.evaluate_expr(&args[0])?;
            let end_val = self.evaluate_expr(&args[1])?;
            if let (Value::Pointer(p1), Value::Pointer(p2)) = (start_val, end_val) {
                if p1.block_id == p2.block_id {
                    let block_id = p1.block_id;
                    let start = p1.offset.max(0) as usize;
                    let end = p2.offset.max(0) as usize;
                    if start < end {
                        let mut items = Vec::new();
                        for i in start..end {
                            let ptr = Pointer::new(block_id, i as i32);
                            items.push(self.memory.read(&ptr, span)?);
                        }
                        items.dedup_by(|a, b| a == b);
                        let new_len = items.len();
                        for (idx, val) in items.into_iter().enumerate() {
                            let ptr = Pointer::new(block_id, (start + idx) as i32);
                            self.memory.write(&ptr, val, span)?;
                        }
                        return Ok(Value::Pointer(Pointer::new(block_id, (start + new_len) as i32)));
                    }
                    return Ok(Value::Pointer(p1));
                }
            }
            return Err(Diagnostic::error("unique 参数必须是指针范围", span));
        }

        if callee == "next_permutation" && args.len() >= 2 {
            let start_val = self.evaluate_expr(&args[0])?;
            let end_val = self.evaluate_expr(&args[1])?;
            if let (Value::Pointer(p1), Value::Pointer(p2)) = (start_val, end_val) {
                if p1.block_id == p2.block_id {
                    let block_id = p1.block_id;
                    let start = p1.offset.max(0) as usize;
                    let end = p2.offset.max(0) as usize;
                    if start + 1 < end {
                        let mut items = Vec::new();
                        for i in start..end {
                            let ptr = Pointer::new(block_id, i as i32);
                            items.push(self.memory.read(&ptr, span)?);
                        }
                        let mut i = items.len() - 1;
                        while i > 0 && items[i - 1] >= items[i] {
                            i -= 1;
                        }
                        if i == 0 {
                            items.reverse();
                            for (idx, val) in items.into_iter().enumerate() {
                                let ptr = Pointer::new(block_id, (start + idx) as i32);
                                self.memory.write(&ptr, val, span)?;
                            }
                            return Ok(Value::Bool(false));
                        }
                        let mut j = items.len() - 1;
                        while items[j] <= items[i - 1] {
                            j -= 1;
                        }
                        items.swap(i - 1, j);
                        items[i..].reverse();
                        for (idx, val) in items.into_iter().enumerate() {
                            let ptr = Pointer::new(block_id, (start + idx) as i32);
                            self.memory.write(&ptr, val, span)?;
                        }
                        return Ok(Value::Bool(true));
                    }
                    return Ok(Value::Bool(false));
                }
            }
            return Err(Diagnostic::error("next_permutation 参数必须是指针范围", span));
        }

        if callee == "make_pair" && args.len() >= 2 {
            let v1 = self.evaluate_expr(&args[0])?;
            let v2 = self.evaluate_expr(&args[1])?;
            let is_global = self.call_stack.is_empty();
            let block_id = self.memory.allocate(2, Value::Int(0), "pair");
            if !is_global {
                if let Some(frame) = self.call_stack.last_mut() {
                    frame.allocated_blocks.push(block_id);
                }
            }
            let p1 = Pointer::new(block_id, 0);
            let p2 = Pointer::new(block_id, 1);
            self.memory.write(&p1, v1, span)?;
            self.memory.write(&p2, v2, span)?;
            return Ok(Value::Pointer(p1));
        }

        if callee == "memset" && args.len() >= 3 {
            let ptr = match self.evaluate_expr(&args[0])? {
                Value::Pointer(p) => p,
                _ => return Err(Diagnostic::error("memset 第一个参数必须是指针或数组", span)),
            };
            let val = self.evaluate_expr(&args[1])?.to_i64() as i32;
            let byte_size = self.evaluate_expr(&args[2])?.to_i64() as usize;
            let elem_val = if val == 0 {
                Value::Int(0)
            } else if val == -1 || val == 255 {
                Value::Int(-1)
            } else if val == 0x3f {
                Value::Int(0x3f3f3f3f)
            } else {
                Value::Int(val)
            };
            let count = if byte_size >= 4 { byte_size / 4 } else { byte_size };
            for i in 0..count {
                let cur_p = Pointer::new(ptr.block_id, ptr.offset + (i as i32));
                if let Ok(_) = self.memory.read(&cur_p, span) {
                    let _ = self.memory.write(&cur_p, elem_val.clone(), span);
                }
            }
            return Ok(Value::Pointer(ptr));
        }

        if callee == "freopen" {
            return Ok(Value::Pointer(Pointer::new(0, 0)));
        }

        if callee == "getline" && args.len() >= 2 {
            let s_ptr = self.evaluate_lvalue(&args[1])?;
            match self.builtins.read_line() {
                Some(line) => {
                    self.memory.write(&s_ptr, Value::String(line), span)?;
                    return Ok(Value::String("cin".to_string()));
                }
                None => {
                    #[cfg(feature = "step-trace")]
                    if self.recording_mode
                        && !self.in_cond_context
                        && self.trace_eof_policy == trace::EofPolicy::Pause
                    {
                        self.trace_needs_input = true;
                        return Ok(Value::String(String::new()));
                    }
                    self.memory.write(&s_ptr, Value::String(String::new()), span)?;
                    return Ok(Value::String("cin".to_string()));
                }
            }
        }

        if callee == "isdigit" && !args.is_empty() {
            let c = self.evaluate_expr(&args[0])?.to_char();
            return Ok(Value::Int(if c.is_ascii_digit() { 1 } else { 0 }));
        }
        if callee == "isalpha" && !args.is_empty() {
            let c = self.evaluate_expr(&args[0])?.to_char();
            return Ok(Value::Int(if c.is_ascii_alphabetic() { 1 } else { 0 }));
        }
        if callee == "isalnum" && !args.is_empty() {
            let c = self.evaluate_expr(&args[0])?.to_char();
            return Ok(Value::Int(if c.is_ascii_alphanumeric() { 1 } else { 0 }));
        }
        if callee == "islower" && !args.is_empty() {
            let c = self.evaluate_expr(&args[0])?.to_char();
            return Ok(Value::Int(if c.is_ascii_lowercase() { 1 } else { 0 }));
        }
        if callee == "isupper" && !args.is_empty() {
            let c = self.evaluate_expr(&args[0])?.to_char();
            return Ok(Value::Int(if c.is_ascii_uppercase() { 1 } else { 0 }));
        }
        if callee == "isspace" && !args.is_empty() {
            let c = self.evaluate_expr(&args[0])?.to_char();
            return Ok(Value::Int(if c.is_ascii_whitespace() { 1 } else { 0 }));
        }
        if callee == "tolower" && !args.is_empty() {
            let c = self.evaluate_expr(&args[0])?.to_char();
            return Ok(Value::Char(c.to_ascii_lowercase()));
        }
        if callee == "toupper" && !args.is_empty() {
            let c = self.evaluate_expr(&args[0])?.to_char();
            return Ok(Value::Char(c.to_ascii_uppercase()));
        }

        if callee == "strcmp" && args.len() >= 2 {
            let v1 = self.evaluate_expr(&args[0])?;
            let v2 = self.evaluate_expr(&args[1])?;
            let s1 = match v1 {
                Value::String(s) => s,
                Value::Pointer(p) => self.read_cstring(&p, span),
                v => v.format_for_stdout(),
            };
            let s2 = match v2 {
                Value::String(s) => s,
                Value::Pointer(p) => self.read_cstring(&p, span),
                v => v.format_for_stdout(),
            };
            return Ok(Value::Int(match s1.cmp(&s2) {
                std::cmp::Ordering::Less => -1,
                std::cmp::Ordering::Equal => 0,
                std::cmp::Ordering::Greater => 1,
            }));
        }
        if callee == "strcpy" && args.len() >= 2 {
            let dest_ptr = match self.evaluate_expr(&args[0])? {
                Value::Pointer(p) => p,
                _ => self.evaluate_lvalue(&args[0])?,
            };
            let v_src = self.evaluate_expr(&args[1])?;
            let src_str = match v_src {
                Value::String(s) => s,
                Value::Pointer(p) => self.read_cstring(&p, span),
                v => v.format_for_stdout(),
            };
            for (i, ch) in src_str.chars().enumerate() {
                let _ = self.memory.write(&Pointer::new(dest_ptr.block_id, dest_ptr.offset + (i as i32)), Value::Char(ch), span);
            }
            let _ = self.memory.write(&Pointer::new(dest_ptr.block_id, dest_ptr.offset + (src_str.len() as i32)), Value::Char('\0'), span);
            return Ok(Value::Pointer(dest_ptr));
        }
        if callee == "strcat" && args.len() >= 2 {
            let dest_ptr = match self.evaluate_expr(&args[0])? {
                Value::Pointer(p) => p,
                _ => self.evaluate_lvalue(&args[0])?,
            };
            let v_src = self.evaluate_expr(&args[1])?;
            let src_str = match v_src {
                Value::String(s) => s,
                Value::Pointer(p) => self.read_cstring(&p, span),
                v => v.format_for_stdout(),
            };
            let mut cur_len = 0;
            while let Ok(v) = self.memory.read(&Pointer::new(dest_ptr.block_id, dest_ptr.offset + cur_len), span) {
                let ch = match v {
                    Value::Char(c) => c,
                    Value::Int(i) => (i as u8) as char,
                    _ => '\0',
                };
                if ch == '\0' { break; }
                cur_len += 1;
            }
            for (i, ch) in src_str.chars().enumerate() {
                let _ = self.memory.write(&Pointer::new(dest_ptr.block_id, dest_ptr.offset + cur_len + (i as i32)), Value::Char(ch), span);
            }
            let _ = self.memory.write(&Pointer::new(dest_ptr.block_id, dest_ptr.offset + cur_len + (src_str.len() as i32)), Value::Char('\0'), span);
            return Ok(Value::Pointer(dest_ptr));
        }
        if callee == "atoi" && !args.is_empty() {
            let val = self.evaluate_expr(&args[0])?;
            let s = match val {
                Value::String(s) => s,
                Value::Pointer(p) => self.read_cstring(&p, span),
                v => v.format_for_stdout(),
            };
            let n: i32 = s.trim().parse().unwrap_or(0);
            return Ok(Value::Int(n));
        }
        if callee == "sprintf" && args.len() >= 2 {
            let dest_ptr = match self.evaluate_expr(&args[0])? {
                Value::Pointer(p) => p,
                _ => self.evaluate_lvalue(&args[0])?,
            };
            let mut arg_vals = Vec::new();
            for a in &args[1..] {
                arg_vals.push(self.evaluate_expr(a)?);
            }
            self.resolve_printf_args(&mut arg_vals, span);
            let formatted = self.builtins.format_printf(&arg_vals, span)?;
            for (i, ch) in formatted.chars().enumerate() {
                let _ = self.memory.write(&Pointer::new(dest_ptr.block_id, dest_ptr.offset + (i as i32)), Value::Char(ch), span);
            }
            let _ = self.memory.write(&Pointer::new(dest_ptr.block_id, dest_ptr.offset + (formatted.len() as i32)), Value::Char('\0'), span);
            return Ok(Value::Int(formatted.len() as i32));
        }
        if callee == "sscanf" && args.len() >= 2 {
            let val = self.evaluate_expr(&args[0])?;
            let src_str = match val {
                Value::String(s) => s,
                Value::Pointer(p) => self.read_cstring(&p, span),
                v => v.format_for_stdout(),
            };
            let tokens: Vec<&str> = src_str.split_whitespace().collect();
            let mut token_idx = 0;
            for a in &args[2..] {
                if token_idx >= tokens.len() { break; }
                let tok = tokens[token_idx];
                token_idx += 1;
                if let Expr::Unary { op: UnaryOp::AddrOf, operand, .. } = a {
                    let ptr = self.evaluate_lvalue(operand)?;
                    if let Ok(v) = tok.parse::<i32>() {
                        let _ = self.memory.write(&ptr, Value::Int(v), span);
                    } else if let Ok(f) = tok.parse::<f64>() {
                        let _ = self.memory.write(&ptr, Value::Double(f), span);
                    } else {
                        let _ = self.memory.write(&ptr, Value::String(tok.to_string()), span);
                    }
                }
            }
            return Ok(Value::Int(token_idx as i32));
        }

        Err(Diagnostic::error(
            format!("'{}' was not declared in this scope", callee),
            span,
        ))
    }

    fn find_function(&self, name: &str) -> Option<&Function> {
        self.program.functions.iter().find(|f| f.name == name)
    }

    fn find_function_with_args(&self, name: &str, arg_count: usize) -> Option<&Function> {
        self.program
            .functions
            .iter()
            .find(|f| f.name == name && f.params.len() == arg_count)
            .or_else(|| self.program.functions.iter().find(|f| f.name == name))
    }

    fn get_array_base_type(mut t: &Type) -> &Type {
        while let Type::Array(inner, _) = t {
            t = inner;
        }
        t
    }

    fn get_base_struct_name(t: &Type) -> Option<&str> {
        match t {
            Type::Struct(name) => Some(name.as_str()),
            Type::Array(inner, _) => Self::get_base_struct_name(inner),
            _ => None,
        }
    }

    fn default_value_for_type(&self, t: &Type) -> Value {
        match t {
            Type::Int => Value::Int(0),
            Type::UInt => Value::UInt(0),
            Type::LongLong => Value::LongLong(0),
            Type::ULongLong => Value::ULongLong(0),
            Type::Float => Value::Float(0.0),
            Type::Double => Value::Double(0.0),
            Type::Char => Value::Char('\0'),
            Type::Bool => Value::Bool(false),
            Type::String => Value::String(String::new()),
            Type::Vector(_) | Type::Stack(_) | Type::Queue(_) | Type::PriorityQueue(_, _) | Type::Pointer(_) => Value::Pointer(Pointer::new(0, 0)),
            Type::Map(_, _) | Type::UnorderedMap(_, _) => Value::Pointer(Pointer::new(0, 0)),
            Type::Array(inner, _) => self.default_value_for_type(inner),
            _ => Value::Int(0),
        }
    }

    pub fn cast_value(&self, val: Value, target_type: &Type) -> Value {
        match target_type {
            Type::Auto => val,
            Type::Int => Value::Int(val.to_i64() as i32),
            Type::UInt => Value::UInt(val.to_i64() as u32),
            Type::LongLong => Value::LongLong(val.to_i64()),
            Type::ULongLong => Value::ULongLong(val.to_i64() as u64),
            Type::Float => Value::Float(val.to_f64() as f32),
            Type::Double => Value::Double(val.to_f64()),
            Type::Char => Value::Char(val.to_char()),
            Type::Bool => Value::Bool(val.is_truthy()),
            Type::String => match val {
                Value::String(s) => Value::String(s),
                _ => Value::String(val.format_for_stdout()),
            },
            Type::Pointer(_) => match val {
                Value::Pointer(p) => Value::Pointer(p),
                _ => Value::Pointer(Pointer::new(0, 0)),
            },
            _ => val,
        }
    }


    pub fn call_function_with_values(
        &mut self,
        callee: &str,
        arg_values: &[Value],
        span: Span,
    ) -> Result<Value, Diagnostic> {
        let target_func = match self.find_function(callee) {
            Some(f) => f.clone(),
            None => {
                return Err(Diagnostic::error(
                    format!("未定义的函数 '{}'", callee),
                    span,
                ));
            }
        };

        if self.call_stack.len() + 1 > self.max_recursion_depth {
            return Err(Diagnostic::error(
                format!("运行时错误：递归调用深度超限（已达到上限 {} 层）", self.max_recursion_depth),
                span,
            ));
        }

        let mut new_locals = HashMap::new();
        let mut allocated_blocks = Vec::new();

        for (i, param) in target_func.params.iter().enumerate() {
            if i >= arg_values.len() {
                break;
            }
            let val = arg_values[i].clone();
            match &param.param_type {
                Type::Reference(inner) => {
                    if let Value::Pointer(mut ptr) = val {
                        if matches!(inner.as_ref(), Type::Struct(_)) && !self.memory.is_struct(ptr.block_id) {
                            if let Ok(Value::Pointer(ref p)) = self.memory.read(&ptr, span) {
                                if self.memory.is_struct(p.block_id) {
                                    ptr = p.clone();
                                }
                            }
                        } else if Self::is_container_type(inner) {
                            ptr = self.unwrap_container_ptr(ptr, span)?;
                        }
                        new_locals.insert(param.name.clone(), ptr);
                    } else if let (Type::Struct(sname), Value::Array(elems)) = (inner.as_ref(), &val) {
                        let block_id = self.memory.allocate_struct(elems.clone(), &param.name, false, Some(sname.clone()));
                        allocated_blocks.push(block_id);
                        new_locals.insert(param.name.clone(), Pointer::new(block_id, 0));
                    } else if let (Type::Vector(elem), Value::Array(_)) = (inner.as_ref(), &val) {
                        let block_id = self.allocate_vector_block(&param.name, elem, &val);
                        allocated_blocks.push(block_id);
                        new_locals.insert(param.name.clone(), Pointer::new(block_id, 0));
                    } else {
                        let block_id = self.memory.allocate(1, val, &param.name);
                        allocated_blocks.push(block_id);
                        new_locals.insert(param.name.clone(), Pointer::new(block_id, 0));
                    }
                }
                Type::Struct(sname) => {
                    let elems = match &val {
                        Value::Pointer(p) if self.memory.is_struct(p.block_id) => {
                            self.memory.get_block_elements(p.block_id).unwrap_or_default()
                        }
                        Value::Array(items) => items.clone(),
                        _ => vec![val],
                    };
                    let block_id = self.memory.allocate_struct(elems, &param.name, false, Some(sname.clone()));
                    allocated_blocks.push(block_id);
                    new_locals.insert(param.name.clone(), Pointer::new(block_id, 0));
                }
                Type::Vector(inner) => {
                    let block_id = self.allocate_vector_block(&param.name, inner, &val);
                    allocated_blocks.push(block_id);
                    new_locals.insert(param.name.clone(), Pointer::new(block_id, 0));
                }
                _ => {
                    let block_id = self.memory.allocate(1, val, &param.name);
                    allocated_blocks.push(block_id);
                    new_locals.insert(
                        param.name.clone(),
                        Pointer::new(block_id, 0),
                    );
                }
            }
        }

        let frame = CallFrame {
            function_name: callee.to_string(),
            locals: new_locals,
            allocated_blocks: allocated_blocks.clone(),
            struct_field_names: Vec::new(),
            current_line: target_func.span.start_line,
        };
        self.call_stack.push(frame);

        let mut return_val = Value::Void;
        if let Some(ref body) = target_func.body {
            for stmt in body {
                match self.execute_stmt(stmt)? {
                    ControlFlow::Return(v) => {
                        return_val = v;
                        break;
                    }
                    ControlFlow::Break | ControlFlow::Continue => {
                        return Err(Diagnostic::error("break/continue 只能出现在循环语句内部", stmt.span()));
                    }
                    ControlFlow::None => {}
                }
            }
        }

        if let Some(popped) = self.call_stack.pop() {
            return_val = self.materialize_return_value(return_val, &popped.allocated_blocks);
            for block_id in popped.allocated_blocks {
                self.memory.free(block_id);
            }
        }

        Ok(return_val)
    }

    fn sort_with_cmp_mode(
        &mut self,
        items: &mut [Value],
        cmp: SortCmp<'_>,
        span: Span,
    ) -> Result<(), Diagnostic> {
        if items.len() <= 1 {
            return Ok(());
        }
        let pivot_idx = items.len() / 2;
        let pivot = items[pivot_idx].clone();
        let mut left = Vec::new();
        let mut middle = Vec::new();
        let mut right = Vec::new();

        for (i, item) in items.iter().enumerate() {
            if i == pivot_idx {
                middle.push(item.clone());
                continue;
            }
            let is_less = self.eval_sort_less(cmp, item, &pivot, span)?;
            if is_less {
                left.push(item.clone());
            } else {
                let is_greater = self.eval_sort_less(cmp, &pivot, item, span)?;
                if is_greater {
                    right.push(item.clone());
                } else {
                    middle.push(item.clone());
                }
            }
        }

        self.sort_with_cmp_mode(&mut left, cmp, span)?;
        self.sort_with_cmp_mode(&mut right, cmp, span)?;

        let mut idx = 0;
        for x in left.into_iter().chain(middle.into_iter()).chain(right.into_iter()) {
            items[idx] = x;
            idx += 1;
        }
        Ok(())
    }

    fn eval_sort_less(
        &mut self,
        cmp: SortCmp<'_>,
        a: &Value,
        b: &Value,
        span: Span,
    ) -> Result<bool, Diagnostic> {
        match cmp {
            SortCmp::Func(cmp_name) => Ok(self
                .call_function_with_values(cmp_name, &[a.clone(), b.clone()], span)?
                .is_truthy()),
            SortCmp::StructLt(sname) => Ok(self
                .execute_struct_method_with_values(sname, a, "operator<", &[b.clone()], None, span)?
                .is_truthy()),
        }
    }

    fn is_current_struct_field_ptr(&self, name: &str, ptr: &Pointer) -> bool {
        if let Some(top) = self.call_stack.last() {
            if top.struct_field_names.iter().any(|f| f == name) {
                if let Some(this_ptr) = top.locals.get("this") {
                    if let Ok(Value::Pointer(self_ptr)) = self.memory.read(this_ptr, Span::default()) {
                        return self_ptr.block_id == ptr.block_id;
                    }
                }
            }
        }
        false
    }

    /// 求值比较运算符的一侧操作数（仅求值一次），并识别其是否为结构体值而非指针变量。
    fn eval_comparison_operand(
        &mut self,
        expr: &Expr,
        span: Span,
    ) -> Result<(Value, Option<String>), Diagnostic> {
        match expr {
            Expr::Unary { op: UnaryOp::AddrOf, .. } => {
                let val = self.evaluate_expr(expr)?;
                Ok((val, None))
            }
            Expr::Variable(name, var_span) => {
                let val = self.evaluate_expr(expr)?;
                let struct_name = if let Value::Pointer(ref p) = val {
                    if p.block_id != 0 && self.memory.is_struct(p.block_id) {
                        if let Ok(var_ptr) = self.resolve_variable(name, *var_span) {
                            if self.memory.is_struct(var_ptr.block_id) {
                                self.memory.get_struct_name(p.block_id).map(|s| s.to_string())
                            } else {
                                None
                            }
                        } else {
                            None
                        }
                    } else {
                        None
                    }
                } else {
                    None
                };
                Ok((val, struct_name))
            }
            Expr::Index { .. } => {
                if let Ok(slot_ptr) = self.evaluate_lvalue(expr) {
                    let dims = self.memory.get_dims(slot_ptr.block_id);
                    if !dims.is_empty() && slot_ptr.dim_index < dims.len() {
                        return Ok((Value::Pointer(slot_ptr), None));
                    }
                    let val = self.memory.read(&slot_ptr, span)?;
                    let struct_name = match &val {
                        Value::Array(_) => self
                            .memory
                            .get_elem_struct_name(slot_ptr.block_id)
                            .map(|s| s.to_string()),
                        Value::Pointer(p) if p.block_id != 0 && self.memory.is_struct(p.block_id) => {
                            self.memory.get_struct_name(p.block_id).map(|s| s.to_string())
                        }
                        _ => None,
                    };
                    return Ok((val, struct_name));
                }
                let val = self.evaluate_expr(expr)?;
                let struct_name = match &val {
                    Value::Pointer(p) if p.block_id != 0 && self.memory.is_struct(p.block_id) => {
                        self.memory.get_struct_name(p.block_id).map(|s| s.to_string())
                    }
                    _ => None,
                };
                Ok((val, struct_name))
            }
            Expr::MethodCall { method, .. } if matches!(method.as_str(), "top" | "front" | "back") => {
                if let Ok(slot_ptr) = self.evaluate_lvalue(expr) {
                    let val = self.memory.read(&slot_ptr, span)?;
                    let struct_name = match &val {
                        Value::Array(_) => self
                            .memory
                            .get_elem_struct_name(slot_ptr.block_id)
                            .map(|s| s.to_string()),
                        Value::Pointer(p) if p.block_id != 0 && self.memory.is_struct(p.block_id) => {
                            self.memory.get_struct_name(p.block_id).map(|s| s.to_string())
                        }
                        _ => None,
                    };
                    return Ok((val, struct_name));
                }
                let val = self.evaluate_expr(expr)?;
                Ok((val, None))
            }
            _ => {
                let val = self.evaluate_expr(expr)?;
                let struct_name = match &val {
                    Value::Pointer(p) if p.block_id != 0 && self.memory.is_struct(p.block_id) => {
                        self.memory.get_struct_name(p.block_id).map(|s| s.to_string())
                    }
                    _ => None,
                };
                Ok((val, struct_name))
            }
        }
    }

    fn resolve_struct_arg_value(&self, arg: &ResolvedStructArg, span: Span) -> Result<Value, Diagnostic> {
        match arg {
            ResolvedStructArg::Value(v) => Ok(v.clone()),
            ResolvedStructArg::LValue(p) => {
                if self.memory.is_struct(p.block_id) {
                    Ok(Value::Pointer(p.clone()))
                } else {
                    self.memory.read(p, span)
                }
            }
        }
    }

    fn find_struct_method(&self, struct_name: &str, method_name: &str, arg_count: usize) -> Option<Function> {
        let sdef = self.program.structs.iter().find(|s| s.name == struct_name)?;
        sdef.methods
            .iter()
            .find(|m| m.name == method_name && m.params.len() == arg_count)
            .or_else(|| sdef.methods.iter().find(|m| m.name == method_name))
            .cloned()
    }

    fn execute_struct_method_with_values(
        &mut self,
        struct_name: &str,
        receiver: &Value,
        method_name: &str,
        arg_values: &[Value],
        writeback_slot: Option<Pointer>,
        span: Span,
    ) -> Result<Value, Diagnostic> {
        let resolved: Vec<ResolvedStructArg> = arg_values
            .iter()
            .cloned()
            .map(ResolvedStructArg::Value)
            .collect();
        self.execute_struct_method_resolved(struct_name, receiver, method_name, &resolved, writeback_slot, span)
    }

    fn execute_struct_method_expr_args(
        &mut self,
        struct_name: &str,
        receiver: &Value,
        method_name: &str,
        args: &[Expr],
        writeback_slot: Option<Pointer>,
        span: Span,
    ) -> Result<Value, Diagnostic> {
        let method_fn = self.find_struct_method(struct_name, method_name, args.len()).ok_or_else(|| {
            Diagnostic::error(format!("结构体 '{}' 没有名为 '{}' 的成员函数", struct_name, method_name), span)
        })?;

        let mut resolved = Vec::with_capacity(args.len());
        for (i, arg_expr) in args.iter().enumerate() {
            let is_ref = method_fn
                .params
                .get(i)
                .map(|p| matches!(p.param_type, Type::Reference(_)))
                .unwrap_or(false);
            if is_ref {
                if let Ok(ptr) = self.evaluate_lvalue(arg_expr) {
                    resolved.push(ResolvedStructArg::LValue(ptr));
                    continue;
                }
            }
            resolved.push(ResolvedStructArg::Value(self.evaluate_expr(arg_expr)?));
        }

        self.execute_struct_method_resolved(struct_name, receiver, method_name, &resolved, writeback_slot, span)
    }

    fn execute_struct_method_resolved(
        &mut self,
        struct_name: &str,
        receiver: &Value,
        method_name: &str,
        args: &[ResolvedStructArg],
        writeback_slot: Option<Pointer>,
        span: Span,
    ) -> Result<Value, Diagnostic> {
        if self.call_stack.len() >= self.max_recursion_depth {
            return Err(Diagnostic::error(
                format!(
                    "运行时错误：递归调用深度超限（已达到上限 {} 层）！请检查递归终止条件 (Base Case) 是否缺失。",
                    self.max_recursion_depth
                ),
                span,
            ));
        }

        let sdef = self
            .program
            .structs
            .iter()
            .find(|s| s.name == struct_name)
            .cloned()
            .ok_or_else(|| Diagnostic::error(format!("未定义的结构体 '{}'", struct_name), span))?;

        let method_fn = self
            .find_struct_method(struct_name, method_name, args.len())
            .ok_or_else(|| {
                Diagnostic::error(format!("结构体 '{}' 没有名为 '{}' 的成员函数", struct_name, method_name), span)
            })?;

        let body = match method_fn.body {
            Some(ref b) => b.clone(),
            None => {
                return Err(Diagnostic::error(
                    format!("成员函数 '{}::{}' 仅有声明而无实现", struct_name, method_name),
                    span,
                ));
            }
        };

        if args.len() < method_fn.params.len() {
            return Err(Diagnostic::error(
                format!(
                    "成员函数 '{}::{}' 调用实参不足，期望 {} 个，实际提供 {} 个",
                    struct_name,
                    method_name,
                    method_fn.params.len(),
                    args.len()
                ),
                span,
            ));
        }

        let mut allocated_blocks = Vec::new();
        let (self_ptr, temp_self_block) = match receiver {
            Value::Pointer(p) if self.memory.is_struct(p.block_id) => (p.clone(), None),
            Value::Pointer(p) => {
                if let Ok(Value::Pointer(inner)) = self.memory.read(p, span) {
                    if self.memory.is_struct(inner.block_id) {
                        (inner, None)
                    } else {
                        return Err(Diagnostic::error(
                            format!("无法在非 '{}' 对象上调用成员函数 '{}'", struct_name, method_name),
                            span,
                        ));
                    }
                } else {
                    return Err(Diagnostic::error(
                        format!("无法在非 '{}' 对象上调用成员函数 '{}'", struct_name, method_name),
                        span,
                    ));
                }
            }
            Value::Array(elems) => {
                let tmp_id = self.memory.allocate_struct(
                    elems.clone(),
                    struct_name,
                    false,
                    Some(struct_name.to_string()),
                );
                allocated_blocks.push(tmp_id);
                (Pointer::new(tmp_id, 0), Some(tmp_id))
            }
            _ => {
                return Err(Diagnostic::error(
                    format!("无法在非 '{}' 对象上调用成员函数 '{}'", struct_name, method_name),
                    span,
                ));
            }
        };

        let mut new_locals = HashMap::new();
        let mut struct_field_names = Vec::with_capacity(sdef.fields.len());
        for (idx, (fname, _)) in sdef.fields.iter().enumerate() {
            new_locals.insert(fname.clone(), Pointer::new(self_ptr.block_id, idx as i32));
            struct_field_names.push(fname.clone());
        }

        let this_block = self.memory.allocate(1, Value::Pointer(self_ptr.clone()), "this");
        allocated_blocks.push(this_block);
        new_locals.insert("this".to_string(), Pointer::new(this_block, 0));

        let bind_res: Result<(), Diagnostic> = (|| {
            for (i, param) in method_fn.params.iter().enumerate() {
                if param.name.is_empty() {
                    continue;
                }
                struct_field_names.retain(|n| n != &param.name);
                match &param.param_type {
                    Type::Reference(inner) => {
                        let ptr = match &args[i] {
                            ResolvedStructArg::LValue(p) => {
                                let mut p = p.clone();
                                if matches!(inner.as_ref(), Type::Struct(_)) && !self.memory.is_struct(p.block_id) {
                                    if let Type::Struct(sname) = inner.as_ref() {
                                        if let Ok(val) = self.memory.read(&p, span) {
                                            match val {
                                                Value::Pointer(inner_p) if self.memory.is_struct(inner_p.block_id) => {
                                                    p = inner_p;
                                                }
                                                Value::Array(elems) => {
                                                    let tmp = self.memory.allocate_struct(
                                                        elems,
                                                        &param.name,
                                                        false,
                                                        Some(sname.clone()),
                                                    );
                                                    allocated_blocks.push(tmp);
                                                    p = Pointer::new(tmp, 0);
                                                }
                                                _ => {}
                                            }
                                        }
                                    }
                                } else if Self::is_container_type(inner) {
                                    p = self.unwrap_container_ptr(p, span)?;
                                }
                                p
                            }
                            ResolvedStructArg::Value(val) => match val {
                                Value::Pointer(p) => {
                                    let mut p = p.clone();
                                    if matches!(inner.as_ref(), Type::Struct(_)) && !self.memory.is_struct(p.block_id) {
                                        if let Ok(Value::Pointer(inner_p)) = self.memory.read(&p, span) {
                                            if self.memory.is_struct(inner_p.block_id) {
                                                p = inner_p;
                                            }
                                        }
                                    } else if Self::is_container_type(inner) {
                                        p = self.unwrap_container_ptr(p, span)?;
                                    }
                                    p
                                }
                                Value::Array(elems) if matches!(inner.as_ref(), Type::Struct(_)) => {
                                    let sname = match inner.as_ref() {
                                        Type::Struct(n) => n.clone(),
                                        _ => unreachable!(),
                                    };
                                    let tmp = self.memory.allocate_struct(elems.clone(), &param.name, false, Some(sname));
                                    allocated_blocks.push(tmp);
                                    Pointer::new(tmp, 0)
                                }
                                Value::Array(_) if matches!(inner.as_ref(), Type::Vector(_)) => {
                                    let elem = match inner.as_ref() {
                                        Type::Vector(e) => e,
                                        _ => unreachable!(),
                                    };
                                    let tmp = self.allocate_vector_block(&param.name, elem, val);
                                    allocated_blocks.push(tmp);
                                    Pointer::new(tmp, 0)
                                }
                                other => {
                                    let tmp = self.memory.allocate(1, other.clone(), &param.name);
                                    allocated_blocks.push(tmp);
                                    Pointer::new(tmp, 0)
                                }
                            },
                        };
                        new_locals.insert(param.name.clone(), ptr);
                    }
                    Type::Struct(sname) => {
                        let val = self.resolve_struct_arg_value(&args[i], span)?;
                        let elems = match &val {
                            Value::Pointer(p) if self.memory.is_struct(p.block_id) => {
                                self.memory.get_block_elements(p.block_id).unwrap_or_default()
                            }
                            Value::Array(items) => items.clone(),
                            _ => vec![val],
                        };
                        let block_id = self.memory.allocate_struct(elems, &param.name, false, Some(sname.clone()));
                        allocated_blocks.push(block_id);
                        new_locals.insert(param.name.clone(), Pointer::new(block_id, 0));
                    }
                    Type::Vector(inner) => {
                        let val = self.resolve_struct_arg_value(&args[i], span)?;
                        let block_id = self.allocate_vector_block(&param.name, inner, &val);
                        allocated_blocks.push(block_id);
                        new_locals.insert(param.name.clone(), Pointer::new(block_id, 0));
                    }
                    _ => {
                        let val = self.resolve_struct_arg_value(&args[i], span)?;
                        let cast_v = self.cast_value(val, &param.param_type);
                        let block_id = self.memory.allocate(1, cast_v, &param.name);
                        allocated_blocks.push(block_id);
                        new_locals.insert(param.name.clone(), Pointer::new(block_id, 0));
                    }
                }
            }
            Ok(())
        })();

        if let Err(e) = bind_res {
            for block_id in allocated_blocks {
                self.memory.free(block_id);
            }
            return Err(e);
        }

        let frame = CallFrame {
            function_name: format!("{}::{}", struct_name, method_name),
            locals: new_locals,
            allocated_blocks,
            struct_field_names,
            current_line: method_fn.span.start_line,
        };
        self.call_stack.push(frame);

        let mut exec_res: Result<Value, Diagnostic> = (|| {
            let mut return_val = Value::Void;
            for stmt in &body {
                match self.execute_stmt(stmt)? {
                    ControlFlow::Return(v) => {
                        return_val = v;
                        break;
                    }
                    ControlFlow::Break | ControlFlow::Continue => {
                        return Err(Diagnostic::error("break/continue 只能出现在循环语句内部", stmt.span()));
                    }
                    ControlFlow::None => {}
                }
            }
            Ok(return_val)
        })();

        if exec_res.is_ok() {
            if let (Some(tmp_id), Some(slot_ptr)) = (temp_self_block, writeback_slot) {
                if let Some(elems) = self.memory.get_block_elements(tmp_id) {
                    let _ = self.memory.write(&slot_ptr, Value::Array(elems), span);
                }
            }
        }

        if let Some(popped) = self.call_stack.pop() {
            if let Ok(ret_val) = exec_res {
                exec_res = Ok(self.materialize_return_value(ret_val, &popped.allocated_blocks));
            }
            for block_id in popped.allocated_blocks {
                self.memory.free(block_id);
            }
        }

        exec_res
    }

    fn compare_struct_for_pq(
        &mut self,
        sname: &str,
        a: &Value,
        b: &Value,
        is_min_heap: bool,
        span: Span,
    ) -> Result<bool, Diagnostic> {
        if !is_min_heap {
            Ok(self
                .execute_struct_method_with_values(sname, b, "operator<", &[a.clone()], None, span)?
                .is_truthy())
        } else if self.find_struct_method(sname, "operator>", 1).is_some() {
            Ok(self
                .execute_struct_method_with_values(sname, b, "operator>", &[a.clone()], None, span)?
                .is_truthy())
        } else {
            Ok(self
                .execute_struct_method_with_values(sname, a, "operator<", &[b.clone()], None, span)?
                .is_truthy())
        }
    }

    fn cast_to_slot_type(&self, slot_val: &Value, val: Value) -> Value {
        match slot_val {
            Value::Int(_) => Value::Int(val.to_i64() as i32),
            Value::Bool(_) => Value::Bool(val.is_truthy()),
            Value::UInt(_) => Value::UInt(val.to_i64() as u32),
            Value::ULongLong(_) => Value::ULongLong(val.to_i64() as u64),
            Value::LongLong(_) => Value::LongLong(val.to_i64()),
            Value::Double(_) => Value::Double(val.to_f64()),
            Value::Float(_) => Value::Float(val.to_f64() as f32),
            Value::Char(_) => Value::Char(val.to_char()),
            _ => val,
        }
    }

    fn allocate_struct_elem(&mut self, sname: &str, init_val: Option<&Value>, desc: String) -> u32 {
        let s_opt = self.program.structs.iter().find(|s| s.name == sname).cloned();
        let mut elems: Vec<Value> = if let Some(ref s) = s_opt {
            s.fields.iter().map(|(_, ftype)| self.default_value_for_type(ftype)).collect()
        } else {
            vec![Value::Int(0)]
        };

        if let Some(val) = init_val {
            match val {
                Value::Pointer(src_p) if self.memory.is_struct(src_p.block_id) => {
                    if let Some(src_elems) = self.memory.get_block_elements(src_p.block_id) {
                        elems = src_elems;
                    }
                }
                Value::Array(items) => {
                    for (idx, item) in items.iter().enumerate() {
                        if idx < elems.len() {
                            if let Some(ref s) = s_opt {
                                if let Some((_, ftype)) = s.fields.get(idx) {
                                    elems[idx] = self.cast_value(item.clone(), ftype);
                                    continue;
                                }
                            }
                            elems[idx] = item.clone();
                        }
                    }
                }
                _ => {}
            }
        }

        self.memory.allocate_struct(elems, desc, false, Some(sname.to_string()))
    }

    fn type_needs_owned_block(t: &Type) -> bool {
        matches!(t, Type::Struct(_) | Type::Vector(_))
    }

    fn default_value_for_type_materialized(&self, t: &Type) -> Value {
        match t {
            Type::Vector(_) => Value::Array(Vec::new()),
            Type::Struct(sname) => {
                if let Some(s) = self.program.structs.iter().find(|s| s.name == *sname) {
                    Value::Array(
                        s.fields
                            .iter()
                            .map(|(_, ftype)| self.default_value_for_type(ftype))
                            .collect(),
                    )
                } else {
                    Value::Array(vec![Value::Int(0)])
                }
            }
            _ => self.default_value_for_type(t),
        }
    }

    fn snapshot_array_value(&self, block_id: u32, elem_type: &Type) -> Value {
        let items = self.memory.get_block_elements(block_id).unwrap_or_default();
        if let Type::Vector(inner) = elem_type {
            Value::Array(
                items
                    .into_iter()
                    .map(|item| match item {
                        Value::Pointer(p) if p.block_id != 0 && self.memory.is_array(p.block_id) => {
                            self.snapshot_array_value(p.block_id, inner)
                        }
                        Value::Pointer(p) if p.block_id != 0 && self.memory.is_struct(p.block_id) => {
                            Value::Array(self.memory.get_block_elements(p.block_id).unwrap_or_default())
                        }
                        other => other,
                    })
                    .collect(),
            )
        } else {
            Value::Array(
                items
                    .into_iter()
                    .map(|item| match item {
                        Value::Pointer(p) if p.block_id != 0 && self.memory.is_struct(p.block_id) => {
                            Value::Array(self.memory.get_block_elements(p.block_id).unwrap_or_default())
                        }
                        other => other,
                    })
                    .collect(),
            )
        }
    }

    fn snapshot_value_for_template(&self, val: &Value, elem_type: &Type) -> Value {
        match elem_type {
            Type::Vector(inner) => match val {
                Value::Pointer(p) if p.block_id != 0 && self.memory.is_array(p.block_id) => {
                    self.snapshot_array_value(p.block_id, inner)
                }
                _ => val.clone(),
            },
            Type::Struct(_) => match val {
                Value::Pointer(p) if p.block_id != 0 && self.memory.is_struct(p.block_id) => {
                    Value::Array(self.memory.get_block_elements(p.block_id).unwrap_or_default())
                }
                _ => val.clone(),
            },
            _ => self.cast_value(val.clone(), elem_type),
        }
    }

    fn allocate_owned_elem(&mut self, elem_type: &Type, init_val: Option<&Value>, desc: String) -> Value {
        match elem_type {
            Type::Struct(sname) => {
                let elem_id = self.allocate_struct_elem(sname, init_val, desc);
                Value::Pointer(Pointer::new(elem_id, 0))
            }
            Type::Vector(inner) => {
                let default_inner = self.default_value_for_type(inner);
                let row_id = self.memory.allocate_array(0, default_inner, &desc);
                self.memory.set_elem_type(row_id, Some((**inner).clone()));
                if let Some(sname) = Self::get_base_struct_name(inner) {
                    self.memory.set_elem_struct_name(row_id, Some(sname.to_string()));
                }
                if Self::type_needs_owned_block(inner) {
                    self.memory.set_owns_child_blocks(row_id, true);
                }
                if let Some(val) = init_val {
                    let _ = self.assign_array_block(row_id, val);
                }
                Value::Pointer(Pointer::new(row_id, 0))
            }
            _ => match init_val {
                Some(v) => self.cast_value(v.clone(), elem_type),
                None => self.default_value_for_type(elem_type),
            },
        }
    }

    fn free_owned_children(&mut self, block_id: u32) {
        if !self.memory.owns_child_blocks(block_id) {
            return;
        }
        if let Some(elems) = self.memory.get_block_elements(block_id) {
            for elem in elems {
                if let Value::Pointer(p) = elem {
                    if p.block_id != 0 {
                        self.memory.free(p.block_id);
                    }
                }
            }
        }
    }

    fn assign_array_block(&mut self, dest_block_id: u32, rval: &Value) -> bool {
        let items = match rval {
            Value::Array(items) => items.clone(),
            Value::Pointer(src_p) if self.memory.is_array(src_p.block_id) => {
                if src_p.block_id == dest_block_id {
                    return true;
                }
                match self.memory.get_block_elements(src_p.block_id) {
                    Some(items) => items,
                    None => return false,
                }
            }
            _ => return false,
        };

        if self.memory.owns_child_blocks(dest_block_id) {
            if let Some(elem_type) = self.memory.get_elem_type(dest_block_id) {
                let mut new_items = Vec::with_capacity(items.len());
                for (idx, item) in items.iter().enumerate() {
                    new_items.push(self.allocate_owned_elem(
                        &elem_type,
                        Some(item),
                        format!("vec[{}]", idx),
                    ));
                }
                self.free_owned_children(dest_block_id);
                self.memory.set_block_elements(dest_block_id, new_items);
                return true;
            }
        }

        if let Some(elem_type) = self.memory.get_elem_type(dest_block_id) {
            let cast_items: Vec<Value> = items
                .into_iter()
                .map(|item| self.cast_value(item, &elem_type))
                .collect();
            self.memory.set_block_elements(dest_block_id, cast_items);
        } else {
            self.memory.set_block_elements(dest_block_id, items);
        }
        true
    }

    fn is_container_type(t: &Type) -> bool {
        matches!(
            t,
            Type::Vector(_)
                | Type::Map(_, _)
                | Type::UnorderedMap(_, _)
                | Type::Stack(_)
                | Type::Queue(_)
                | Type::PriorityQueue(_, _)
        )
    }

    fn allocate_vector_block(&mut self, name: &str, inner: &Type, init_val: &Value) -> u32 {
        let default_elem = self.default_value_for_type(inner);
        let id = self.memory.allocate_array(0, default_elem, name);
        self.memory.set_elem_type(id, Some(inner.clone()));
        if let Some(sname) = Self::get_base_struct_name(inner) {
            self.memory.set_elem_struct_name(id, Some(sname.to_string()));
        }
        if Self::type_needs_owned_block(inner) {
            self.memory.set_owns_child_blocks(id, true);
        }
        let _ = self.assign_array_block(id, init_val);
        id
    }

    fn materialize_return_value(&self, val: Value, freed_blocks: &[u32]) -> Value {
        if let Value::Pointer(ref p) = val {
            if freed_blocks.contains(&p.block_id) {
                if self.memory.is_array(p.block_id) {
                    if let Some(elem_type) = self.memory.get_elem_type(p.block_id) {
                        return self.snapshot_array_value(p.block_id, &elem_type);
                    }
                    return Value::Array(self.memory.get_block_elements(p.block_id).unwrap_or_default());
                } else if self.memory.is_struct(p.block_id) {
                    return Value::Array(self.memory.get_block_elements(p.block_id).unwrap_or_default());
                }
            }
        }
        val
    }

    fn unwrap_container_ptr(&self, ptr: Pointer, span: Span) -> Result<Pointer, Diagnostic> {
        if ptr.dim_index > 0 {
            let val = self.memory.read(&ptr, span)?;
            if let Value::Pointer(inner) = val {
                if inner.block_id != 0 && (self.memory.is_array(inner.block_id) || self.memory.is_map(inner.block_id)) {
                    return Ok(inner);
                }
            }
        }
        Ok(ptr)
    }

    fn take_or_eval_lvalue(
        &mut self,
        object: &Expr,
        cached: &mut Option<Result<Pointer, Diagnostic>>,
    ) -> Result<Pointer, Diagnostic> {
        match cached.take() {
            Some(res) => res,
            None => self.evaluate_lvalue(object),
        }
    }

    fn evaluate_method_call(
        &mut self,
        object: &Expr,
        method: &str,
        args: &[Expr],
        is_arrow: bool,
        span: Span,
    ) -> Result<Value, Diagnostic> {
        if self.effective_mode == EngineMode::Creative && self.extension.is_some() {
            let mut root = object;
            while let Expr::MethodCall { object: inner, .. } = root {
                root = inner;
            }
            if let Expr::Variable(name, var_span) = root {
                // 未声明的名字走扩展全局对象（如全局 t / music / image）；
                // 已声明且类型属于扩展的变量（如 turtle t;）走类型标记
                let tag = {
                    let ext = self.extension.as_ref().unwrap();
                    match self.resolve_variable(name, *var_span) {
                        Ok(ptr) => self
                            .memory
                            .get_struct_name(ptr.block_id)
                            .map(|sname| sname.to_string())
                            .and_then(|sname| ext.declared_type_object_tag(&sname)),
                        Err(_) => ext.resolve_identifier(name).and_then(|v| match v {
                            Value::String(s) => Some(s),
                            _ => None,
                        }),
                    }
                };
                if let Some(tag) = tag {
                    // 先求值对象表达式：链式调用（t.color().width().fd()）要靠这一步逐层执行副作用
                    let _ = self.evaluate_expr(object)?;
                    let mut eval_args = Vec::with_capacity(args.len());
                    for a in args {
                        eval_args.push(self.evaluate_expr(a)?);
                    }
                    let mut ext = self.extension.take().unwrap();
                    let res = ext.try_call_method(self, &tag, method, &eval_args, span);
                    self.extension = Some(ext);
                    if let Some(val) = res? {
                        return Ok(val);
                    }
                }
            }
        }

        // 用户自定义结构体成员函数调用（在扩展方法之后、容器内置方法之前，允许用户结构体定义同名方法）
        let mut cached_lvalue: Option<Result<Pointer, Diagnostic>> =
            if !is_arrow && !self.program.structs.is_empty() {
                Some(self.evaluate_lvalue(object))
            } else {
                None
            };

        let resolved_struct = if is_arrow {
            let val = self.evaluate_expr(object)?;
            if let Value::Pointer(mut p) = val {
                if !self.memory.is_struct(p.block_id) {
                    if let Ok(Value::Pointer(inner)) = self.memory.read(&p, span) {
                        if self.memory.is_struct(inner.block_id) {
                            p = inner;
                        }
                    }
                }
                if self.memory.is_struct(p.block_id) {
                    self.memory
                        .get_struct_name(p.block_id)
                        .map(|s| (s.to_string(), Value::Pointer(p), None))
                } else {
                    None
                }
            } else {
                None
            }
        } else if let Some(p) = cached_lvalue.as_ref().and_then(|r| r.as_ref().ok()).cloned() {
            if self.memory.is_struct(p.block_id) {
                self.memory
                    .get_struct_name(p.block_id)
                    .map(|s| (s.to_string(), Value::Pointer(p), None))
            } else if let Ok(val) = self.memory.read(&p, span) {
                match val {
                    Value::Pointer(inner) if self.memory.is_struct(inner.block_id) => self
                        .memory
                        .get_struct_name(inner.block_id)
                        .map(|s| (s.to_string(), Value::Pointer(inner), None)),
                    Value::Array(elems) => self
                        .memory
                        .get_elem_struct_name(p.block_id)
                        .map(|s| (s.to_string(), Value::Array(elems), Some(p))),
                    _ => None,
                }
            } else {
                None
            }
        } else {
            None
        };

        if let Some((sname, receiver, writeback_slot)) = resolved_struct {
            if self.find_struct_method(&sname, method, args.len()).is_some() {
                return self.execute_struct_method_expr_args(
                    &sname,
                    &receiver,
                    method,
                    args,
                    writeback_slot,
                    span,
                );
            }
        }

        match method {
            "precision" => {
                if let Ok(val) = self.evaluate_expr(object) {
                    if let Value::String(ref s) = val {
                        if s == "cout" {
                            let old = self.builtins.io_format.precision.unwrap_or(6);
                            if !args.is_empty() {
                                let p = self.evaluate_expr(&args[0])?.to_i64().max(0) as usize;
                                self.builtins.io_format.precision = Some(p);
                            }
                            return Ok(Value::Int(old as i32));
                        }
                    }
                }
                return Ok(Value::Int(6));
            }
            "tie" => {
                return Ok(Value::Int(0));
            }
            "sync_with_stdio" => {
                return Ok(Value::Bool(true));
            }
            "size" | "length" => {
                if let Ok(raw_ptr) = self.take_or_eval_lvalue(object, &mut cached_lvalue) {
                    let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                    if self.memory.is_map(ptr.block_id) {
                        return Ok(Value::Int(self.memory.map_size(ptr.block_id) as i32));
                    }
                    if let Ok(Value::String(ref s)) = self.memory.read(&ptr, span) {
                        return Ok(Value::Int(s.len() as i32));
                    }
                    if self.memory.is_array(ptr.block_id) {
                        return Ok(Value::Int(self.memory.get_block_len(ptr.block_id) as i32));
                    }
                }
                if args.is_empty() {
                    let val = self.evaluate_expr(object)?;
                    if let Value::String(ref s) = val {
                        return Ok(Value::Int(s.len() as i32));
                    }
                }
                Err(Diagnostic::error("size()/length() 仅适用于字符串或容器", span))
            }
            "empty" => {
                if let Ok(raw_ptr) = self.take_or_eval_lvalue(object, &mut cached_lvalue) {
                    let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                    if self.memory.is_map(ptr.block_id) {
                        return Ok(Value::Bool(self.memory.map_empty(ptr.block_id)));
                    }
                    if let Ok(Value::String(ref s)) = self.memory.read(&ptr, span) {
                        return Ok(Value::Bool(s.is_empty()));
                    }
                    if self.memory.is_array(ptr.block_id) {
                        return Ok(Value::Bool(self.memory.get_block_len(ptr.block_id) == 0));
                    }
                }
                let val = self.evaluate_expr(object)?;
                if let Value::String(ref s) = val {
                    Ok(Value::Bool(s.is_empty()))
                } else {
                    Err(Diagnostic::error("empty() 仅适用于字符串或容器", span))
                }
            }
            "c_str" => {
                if let Ok(ptr) = self.take_or_eval_lvalue(object, &mut cached_lvalue) {
                    if let Ok(val) = self.memory.read(&ptr, span) {
                        return Ok(val);
                    }
                }
                let val = self.evaluate_expr(object)?;
                Ok(val)
            }
            "count" => {
                if args.is_empty() {
                    return Err(Diagnostic::error("count 缺少参数", span));
                }
                let raw_ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                if self.memory.is_map(ptr.block_id) {
                    let key_val = self.evaluate_expr(&args[0])?;
                    let key_str = match &key_val {
                        Value::String(s) => s.clone(),
                        _ => key_val.format_for_stdout(),
                    };
                    return Ok(Value::Int(self.memory.map_count(ptr.block_id, &key_str)));
                }
                Err(Diagnostic::error("count() 仅适用于 map 等关联容器", span))
            }
            "clear" => {
                let raw_ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                if self.memory.is_map(ptr.block_id) {
                    self.memory.map_clear(ptr.block_id);
                    return Ok(Value::Void);
                }
                if self.memory.is_array(ptr.block_id) {
                    self.free_owned_children(ptr.block_id);
                    self.memory.resize_block(ptr.block_id, 0, Value::Int(0));
                    return Ok(Value::Void);
                }
                let cur = self.memory.read(&ptr, span)?;
                if let Value::String(_) = cur {
                    self.memory.write(&ptr, Value::String(String::new()), span)?;
                    Ok(Value::Void)
                } else {
                    Err(Diagnostic::error("clear() 仅适用于字符串或容器", span))
                }
            }
            "push_back" | "push" | "emplace" | "emplace_back" => {
                if args.is_empty() {
                    return Err(Diagnostic::error(format!("{} 缺少参数", method), span));
                }
                let raw_ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                let arg_val = self.evaluate_expr(&args[0])?;
                // 若被 push 的是结构体变量，将其字段完整深拷贝打包存入容器
                let stored_val = match &arg_val {
                    Value::Pointer(p) if self.memory.is_struct(p.block_id) => {
                        if let Some(elems) = self.memory.get_block_elements(p.block_id) {
                            Value::Array(elems)
                        } else {
                            arg_val.clone()
                        }
                    }
                    _ => arg_val.clone(),
                };
                if self.memory.is_priority_queue(ptr.block_id) {
                    if let Some(sname) = self.memory.get_elem_struct_name(ptr.block_id).map(|s| s.to_string()) {
                        if self.find_struct_method(&sname, "operator<", 1).is_some()
                            || self.find_struct_method(&sname, "operator>", 1).is_some()
                        {
                            let is_min = self.memory.is_min_heap(ptr.block_id);
                            let mut idx = self.memory.push_raw_element(ptr.block_id, stored_val);
                            while idx > 0 {
                                let parent = (idx - 1) / 2;
                                let cur_val = self.memory.read(&Pointer::new(ptr.block_id, idx as i32), span)?;
                                let parent_val = self.memory.read(&Pointer::new(ptr.block_id, parent as i32), span)?;
                                if self.compare_struct_for_pq(&sname, &cur_val, &parent_val, is_min, span)? {
                                    self.memory.swap_elements(ptr.block_id, idx, parent);
                                    idx = parent;
                                } else {
                                    break;
                                }
                            }
                            return Ok(Value::Void);
                        }
                    }
                    self.memory.priority_queue_push(ptr.block_id, stored_val);
                    return Ok(Value::Void);
                }
                if self.memory.is_array(ptr.block_id) {
                    if self.memory.owns_child_blocks(ptr.block_id) {
                        if let Some(elem_type) = self.memory.get_elem_type(ptr.block_id) {
                            let len = self.memory.get_block_len(ptr.block_id);
                            let elem_val = self.allocate_owned_elem(
                                &elem_type,
                                Some(&arg_val),
                                format!("vec[{}]", len),
                            );
                            self.memory.push_raw_element(ptr.block_id, elem_val);
                            return Ok(Value::Void);
                        }
                    }
                    let final_elem = if let Some(elem_type) = self.memory.get_elem_type(ptr.block_id) {
                        self.cast_value(stored_val, &elem_type)
                    } else {
                        stored_val
                    };
                    self.memory.push_raw_element(ptr.block_id, final_elem);
                    Ok(Value::Void)
                } else {
                    let cur = self.memory.read(&ptr, span)?;
                    if let Value::String(mut s) = cur {
                        let ch = arg_val.to_char();
                        s.push(ch);
                        self.memory.write(&ptr, Value::String(s), span)?;
                        Ok(Value::Void)
                    } else {
                        Err(Diagnostic::error(format!("{} 仅适用于字符串或容器", method), span))
                    }
                }
            }
            "pop_back" => {
                let raw_ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                if self.memory.is_array(ptr.block_id) {
                    if let Some(popped) = self.memory.array_pop_back(ptr.block_id) {
                        if self.memory.owns_child_blocks(ptr.block_id) {
                            if let Value::Pointer(p) = popped {
                                if p.block_id != 0 {
                                    self.memory.free(p.block_id);
                                }
                            }
                        }
                        Ok(Value::Void)
                    } else {
                        Err(Diagnostic::error("pop_back() 错误：容器为空", span))
                    }
                } else {
                    Err(Diagnostic::error("pop_back() 仅适用于容器", span))
                }
            }
            "pop" => {
                let raw_ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                if self.memory.is_priority_queue(ptr.block_id) {
                    if let Some(sname) = self.memory.get_elem_struct_name(ptr.block_id).map(|s| s.to_string()) {
                        if self.find_struct_method(&sname, "operator<", 1).is_some()
                            || self.find_struct_method(&sname, "operator>", 1).is_some()
                        {
                            let len = self.memory.get_block_len(ptr.block_id);
                            if len == 0 {
                                return Err(Diagnostic::error("pop() 错误：优先队列为空", span));
                            }
                            self.memory.swap_elements(ptr.block_id, 0, len - 1);
                            let _ = self.memory.pop_raw_element(ptr.block_id);
                            let n = self.memory.get_block_len(ptr.block_id);
                            if n > 0 {
                                let is_min = self.memory.is_min_heap(ptr.block_id);
                                let mut idx = 0;
                                loop {
                                    let left = 2 * idx + 1;
                                    let right = 2 * idx + 2;
                                    let mut best = idx;
                                    if left < n {
                                        let left_val = self.memory.read(&Pointer::new(ptr.block_id, left as i32), span)?;
                                        let best_val = self.memory.read(&Pointer::new(ptr.block_id, best as i32), span)?;
                                        if self.compare_struct_for_pq(&sname, &left_val, &best_val, is_min, span)? {
                                            best = left;
                                        }
                                    }
                                    if right < n {
                                        let right_val = self.memory.read(&Pointer::new(ptr.block_id, right as i32), span)?;
                                        let best_val = self.memory.read(&Pointer::new(ptr.block_id, best as i32), span)?;
                                        if self.compare_struct_for_pq(&sname, &right_val, &best_val, is_min, span)? {
                                            best = right;
                                        }
                                    }
                                    if best != idx {
                                        self.memory.swap_elements(ptr.block_id, idx, best);
                                        idx = best;
                                    } else {
                                        break;
                                    }
                                }
                            }
                            return Ok(Value::Void);
                        }
                    }
                    if self.memory.priority_queue_pop(ptr.block_id).is_some() {
                        return Ok(Value::Void);
                    } else {
                        return Err(Diagnostic::error("pop() 错误：优先队列为空", span));
                    }
                }
                if self.memory.is_array(ptr.block_id) {
                    let popped = if self.memory.is_queue(ptr.block_id) {
                        self.memory.queue_pop_front(ptr.block_id)
                    } else {
                        self.memory.array_pop_back(ptr.block_id)
                    };
                    if popped.is_some() {
                        Ok(Value::Void)
                    } else {
                        Err(Diagnostic::error("pop() 错误：容器为空", span))
                    }
                } else {
                    Err(Diagnostic::error("pop() 仅适用于容器", span))
                }
            }
            "top" => {
                let raw_ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                if self.memory.is_priority_queue(ptr.block_id) {
                    if let Some(val) = self.memory.priority_queue_top(ptr.block_id) {
                        return Ok(val);
                    } else {
                        return Err(Diagnostic::error("top() 错误：优先队列为空", span));
                    }
                }
                if self.memory.is_array(ptr.block_id) {
                    if let Some(val) = self.memory.get_last(ptr.block_id) {
                        Ok(val)
                    } else {
                        Err(Diagnostic::error("top() 错误：容器为空", span))
                    }
                } else {
                    Err(Diagnostic::error("top() 仅适用于栈等容器", span))
                }
            }
            "front" => {
                let raw_ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                if self.memory.is_array(ptr.block_id) {
                    if let Some(val) = self.memory.get_first(ptr.block_id) {
                        Ok(val)
                    } else {
                        Err(Diagnostic::error("front() 错误：容器为空", span))
                    }
                } else {
                    Err(Diagnostic::error("front() 仅适用于容器", span))
                }
            }
            "back" => {
                let raw_ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                if self.memory.is_array(ptr.block_id) {
                    if let Some(val) = self.memory.get_last(ptr.block_id) {
                        Ok(val)
                    } else {
                        Err(Diagnostic::error("back() 错误：容器为空", span))
                    }
                } else {
                    Err(Diagnostic::error("back() 仅适用于容器", span))
                }
            }
            "begin" => {
                let raw_ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                if self.memory.is_array(ptr.block_id) {
                    Ok(Value::Pointer(Pointer::new(ptr.block_id, 0)))
                } else {
                    Err(Diagnostic::error("begin() 仅适用于容器（如 vector）", span))
                }
            }
            "end" => {
                let raw_ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                if self.memory.is_array(ptr.block_id) {
                    let len = self.memory.get_block_len(ptr.block_id) as i32;
                    Ok(Value::Pointer(Pointer::new(ptr.block_id, len)))
                } else {
                    Err(Diagnostic::error("end() 仅适用于容器（如 vector）", span))
                }
            }
            "resize" => {
                if args.is_empty() {
                    return Err(Diagnostic::error("resize 缺少大小参数", span));
                }
                let raw_ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let ptr = self.unwrap_container_ptr(raw_ptr, span)?;
                if self.memory.is_array(ptr.block_id) {
                    let new_size = self.evaluate_expr(&args[0])?.to_i64().max(0) as usize;
                    let fill_opt = if args.len() > 1 {
                        Some(self.evaluate_expr(&args[1])?)
                    } else {
                        None
                    };
                    if self.memory.owns_child_blocks(ptr.block_id) {
                        if let Some(elem_type) = self.memory.get_elem_type(ptr.block_id) {
                            let old_len = self.memory.get_block_len(ptr.block_id);
                            if new_size < old_len {
                                for idx in new_size..old_len {
                                    if let Ok(Value::Pointer(p)) = self.memory.read(&Pointer::new(ptr.block_id, idx as i32), span) {
                                        if p.block_id != 0 {
                                            self.memory.free(p.block_id);
                                        }
                                    }
                                }
                                self.memory.resize_block(ptr.block_id, new_size, Value::Pointer(Pointer::new(0, 0)));
                            } else if new_size > old_len {
                                let tmpl_opt = fill_opt
                                    .as_ref()
                                    .map(|v| self.snapshot_value_for_template(v, &elem_type));
                                self.memory.resize_block(ptr.block_id, new_size, Value::Pointer(Pointer::new(0, 0)));
                                for idx in old_len..new_size {
                                    let new_elem = self.allocate_owned_elem(
                                        &elem_type,
                                        tmpl_opt.as_ref(),
                                        format!("vec[{}]", idx),
                                    );
                                    self.memory.write(
                                        &Pointer::new(ptr.block_id, idx as i32),
                                        new_elem,
                                        span,
                                    )?;
                                }
                            }
                            return Ok(Value::Void);
                        }
                    }
                    let fill_val = match (fill_opt, self.memory.get_elem_type(ptr.block_id)) {
                        (Some(v), Some(et)) => self.cast_value(v, &et),
                        (Some(v), None) => v,
                        (None, Some(et)) => self.default_value_for_type(&et),
                        (None, None) => Value::Int(0),
                    };
                    self.memory.resize_block(ptr.block_id, new_size, fill_val);
                    Ok(Value::Void)
                } else {
                    Err(Diagnostic::error("resize() 仅适用于容器", span))
                }
            }
            "append" => {
                if args.is_empty() {
                    return Err(Diagnostic::error("append 缺少参数", span));
                }
                let ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let cur = self.memory.read(&ptr, span)?;
                let arg_val = self.evaluate_expr(&args[0])?;
                if let Value::String(mut s) = cur {
                    match &arg_val {
                        Value::String(to_app) => s.push_str(to_app),
                        Value::Char(c) => s.push(*c),
                        _ => s.push_str(&arg_val.format_for_stdout()),
                    }
                    let res = s.clone();
                    self.memory.write(&ptr, Value::String(s), span)?;
                    Ok(Value::String(res))
                } else {
                    Err(Diagnostic::error("append 仅适用于字符串", span))
                }
            }
            "find" => {
                if args.is_empty() {
                    return Err(Diagnostic::error("find 缺少查找目标参数", span));
                }
                let val = if let Some(Ok(ptr)) = cached_lvalue.take() {
                    self.memory.read(&ptr, span)?
                } else {
                    self.evaluate_expr(object)?
                };
                if let Value::String(ref s) = val {
                    let needle_val = self.evaluate_expr(&args[0])?;
                    let needle = match &needle_val {
                        Value::String(ns) => ns.clone(),
                        Value::Char(c) => c.to_string(),
                        _ => needle_val.format_for_stdout(),
                    };
                    let start_pos = if args.len() > 1 {
                        self.evaluate_expr(&args[1])?.to_i64().max(0) as usize
                    } else {
                        0
                    };
                    if start_pos >= s.len() {
                        return Ok(Value::Int(-1));
                    }
                    if let Some(pos) = s[start_pos..].find(&needle) {
                        Ok(Value::Int((start_pos + pos) as i32))
                    } else {
                        Ok(Value::Int(-1))
                    }
                } else {
                    Err(Diagnostic::error("find 方法仅适用于字符串", span))
                }
            }
            "substr" | "substring" => {
                if args.is_empty() {
                    return Err(Diagnostic::error("substr 缺少起始位置参数", span));
                }
                let val = if let Some(Ok(ptr)) = cached_lvalue.take() {
                    self.memory.read(&ptr, span)?
                } else {
                    self.evaluate_expr(object)?
                };
                if let Value::String(ref s) = val {
                    let pos = self.evaluate_expr(&args[0])?.to_i64().max(0) as usize;
                    let count = if args.len() > 1 {
                        self.evaluate_expr(&args[1])?.to_i64().max(0) as usize
                    } else {
                        s.len().saturating_sub(pos)
                    };
                    let chars: Vec<char> = s.chars().collect();
                    if pos >= chars.len() {
                        return Ok(Value::String(String::new()));
                    }
                    let sub: String = chars[pos..chars.len().min(pos + count)].iter().collect();
                    Ok(Value::String(sub))
                } else {
                    Err(Diagnostic::error("substr 仅适用于字符串", span))
                }
            }
            "replace" => {
                if args.len() < 3 {
                    return Err(Diagnostic::error("replace 期望 3 个参数：(pos, count, str)", span));
                }
                let ptr = self.take_or_eval_lvalue(object, &mut cached_lvalue)?;
                let cur = self.memory.read(&ptr, span)?;
                if let Value::String(s) = cur {
                    let pos = self.evaluate_expr(&args[0])?.to_i64().max(0) as usize;
                    let count = self.evaluate_expr(&args[1])?.to_i64().max(0) as usize;
                    let rep_val = self.evaluate_expr(&args[2])?;
                    let rep_str = match &rep_val {
                        Value::String(rs) => rs.clone(),
                        Value::Char(c) => c.to_string(),
                        _ => rep_val.format_for_stdout(),
                    };

                    let chars: Vec<char> = s.chars().collect();
                    let prefix: String = chars[..pos.min(chars.len())].iter().collect();
                    let end_pos = (pos + count).min(chars.len());
                    let suffix: String = if end_pos < chars.len() {
                        chars[end_pos..].iter().collect()
                    } else {
                        String::new()
                    };
                    let new_s = format!("{}{}{}", prefix, rep_str, suffix);
                    let res = new_s.clone();
                    self.memory.write(&ptr, Value::String(new_s), span)?;
                    Ok(Value::String(res))
                } else {
                    Err(Diagnostic::error("replace 仅适用于字符串", span))
                }
            }
            _ => Err(Diagnostic::error(format!("未知的方法 '{}'", method), span)),
        }
    }
}

