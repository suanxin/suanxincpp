use crate::diagnostics::{Diagnostic, Span};
use crate::vm::memory::VirtualMemory;
use crate::vm::telemetry::TelemetryTracker;
use crate::vm::value::{StreamManipulator, Value};

pub mod command;
pub use command::{normalize_key_name, parse_key_str, DrawCommand, InputState, MockEvent};

#[derive(Debug, Clone)]
pub struct StreamFormatState {
    pub fixed: bool,
    pub scientific: bool,
    pub precision: Option<usize>,
    pub width: usize,
    pub fill: char,
    pub base: u32,
    pub boolalpha: bool,
    pub uppercase: bool,
    pub left_align: bool,
}

impl Default for StreamFormatState {
    fn default() -> Self {
        Self {
            fixed: false,
            scientific: false,
            precision: None,
            width: 0,
            fill: ' ',
            base: 10,
            boolalpha: false,
            uppercase: false,
            left_align: false,
        }
    }
}

pub struct BuiltinManager {
    pub stdout_buffer: String,
    pub stdin_buffer: String,
    pub draw_commands: Vec<DrawCommand>,
    pub start_time_ms: f64,
    pub input: InputState,
    pub telemetry: TelemetryTracker,
    pub mock_events: Vec<MockEvent>,
    pub io_format: StreamFormatState,
}

pub fn current_epoch_ms() -> f64 {
    #[cfg(target_arch = "wasm32")]
    {
        js_sys::Date::now()
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs_f64() * 1000.0)
            .unwrap_or(0.0)
    }
}

impl BuiltinManager {
    pub fn new() -> Self {
        Self {
            stdout_buffer: String::new(),
            stdin_buffer: String::new(),
            draw_commands: Vec::new(),
            start_time_ms: current_epoch_ms(),
            input: InputState::default(),
            telemetry: TelemetryTracker::new(),
            mock_events: Vec::new(),
            io_format: StreamFormatState::default(),
        }
    }

    pub fn elapsed_ms(&self) -> i32 {
        (current_epoch_ms() - self.start_time_ms).max(0.0).round() as i32
    }

    pub fn apply_manipulator(&mut self, m: StreamManipulator) {
        match m {
            StreamManipulator::Fixed => {
                self.io_format.fixed = true;
                self.io_format.scientific = false;
            }
            StreamManipulator::Scientific => {
                self.io_format.scientific = true;
                self.io_format.fixed = false;
            }
            StreamManipulator::DefaultFloat => {
                self.io_format.fixed = false;
                self.io_format.scientific = false;
            }
            StreamManipulator::Hex => {
                self.io_format.base = 16;
            }
            StreamManipulator::Dec => {
                self.io_format.base = 10;
            }
            StreamManipulator::Oct => {
                self.io_format.base = 8;
            }
            StreamManipulator::BoolAlpha => {
                self.io_format.boolalpha = true;
            }
            StreamManipulator::NoBoolAlpha => {
                self.io_format.boolalpha = false;
            }
            StreamManipulator::Left => {
                self.io_format.left_align = true;
            }
            StreamManipulator::Right => {
                self.io_format.left_align = false;
            }
            StreamManipulator::Uppercase => {
                self.io_format.uppercase = true;
            }
            StreamManipulator::NoUppercase => {
                self.io_format.uppercase = false;
            }
            StreamManipulator::Flush => {}
            StreamManipulator::Ends => {
                self.stdout_buffer.push('\0');
            }
            StreamManipulator::Ws => {}
            StreamManipulator::SetPrecision(p) => {
                self.io_format.precision = Some(p);
            }
            StreamManipulator::SetW(w) => {
                self.io_format.width = w;
            }
            StreamManipulator::SetFill(c) => {
                self.io_format.fill = c;
            }
            StreamManipulator::SetBase(b) => {
                if b == 8 || b == 10 || b == 16 {
                    self.io_format.base = b;
                }
            }
        }
    }

    pub fn format_value_for_stream(&mut self, val: &Value) -> String {
        let mut s = match val {
            Value::Float(f) => self.format_float(*f as f64),
            Value::Double(d) => self.format_float(*d),
            Value::Bool(b) => {
                if self.io_format.boolalpha {
                    if *b { "true".to_string() } else { "false".to_string() }
                } else {
                    if *b { "1".to_string() } else { "0".to_string() }
                }
            }
            Value::Int(i) => self.format_int(*i as i64),
            Value::LongLong(l) => self.format_int(*l),
            Value::UInt(u) => self.format_uint(*u as u64),
            Value::ULongLong(ul) => self.format_uint(*ul),
            _ => val.format_for_stdout(),
        };

        if self.io_format.width > 0 && s.chars().count() < self.io_format.width {
            let pad_len = self.io_format.width - s.chars().count();
            let pad_str: String = std::iter::repeat(self.io_format.fill).take(pad_len).collect();
            if self.io_format.left_align {
                s.push_str(&pad_str);
            } else {
                s = format!("{}{}", pad_str, s);
            }
        }
        self.io_format.width = 0;

        s
    }

    fn format_float(&self, d: f64) -> String {
        if self.io_format.fixed {
            let p = self.io_format.precision.unwrap_or(6);
            format!("{:.*}", p, d)
        } else if self.io_format.scientific {
            let p = self.io_format.precision.unwrap_or(6);
            if self.io_format.uppercase {
                format!("{:.*E}", p, d)
            } else {
                format!("{:.*e}", p, d)
            }
        } else if let Some(p) = self.io_format.precision {
            format_significant_digits(d, p)
        } else {
            d.to_string()
        }
    }

    fn format_int(&self, i: i64) -> String {
        match self.io_format.base {
            16 => {
                if self.io_format.uppercase {
                    format!("{:X}", i)
                } else {
                    format!("{:x}", i)
                }
            }
            8 => format!("{:o}", i),
            _ => i.to_string(),
        }
    }

    fn format_uint(&self, u: u64) -> String {
        match self.io_format.base {
            16 => {
                if self.io_format.uppercase {
                    format!("{:X}", u)
                } else {
                    format!("{:x}", u)
                }
            }
            8 => format!("{:o}", u),
            _ => u.to_string(),
        }
    }

    pub fn set_stdin(&mut self, text: &str) {
        self.stdin_buffer = text.to_string();
    }

    pub fn append_stdin(&mut self, text: &str) {
        self.stdin_buffer.push_str(text);
    }

    pub fn flush_stdout(&mut self) -> String {
        let out = self.stdout_buffer.clone();
        self.stdout_buffer.clear();
        out
    }

    pub fn push_draw_command(&mut self, cmd: DrawCommand) {
        self.telemetry.record_command(&cmd);
        self.draw_commands.push(cmd);
    }

    pub fn feed_mock_event(&mut self, event: MockEvent) {
        match event {
            MockEvent::KeyDown { key_code } => {
                let (code, _) = command::parse_key_str(&key_code);
                self.feed_key_down_str(code, &key_code);
            }
            MockEvent::KeyUp { key_code } => {
                let (code, _) = command::parse_key_str(&key_code);
                self.feed_key_up_str(code, &key_code);
            }
            MockEvent::MouseDown { x, y } => {
                self.feed_mouse_move(x, y);
                self.feed_mouse_down(1);
            }
            MockEvent::MouseMove { x, y } => {
                self.feed_mouse_move(x, y);
            }
        }
    }

    pub fn flush_draw_commands(&mut self) -> Vec<DrawCommand> {
        let cmds = self.draw_commands.clone();
        self.draw_commands.clear();
        cmds
    }


    // 判断标准输入缓冲区中是否还有词元
    pub fn has_stdin_token(&self) -> bool {
        !self.stdin_buffer.trim_start().is_empty()
    }

    // 从虚拟标准输入读取下一个词元
    pub fn read_next_token(&mut self) -> Option<String> {
        let trimmed = self.stdin_buffer.trim_start();
        if trimmed.is_empty() {
            return None;
        }

        let mut token = String::new();
        let mut rest_idx = trimmed.len();
        for (idx, ch) in trimmed.char_indices() {
            if ch.is_whitespace() {
                rest_idx = idx;
                break;
            }
            token.push(ch);
        }

        self.stdin_buffer = trimmed[rest_idx..].to_string();
        Some(token)
    }

    // 从虚拟标准输入读取整行
    pub fn read_line(&mut self) -> Option<String> {
        if self.stdin_buffer.is_empty() {
            return None;
        }
        if let Some(pos) = self.stdin_buffer.find('\n') {
            let line = self.stdin_buffer[..pos].trim_end_matches('\r').to_string();
            self.stdin_buffer = self.stdin_buffer[pos + 1..].to_string();
            Some(line)
        } else {
            let line = self.stdin_buffer.trim_end_matches('\r').to_string();
            self.stdin_buffer.clear();
            Some(line)
        }
    }

    pub fn feed_mouse_move(&mut self, x: f64, y: f64) {
        self.input.mouse_dx = x - self.input.mouse_x;
        self.input.mouse_dy = y - self.input.mouse_y;
        self.input.mouse_x = x;
        self.input.mouse_y = y;
    }

    pub fn feed_mouse_down(&mut self, _button: i32) {
        self.input.mouse_down = true;
        self.input.mouse_clicked = true;
    }

    pub fn feed_mouse_up(&mut self, _button: i32) {
        self.input.mouse_down = false;
    }

    pub fn feed_key_down(&mut self, key_code: i32, key_char: char) {
        let mut buf = [0u8; 4];
        let s = if key_char == '\0' { "" } else { key_char.encode_utf8(&mut buf) };
        self.feed_key_down_str(key_code, s);
    }

    pub fn feed_key_down_str(&mut self, key_code: i32, key_str: &str) {
        self.input.last_key_code = key_code;
        self.input.last_key_char = key_str.chars().next().unwrap_or('\0');
        if key_code != 0 {
            self.input.pressed_keys.insert(key_code);
        }
        let name = normalize_key_name(key_code, key_str);
        if !name.is_empty() {
            self.input.last_key_name = name.clone();
            self.input.pressed_key_names.insert(name);
        }
    }

    pub fn feed_key_up(&mut self, key_code: i32) {
        self.feed_key_up_str(key_code, "");
    }

    pub fn feed_key_up_str(&mut self, key_code: i32, key_str: &str) {
        self.input.pressed_keys.remove(&key_code);
        let name = normalize_key_name(key_code, key_str);
        if !name.is_empty() {
            self.input.pressed_key_names.remove(&name);
        }
    }

    pub fn format_printf(&self, args: &[Value], span: Span) -> Result<String, Diagnostic> {
        if args.is_empty() {
            return Err(Diagnostic::error("printf 至少需要 1 个格式化字符串参数", span));
        }

        let fmt_str = match &args[0] {
            Value::String(s) => s.as_str(),
            _ => return Err(Diagnostic::error("printf 第一个参数必须为字符串", span)),
        };

        let mut output = String::new();
        let mut chars = fmt_str.chars().peekable();
        let mut arg_idx = 1;

        while let Some(ch) = chars.next() {
            if ch == '%' {
                if chars.peek() == Some(&'%') {
                    chars.next();
                    output.push('%');
                    continue;
                }

                // 解析可能的标志、宽度与精度，例如 %02d, %.2f, %5d, %lld
                let mut pad_zero = false;
                let mut width: Option<usize> = None;
                let mut precision: Option<usize> = None;

                if chars.peek() == Some(&'0') {
                    pad_zero = true;
                    chars.next();
                }

                let mut width_str = String::new();
                while let Some(&c) = chars.peek() {
                    if c.is_ascii_digit() {
                        width_str.push(c);
                        chars.next();
                    } else {
                        break;
                    }
                }
                if let Ok(w) = width_str.parse::<usize>() {
                    width = Some(w);
                }

                if chars.peek() == Some(&'.') {
                    chars.next();
                    let mut prec_str = String::new();
                    while let Some(&c) = chars.peek() {
                        if c.is_ascii_digit() {
                            prec_str.push(c);
                            chars.next();
                        } else {
                            break;
                        }
                    }
                    if let Ok(p) = prec_str.parse::<usize>() {
                        precision = Some(p);
                    }
                }

                // 处理可能的前缀修饰符 l / ll
                let mut _is_long = false;
                if chars.peek() == Some(&'l') {
                    chars.next();
                    if chars.peek() == Some(&'l') {
                        chars.next();
                    }
                    _is_long = true;
                }

                let spec = chars.next().unwrap_or('%');
                if arg_idx >= args.len() {
                    return Err(Diagnostic::error(
                        format!("printf 参数数量不足：格式化串中存在 '%{}' 但缺少对应实参", spec),
                        span,
                    ));
                }

                let arg = &args[arg_idx];
                arg_idx += 1;

                match spec {
                    'd' | 'i' | 'u' => {
                        let val = arg.to_i64();
                        let s = val.to_string();
                        if let Some(w) = width {
                            if s.len() < w {
                                let pad_char = if pad_zero { '0' } else { ' ' };
                                let padding = pad_char.to_string().repeat(w - s.len());
                                output.push_str(&padding);
                            }
                        }
                        output.push_str(&s);
                    }
                    'f' | 'l' => { // %f 或 %lf
                        let val = arg.to_f64();
                        let p = precision.unwrap_or(6);
                        let s = format!("{:.*}", p, val);
                        if let Some(w) = width {
                            if s.len() < w {
                                let pad_char = if pad_zero { '0' } else { ' ' };
                                let padding = pad_char.to_string().repeat(w - s.len());
                                output.push_str(&padding);
                            }
                        }
                        output.push_str(&s);
                    }
                    'c' => {
                        let ch = match arg {
                            Value::Char(c) => *c,
                            _ => (arg.to_i64() as u8) as char,
                        };
                        output.push(ch);
                    }
                    's' => {
                        let s = match arg {
                            Value::String(s) => s.clone(),
                            _ => arg.format_for_stdout(),
                        };
                        output.push_str(&s);
                    }
                    other => {
                        output.push('%');
                        output.push(other);
                    }
                }
            } else {
                output.push(ch);
            }
        }

        Ok(output)
    }

    // 执行 printf 格式化输出
    pub fn execute_printf(&mut self, args: &[Value], span: Span) -> Result<Value, Diagnostic> {
        let output = self.format_printf(args, span)?;
        self.stdout_buffer.push_str(&output);
        Ok(Value::Int(output.len() as i32))
    }

    // 执行 scanf 格式化输入
    pub fn execute_scanf(
        &mut self,
        args: &[Value],
        memory: &mut VirtualMemory,
        span: Span,
    ) -> Result<Option<Value>, Diagnostic> {
        if args.is_empty() {
            return Err(Diagnostic::error("scanf 至少需要 1 个格式化字符串参数", span));
        }

        let fmt_str = match &args[0] {
            Value::String(s) => s.as_str(),
            _ => return Err(Diagnostic::error("scanf 第一个参数必须为字符串", span)),
        };

        // 检查后续参数是否均为指针
        for (i, arg) in args[1..].iter().enumerate() {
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

        while let Some(ch) = chars.next() {
            if ch.is_whitespace() {
                continue;
            }

            if ch == '%' {
                // 跳过可能的修饰符例如 l
                while let Some(&next_c) = chars.peek() {
                    if next_c == 'l' || next_c == 'h' {
                        chars.next();
                    } else {
                        break;
                    }
                }

                let spec = chars.next().unwrap_or('%');
                if arg_idx >= args.len() {
                    break;
                }

                let ptr = match &args[arg_idx] {
                    Value::Pointer(p) => p,
                    _ => unreachable!(),
                };
                arg_idx += 1;

                // 从 stdin 读取 token
                let token = match self.read_next_token() {
                    Some(t) => t,
                    None => {
                        // Stdin 无数据，通知 VM 挂起等待输入
                        return Ok(None);
                    }
                };

                let val = match spec {
                    'd' | 'i' => Value::Int(token.parse::<i32>().unwrap_or(0)),
                    'l' => Value::LongLong(token.parse::<i64>().unwrap_or(0)),
                    'f' => Value::Float(token.parse::<f32>().unwrap_or(0.0)),
                    'e' | 'g' => Value::Double(token.parse::<f64>().unwrap_or(0.0)),
                    's' => Value::String(token),
                    'c' => Value::Char(token.chars().next().unwrap_or(' ')),
                    _ => Value::Int(0),
                };

                memory.write(ptr, val, span)?;
            }
        }

        Ok(Some(Value::Int((arg_idx - 1) as i32)))
    }
}

fn format_significant_digits(d: f64, p: usize) -> String {
    if d.is_nan() {
        return "nan".to_string();
    }
    if d.is_infinite() {
        return if d > 0.0 { "inf".to_string() } else { "-inf".to_string() };
    }
    if d == 0.0 {
        return "0".to_string();
    }
    let p = p.max(1);
    let abs_d = d.abs();
    let exp = abs_d.log10().floor() as i32;
    if exp >= p as i32 || exp < -4 {
        let dec_places = (p - 1).max(0);
        let mut s = format!("{:.*e}", dec_places, d);
        if let Some(e_idx) = s.find('e') {
            let (mantissa, exponent) = s.split_at(e_idx);
            let mut mantissa = mantissa.to_string();
            if mantissa.contains('.') {
                while mantissa.ends_with('0') {
                    mantissa.pop();
                }
                if mantissa.ends_with('.') {
                    mantissa.pop();
                }
            }
            s = format!("{}{}", mantissa, exponent);
        }
        s
    } else {
        let dec_places = (p as i32 - 1 - exp).max(0) as usize;
        let mut s = format!("{:.*}", dec_places, d);
        if s.contains('.') {
            while s.ends_with('0') {
                s.pop();
            }
            if s.ends_with('.') {
                s.pop();
            }
        }
        s
    }
}
