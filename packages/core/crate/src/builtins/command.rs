use serde::{Deserialize, Serialize};

/// 通用宿主图形与系统调用指令 (Host Draw & Syscall Commands)
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum DrawCommand {
    CreateCanvas { width: i32, height: i32 },
    Background { r: i32, g: i32, b: i32 },
    Fill { r: i32, g: i32, b: i32 },
    NoFill,
    Stroke { r: i32, g: i32, b: i32 },
    StrokeWeight { weight: i32 },
    NoStroke,
    Line { x1: f64, y1: f64, x2: f64, y2: f64 },
    Rect { x: i32, y: i32, width: i32, height: i32 },
    Circle { x: i32, y: i32, radius: i32 },
    Sector { x: i32, y: i32, radius: i32, start_angle: f64, sweep_angle: f64 },
    Ellipse { x: i32, y: i32, rx: i32, ry: i32 },
    Point { x: i32, y: i32 },
    Bezier { x1: i32, y1: i32, cx1: i32, cy1: i32, cx2: i32, cy2: i32, x2: i32, y2: i32 },
    QuadraticBezier { x1: i32, y1: i32, cx: i32, cy: i32, x2: i32, y2: i32 },
    Text { content: String, x: i32, y: i32 },
    Polygon { points: Vec<[f64; 2]> },
    Clear,
    // 图层控制指令
    AddLayer { id: i32, z_index: i32 },
    SetLayer { id: i32 },
    SetLayerZIndex { id: i32, z_index: i32 },
    SetTurtleLayer { id: i32 },
    ClearLayer { id: i32 },
    ClearAll,
    // 实体状态同步指令
    TurtleState { x: f64, y: f64, heading: f64, visible: bool, layer: i32 },
    // 通用宿主系统调用扩展通道 (Host Syscall)
    HostSyscall { action: String, params: Vec<f64>, payload: String },
}

#[derive(Debug, Clone, Default)]
pub struct InputState {
    pub mouse_x: f64,
    pub mouse_y: f64,
    pub mouse_dx: f64,
    pub mouse_dy: f64,
    pub mouse_down: bool,
    pub mouse_clicked: bool,
    pub last_key_code: i32,
    pub last_key_char: char,
    pub last_key_name: String,
    pub pressed_keys: std::collections::HashSet<i32>,
    pub pressed_key_names: std::collections::HashSet<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum MockEvent {
    KeyDown { key_code: String },
    KeyUp { key_code: String },
    MouseDown { x: f64, y: f64 },
    MouseMove { x: f64, y: f64 },
}

pub fn parse_key_str(s: &str) -> (i32, char) {
    let trimmed = s.trim();
    if let Ok(code) = trimmed.parse::<i32>() {
        let ch = if (32..=126).contains(&code) { (code as u8) as char } else { '\0' };
        return (code, ch);
    }
    match trimmed.to_lowercase().as_str() {
        "arrowleft" | "left" => (37, '\0'),
        "arrowup" | "up" => (38, '\0'),
        "arrowright" | "right" => (39, '\0'),
        "arrowdown" | "down" => (40, '\0'),
        "space" | " " => (32, ' '),
        "enter" => (13, '\n'),
        "tab" => (9, '\t'),
        "escape" | "esc" => (27, '\0'),
        "backspace" => (8, '\0'),
        _ => {
            if let Some(ch) = trimmed.chars().next() {
                if trimmed.len() == 1 {
                    let code = if ch.is_ascii_alphabetic() {
                        ch.to_ascii_uppercase() as i32
                    } else {
                        ch as i32
                    };
                    return (code, ch);
                }
            }
            (0, '\0')
        }
    }
}

/// 将浏览器按键名或键码规范化为小学生友好的小写英文键名（如 "up", "space", "enter", "a"）
pub fn normalize_key_name(key_code: i32, key_str: &str) -> String {
    let raw = key_str.trim();
    if !raw.is_empty() && raw != "\0" {
        return match raw.to_lowercase().as_str() {
            "arrowleft" | "left" => "left".to_string(),
            "arrowup" | "up" => "up".to_string(),
            "arrowright" | "right" => "right".to_string(),
            "arrowdown" | "down" => "down".to_string(),
            " " | "space" | "spacebar" => "space".to_string(),
            "enter" | "return" => "enter".to_string(),
            "escape" | "esc" => "esc".to_string(),
            "backspace" => "backspace".to_string(),
            "tab" => "tab".to_string(),
            "shift" => "shift".to_string(),
            "control" | "ctrl" => "ctrl".to_string(),
            "alt" => "alt".to_string(),
            other => other.to_string(),
        };
    }
    match key_code {
        37 => "left".to_string(),
        38 => "up".to_string(),
        39 => "right".to_string(),
        40 => "down".to_string(),
        32 => "space".to_string(),
        13 => "enter".to_string(),
        27 => "esc".to_string(),
        8 => "backspace".to_string(),
        9 => "tab".to_string(),
        65..=90 => ((key_code as u8) as char).to_ascii_lowercase().to_string(),
        48..=57 => ((key_code as u8) as char).to_string(),
        _ => String::new(),
    }
}
