use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum EngineMode {
    /// 自动侦测模式：根据代码头部是否引入了 <turtle.h> / <creative.h> 自动判定
    Auto,
    /// 严格 CSP 竞赛模式：强制要求万能头文件与 using namespace std;，彻底禁用非标图形符号
    Csp,
    /// 创意编程模式：开启 turtle 海龟指令集、delay 动画调度与实时交互事件流
    Creative,
}

impl Default for EngineMode {
    fn default() -> Self {
        EngineMode::Auto
    }
}

impl EngineMode {
    pub fn from_str_loose(s: &str) -> Self {
        match s.trim().to_lowercase().as_str() {
            "csp" | "standard_csp" | "standard" => EngineMode::Csp,
            "creative" | "turtle" | "graphics" => EngineMode::Creative,
            _ => EngineMode::Auto,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            EngineMode::Auto => "auto",
            EngineMode::Csp => "csp",
            EngineMode::Creative => "creative",
        }
    }
}
