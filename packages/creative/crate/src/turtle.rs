use serde::{Deserialize, Serialize};
use suanxincpp_core::vm::Value;

/// 海龟绘图执行上下文状态机
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TurtleContext {
    pub x: f64,
    pub y: f64,
    pub heading: f64, // 角度：0 = 向右(东)，90 = 向上(北)
    pub is_down: bool,
    pub visible: bool,
    pub turtle_layer: i32,
    pub drawing_layer: i32,
    pub filling: bool,
    pub fill_polygon: Vec<[f64; 2]>,
}

impl Default for TurtleContext {
    fn default() -> Self {
        Self {
            x: 300.0,
            y: 190.0,
            heading: 0.0,
            is_down: true,
            visible: true,
            turtle_layer: 2,
            drawing_layer: 1,
            filling: false,
            fill_polygon: Vec::new(),
        }
    }
}

/// 笛卡尔/屏幕坐标系映射
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CoordConfig {
    pub origin_x: f64,
    pub origin_y: f64,
    pub y_up: bool,
    pub is_custom: bool,
}

impl Default for CoordConfig {
    fn default() -> Self {
        Self {
            origin_x: 300.0,
            origin_y: 190.0,
            y_up: true,
            is_custom: false,
        }
    }
}

impl CoordConfig {
    pub fn to_screen_x(&self, user_x: f64) -> f64 {
        self.origin_x + user_x
    }

    pub fn to_screen_y(&self, user_y: f64) -> f64 {
        if self.y_up {
            self.origin_y - user_y
        } else {
            self.origin_y + user_y
        }
    }

    pub fn from_screen_x(&self, screen_x: f64) -> f64 {
        screen_x - self.origin_x
    }

    pub fn from_screen_y(&self, screen_y: f64) -> f64 {
        if self.y_up {
            self.origin_y - screen_y
        } else {
            screen_y - self.origin_y
        }
    }
}

/// 创意画布执行状态：海龟、坐标系、画布尺寸、动画速度与音乐节拍。
/// 这些状态原先放在 core 的 BuiltinManager 里，属于创意扩展私有数据，已全部迁入本 crate。
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CanvasState {
    pub turtle: TurtleContext,
    pub coord: CoordConfig,
    pub canvas_width: i32,
    pub canvas_height: i32,
    pub turtle_speed: i32,
    pub music_bpm: f64,
    pub custom_rgb: (f64, f64, f64),
    pub alpha: f64,
}

impl Default for CanvasState {
    fn default() -> Self {
        Self {
            turtle: TurtleContext::default(),
            coord: CoordConfig::default(),
            canvas_width: 600,
            canvas_height: 380,
            turtle_speed: 10,
            music_bpm: 120.0,
            custom_rgb: (255.0, 255.0, 255.0),
            alpha: 1.0,
        }
    }
}

impl CanvasState {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn to_screen_x(&self, user_x: f64) -> f64 {
        self.coord.to_screen_x(user_x)
    }

    pub fn to_screen_y(&self, user_y: f64) -> f64 {
        self.coord.to_screen_y(user_y)
    }

    pub fn from_screen_x(&self, screen_x: f64) -> f64 {
        self.coord.from_screen_x(screen_x)
    }

    pub fn from_screen_y(&self, screen_y: f64) -> f64 {
        self.coord.from_screen_y(screen_y)
    }

    /// 解析 GoC 调色板索引（0~15 预设，16 使用 t.rgb 自定义色）或颜色字符串，附带当前透明度 alpha
    pub fn resolve_goc_color(&self, val: &Value) -> (f64, f64, f64, f64, String) {
        let a = self.alpha.clamp(0.0, 1.0);
        match val {
            Value::String(s) => {
                let trimmed = s.trim();
                let (r, g, b) = parse_color_string(trimmed);
                let css = if a < 0.999 {
                    String::new()
                } else {
                    trimmed.to_string()
                };
                (r as f64, g as f64, b as f64, a, css)
            }
            _ => {
                let idx = val.to_i64() as i32;
                if idx == 16 {
                    let (r, g, b) = self.custom_rgb;
                    (r, g, b, a, String::new())
                } else {
                    let (r, g, b) = turtle_color_index_to_rgb(idx.rem_euclid(16));
                    (r as f64, g as f64, b as f64, a, String::new())
                }
            }
        }
    }
}

/// 解析色彩参数为 (r, g, b)
pub fn parse_color_value(val: &Value) -> (i32, i32, i32) {
    match val {
        Value::Int(code) => turtle_color_index_to_rgb(*code),
        Value::LongLong(code) => turtle_color_index_to_rgb(*code as i32),
        Value::String(s) => parse_color_string(s),
        _ => (255, 255, 255),
    }
}

/// 经典 16 色海龟调色板编号映射 (0 ~ 15)
pub fn turtle_color_index_to_rgb(idx: i32) -> (i32, i32, i32) {
    match idx {
        0 => (0, 0, 0),         // 黑色
        1 => (220, 38, 38),     // 红色
        2 => (22, 163, 74),     // 绿色
        3 => (37, 99, 235),     // 蓝色
        4 => (234, 179, 8),     // 黄色
        5 => (249, 115, 22),    // 橙色
        6 => (147, 51, 234),    // 紫色
        7 => (236, 72, 153),    // 粉色
        8 => (6, 182, 212),     // 青色 / 浅蓝
        9 => (248, 113, 113),   // 浅红
        10 => (74, 222, 128),   // 浅绿
        11 => (96, 165, 250),   // 天蓝
        12 => (253, 224, 71),   // 浅黄
        13 => (156, 163, 175),  // 灰色
        14 => (209, 213, 219),  // 浅灰
        15 | 16 => (255, 255, 255), // 白色
        _ => (255, 255, 255),
    }
}

/// 解析颜色字符串：#hex / 颜色名
pub fn parse_color_string(s: &str) -> (i32, i32, i32) {
    let s = s.trim().to_lowercase();
    if s.starts_with('#') {
        let hex = s.trim_start_matches('#');
        if hex.len() == 6 {
            if let Ok(num) = u32::from_str_radix(hex, 16) {
                let r = ((num >> 16) & 0xFF) as i32;
                let g = ((num >> 8) & 0xFF) as i32;
                let b = (num & 0xFF) as i32;
                return (r, g, b);
            }
        } else if hex.len() == 3 {
            let r_ch = hex.chars().nth(0).unwrap_or('0');
            let g_ch = hex.chars().nth(1).unwrap_or('0');
            let b_ch = hex.chars().nth(2).unwrap_or('0');
            let hex6 = format!("{}{}{}{}{}{}", r_ch, r_ch, g_ch, g_ch, b_ch, b_ch);
            if let Ok(num) = u32::from_str_radix(&hex6, 16) {
                let r = ((num >> 16) & 0xFF) as i32;
                let g = ((num >> 8) & 0xFF) as i32;
                let b = (num & 0xFF) as i32;
                return (r, g, b);
            }
        }
    }

    match s.as_str() {
        "black" => (0, 0, 0),
        "white" => (255, 255, 255),
        "red" => (239, 68, 68),
        "green" => (34, 197, 94),
        "blue" => (59, 130, 246),
        "yellow" => (234, 179, 8),
        "orange" => (249, 115, 22),
        "purple" => (168, 85, 247),
        "pink" => (236, 72, 153),
        "cyan" => (6, 182, 212),
        "gold" => (234, 179, 8),
        "gray" | "grey" => (107, 114, 128),
        _ => (255, 255, 255),
    }
}

/// 统一解析颜色参数：支持字符串色名/#hex、灰度(g)、RGB(r,g,b)、RGBA(r,g,b,a)
/// 返回 (r, g, b, alpha_0_to_1, css_payload)
pub fn parse_rgba_color(args: &[Value]) -> (f64, f64, f64, f64, String) {
    if args.is_empty() {
        return (255.0, 255.0, 255.0, 1.0, String::new());
    }
    if let Value::String(ref s) = args[0] {
        let trimmed = s.trim();
        let (r, g, b) = parse_color_string(trimmed);
        return (r as f64, g as f64, b as f64, 1.0, trimmed.to_string());
    }
    if args.len() == 1 {
        let gray = args[0].to_f64().clamp(0.0, 255.0);
        return (gray, gray, gray, 1.0, String::new());
    }
    let r = args[0].to_f64().clamp(0.0, 255.0);
    let g = args[1].to_f64().clamp(0.0, 255.0);
    let b = args.get(2).map(|v| v.to_f64().clamp(0.0, 255.0)).unwrap_or(0.0);
    let a = if let Some(av) = args.get(3) {
        let raw = av.to_f64();
        if raw > 1.0 {
            (raw / 255.0).clamp(0.0, 1.0)
        } else {
            raw.clamp(0.0, 1.0)
        }
    } else {
        1.0
    };
    (r, g, b, a, String::new())
}

/// 解析音名("C4","D#4","Eb5")或简谱("1"~"7","1+","5-","0")为频率(Hz)；休止返回 None
pub fn parse_pitch_str(s: &str) -> Option<f64> {
    let trimmed = s.trim();
    if trimmed.is_empty() || trimmed == "0" || trimmed.eq_ignore_ascii_case("rest") {
        return None;
    }
    if let Ok(hz) = trimmed.parse::<f64>() {
        // 简谱 1~7 默认作为中音 C4~B4，其它大于 15 的数字直接视为赫兹频率
        if hz <= 0.0 {
            return None;
        }
        if hz > 15.0 {
            return Some(hz);
        }
    }

    let bytes = trimmed.as_bytes();
    let first = bytes[0] as char;

    // 1. 简谱模式：支持 "1"~"7", "#4", "b7", "1+", "5-", "1++"
    let (accidental, rest_str) = if first == '#' {
        (1, &trimmed[1..])
    } else if first == 'b' && trimmed.len() >= 2 && (trimmed.as_bytes()[1] as char).is_ascii_digit() {
        (-1, &trimmed[1..])
    } else {
        (0, trimmed)
    };

    if let Some(first_digit) = rest_str.chars().next() {
        if ('1'..='7').contains(&first_digit) {
            let base_semi = match first_digit {
                '1' => 0,  // C
                '2' => 2,  // D
                '3' => 4,  // E
                '4' => 5,  // F
                '5' => 7,  // G
                '6' => 9,  // A
                '7' => 11, // B
                _ => 0,
            };
            let mut acc = accidental;
            let mut oct_shift: i32 = 0;
            for ch in rest_str[1..].chars() {
                match ch {
                    '+' => oct_shift += 1,
                    '-' => oct_shift -= 1,
                    '#' => acc += 1,
                    'b' => acc -= 1,
                    _ => {}
                }
            }
            let midi = 60 + oct_shift * 12 + base_semi + acc;
            return Some(440.0 * 2.0_f64.powf((midi as f64 - 69.0) / 12.0));
        }
    }

    // 2. 标准科学音名：如 C4, D#4, Eb5, A4
    let upper = trimmed.to_ascii_uppercase();
    let mut chars = upper.chars().peekable();
    let letter = chars.next()?;
    let base_semi = match letter {
        'C' => 0,
        'D' => 2,
        'E' => 4,
        'F' => 5,
        'G' => 7,
        'A' => 9,
        'B' => 11,
        _ => return None,
    };
    let mut acc = 0;
    if let Some(&next_ch) = chars.peek() {
        if next_ch == '#' {
            acc = 1;
            chars.next();
        } else if next_ch == 'B' {
            acc = -1;
            chars.next();
        }
    }
    let oct_str: String = chars.collect();
    let octave: i32 = oct_str.parse::<i32>().unwrap_or(4);
    let midi = (octave + 1) * 12 + base_semi + acc;
    Some(440.0 * 2.0_f64.powf((midi as f64 - 69.0) / 12.0))
}

/// 从虚拟机 Value 解析音高频率（支持数字频率与音名/简谱字符串）
pub fn parse_pitch_to_freq(val: &Value) -> Option<f64> {
    match val {
        Value::String(s) => parse_pitch_str(s),
        _ => {
            let n = val.to_f64();
            if n <= 0.0 {
                None
            } else if n >= 1.0 && n <= 7.0 && (n - n.round()).abs() < 1e-6 {
                parse_pitch_str(&(n.round() as i32).to_string())
            } else {
                Some(n)
            }
        }
    }
}
