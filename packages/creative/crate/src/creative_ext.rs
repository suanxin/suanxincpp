use std::collections::{HashMap, HashSet};
use suanxincpp_core::builtins::{normalize_key_name, DrawCommand};
use suanxincpp_core::lexer::ExtensionHints;
use suanxincpp_core::diagnostics::{Diagnostic, Span};
use crate::turtle::{parse_pitch_str, parse_pitch_to_freq, parse_rgba_color, CanvasState};
use suanxincpp_core::vm::{Value, VirtualMachine, VmExtension};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = globalThis, js_name = sxc_host_load_asset, catch)]
    fn call_sxc_load_asset(
        kind: &str,
        path: &str,
        id: &str,
        stdout: &str,
        draws_json: &str,
        line: usize,
        stack_json: &str,
    ) -> Result<JsValue, JsValue>;
}

pub fn trigger_host_load_asset(
    kind: &str,
    path: &str,
    id: &str,
    stdout: &str,
    draws_json: &str,
    line: usize,
    stack_json: &str,
) -> Option<String> {
    if let Ok(val) = call_sxc_load_asset(kind, path, id, stdout, draws_json, line, stack_json) {
        if !val.is_undefined() && !val.is_null() {
            return val.as_string();
        }
    }
    None
}

#[derive(Default)]
pub struct CreativeExtension {
    pub image_registry: HashMap<String, (f64, f64, String)>,
    pub music_tracks: HashSet<String>,
    /// 创意画布私有状态（海龟、坐标系、尺寸、速度、节拍）
    pub canvas: CanvasState,
}

impl CreativeExtension {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn register_image(&mut self, id: String, width: f64, height: f64, path: String) {
        self.image_registry.insert(id, (width, height, path));
    }

    pub fn get_image_size(&self, id: &str) -> (f64, f64) {
        self.image_registry
            .get(id)
            .map(|(w, h, _)| (*w, *h))
            .unwrap_or((0.0, 0.0))
    }

    pub fn register_music_track(&mut self, id: String) {
        self.music_tracks.insert(id);
    }

    pub fn has_music_track(&self, id: &str) -> bool {
        self.music_tracks.contains(id)
    }

    fn emit_host_cmd(vm: &mut VirtualMachine, action: &str, params: Vec<f64>, payload: String) {
        let cmd = DrawCommand::HostSyscall {
            action: action.to_string(),
            params,
            payload,
        };
        vm.builtins.push_draw_command(cmd);
    }

    fn emit_turtle_state(&self, vm: &mut VirtualMachine) {
        let t = &self.canvas.turtle;
        let x = t.x;
        let y = t.y;
        let heading = t.heading;
        let visible = if t.visible { 1.0 } else { 0.0 };
        let layer = t.turtle_layer as f64;
        Self::emit_host_cmd(
            vm,
            "turtle_state",
            vec![x, y, heading, visible, layer],
            String::new(),
        );
    }

    fn host_sleep_ms(vm: &mut VirtualMachine, ms: u32) {
        if vm.is_recording_mode() {
            vm.record_delay_ms(ms);
            return;
        }
        #[cfg(target_arch = "wasm32")]
        {
            let stdout = vm.builtins.flush_stdout();
            let draw_cmds = vm.builtins.flush_draw_commands();
            let draws_json = suanxincpp_core::json::draw_commands_json(&draw_cmds);
            let line = vm.current_line;
            let frames = vm.get_visual_call_stack();
            let stack_json = suanxincpp_core::json::call_stack_json(&frames);
            suanxincpp_core::wasm::trigger_host_delay(ms, &stdout, &draws_json, line, &stack_json);
        }
        #[cfg(not(target_arch = "wasm32"))]
        {
            let _ = (vm, ms);
        }
    }

    fn maybe_speed_delay(&self, vm: &mut VirtualMachine) {
        let sp = self.canvas.turtle_speed;
        if (1..=9).contains(&sp) {
            let ms = ((10 - sp) * 15) as u32;
            Self::host_sleep_ms(vm, ms);
        }
    }

    fn turtle_move_distance(&mut self, vm: &mut VirtualMachine, dist: f64) {
        let x1 = self.canvas.turtle.x;
        let y1 = self.canvas.turtle.y;
        let rad = self.canvas.turtle.heading.to_radians();
        let x2 = x1 + dist * rad.cos();
        let y2 = y1 - dist * rad.sin();
        let is_down = self.canvas.turtle.is_down;
        let filling = self.canvas.turtle.filling;

        if filling {
            if self.canvas.turtle.fill_polygon.is_empty() {
                self.canvas.turtle.fill_polygon.push([x1, y1]);
            }
            self.canvas.turtle.fill_polygon.push([x2, y2]);
        }

        if is_down {
            Self::emit_host_cmd(vm, "line", vec![x1, y1, x2, y2], String::new());
        }

        self.canvas.turtle.x = x2;
        self.canvas.turtle.y = y2;
        self.emit_turtle_state(vm);
        self.maybe_speed_delay(vm);
    }

    fn turtle_turn_delta(&mut self, vm: &mut VirtualMachine, delta_deg: f64) {
        let next = ((self.canvas.turtle.heading + delta_deg) % 360.0 + 360.0) % 360.0;
        self.canvas.turtle.heading = next;
        vm.builtins.telemetry.record_turn(delta_deg);
        self.emit_turtle_state(vm);
    }

    fn turtle_move_to_screen(&mut self, vm: &mut VirtualMachine, sx: f64, sy: f64) {
        let x1 = self.canvas.turtle.x;
        let y1 = self.canvas.turtle.y;
        let is_down = self.canvas.turtle.is_down;
        let filling = self.canvas.turtle.filling;

        if filling {
            if self.canvas.turtle.fill_polygon.is_empty() {
                self.canvas.turtle.fill_polygon.push([x1, y1]);
            }
            self.canvas.turtle.fill_polygon.push([sx, sy]);
        }

        if is_down {
            Self::emit_host_cmd(vm, "line", vec![x1, y1, sx, sy], String::new());
        }

        self.canvas.turtle.x = sx;
        self.canvas.turtle.y = sy;
        self.emit_turtle_state(vm);
        self.maybe_speed_delay(vm);
    }

    fn turtle_draw_tangent_circle(&mut self, vm: &mut VirtualMachine, radius: f64, extent: f64) {
        if radius.abs() < 1e-6 || extent.abs() < 1e-6 {
            return;
        }
        let steps = ((extent.abs() / 360.0) * 60.0).ceil().max(12.0) as usize;
        let dir = if radius >= 0.0 { 1.0 } else { -1.0 };
        let step_angle = dir * extent / (steps as f64);
        let step_len = 2.0 * radius.abs() * (step_angle.abs().to_radians() / 2.0).sin();

        let saved_speed = self.canvas.turtle_speed;
        self.canvas.turtle_speed = 10;
        for _ in 0..steps {
            self.canvas.turtle.heading =
                ((self.canvas.turtle.heading + step_angle / 2.0) % 360.0 + 360.0) % 360.0;
            let x1 = self.canvas.turtle.x;
            let y1 = self.canvas.turtle.y;
            let rad = self.canvas.turtle.heading.to_radians();
            let x2 = x1 + step_len * rad.cos();
            let y2 = y1 - step_len * rad.sin();

            if self.canvas.turtle.filling {
                if self.canvas.turtle.fill_polygon.is_empty() {
                    self.canvas.turtle.fill_polygon.push([x1, y1]);
                }
                self.canvas.turtle.fill_polygon.push([x2, y2]);
            }
            if self.canvas.turtle.is_down {
                Self::emit_host_cmd(vm, "line", vec![x1, y1, x2, y2], String::new());
            }
            self.canvas.turtle.x = x2;
            self.canvas.turtle.y = y2;
            self.canvas.turtle.heading =
                ((self.canvas.turtle.heading + step_angle / 2.0) % 360.0 + 360.0) % 360.0;
        }
        vm.builtins.telemetry.record_turn(dir * extent);
        self.canvas.turtle_speed = saved_speed;
        self.emit_turtle_state(vm);
        self.maybe_speed_delay(vm);
    }

    fn emit_rotated_ellipse(
        &self,
        vm: &mut VirtualMachine,
        cx: f64,
        cy: f64,
        rx: f64,
        ry: f64,
    ) {
        let heading = self.canvas.turtle.heading;
        if heading.abs() < 1e-3 {
            Self::emit_host_cmd(vm, "ellipse", vec![cx, cy, rx, ry], String::new());
            return;
        }
        // 旋转椭圆按海龟朝向采样为平滑多边形（Y 轴屏幕向下，故角度取 -heading）
        let steps = 40usize;
        let rot = (-heading).to_radians();
        let cos_r = rot.cos();
        let sin_r = rot.sin();
        let mut pts = Vec::with_capacity(steps * 2);
        for i in 0..steps {
            let theta = (i as f64) * std::f64::consts::TAU / (steps as f64);
            let lx = rx * theta.cos();
            let ly = ry * theta.sin();
            pts.push(cx + lx * cos_r - ly * sin_r);
            pts.push(cy + lx * sin_r + ly * cos_r);
        }
        Self::emit_host_cmd(vm, "polygon", pts, String::new());
    }

    pub fn dispatch_creative_builtin(
        &mut self,
        vm: &mut VirtualMachine,
        name: &str,
        vals: &[Value],
        is_turtle_chain: bool,
        _span: Span,
    ) -> Result<Option<Value>, Diagnostic> {
        let chain_or_void = || {
            if is_turtle_chain {
                Value::String("__turtle_obj__".to_string())
            } else {
                Value::Void
            }
        };

        match name {
            // ── 1. 画布、坐标与图层 ──
            "canvas" | "createCanvas" | "screensize" if vals.len() >= 2 => {
                let w = vals[0].to_f64().max(1.0);
                let h = vals[1].to_f64().max(1.0);
                let old_cx = self.canvas.canvas_width as f64 / 2.0;
                let old_cy = self.canvas.canvas_height as f64 / 2.0;
                self.canvas.canvas_width = w.round() as i32;
                self.canvas.canvas_height = h.round() as i32;
                if !self.canvas.coord.is_custom {
                    self.canvas.coord.origin_x = w / 2.0;
                    self.canvas.coord.origin_y = h / 2.0;
                    if (self.canvas.turtle.x - old_cx).abs() < 1e-3
                        && (self.canvas.turtle.y - old_cy).abs() < 1e-3
                    {
                        self.canvas.turtle.x = w / 2.0;
                        self.canvas.turtle.y = h / 2.0;
                    }
                }
                Self::emit_host_cmd(vm, "canvas", vec![w, h], String::new());
                self.emit_turtle_state(vm);
                Ok(Some(chain_or_void()))
            }
            "bg" | "background" | "bgcolor" if !vals.is_empty() => {
                let (r, g, b, a, css) = parse_rgba_color(vals);
                Self::emit_host_cmd(vm, "bg", vec![r, g, b, a], css);
                Ok(Some(chain_or_void()))
            }
            "coord" | "coordMode" => {
                let w = self.canvas.canvas_width as f64;
                let h = self.canvas.canvas_height as f64;
                match vals.len() {
                    0 => {
                        self.canvas.coord.origin_x = w / 2.0;
                        self.canvas.coord.origin_y = h / 2.0;
                        self.canvas.coord.y_up = true;
                        self.canvas.coord.is_custom = false;
                    }
                    1 => {
                        let mode = vals[0].to_i64();
                        if mode == 1 {
                            self.canvas.coord.origin_x = 0.0;
                            self.canvas.coord.origin_y = 0.0;
                            self.canvas.coord.y_up = false;
                            self.canvas.coord.is_custom = true;
                        } else {
                            self.canvas.coord.origin_x = w / 2.0;
                            self.canvas.coord.origin_y = h / 2.0;
                            self.canvas.coord.y_up = true;
                            self.canvas.coord.is_custom = false;
                        }
                    }
                    2 => {
                        let ox = vals[0].to_f64();
                        let oy = vals[1].to_f64();
                        self.canvas.coord.origin_x = ox;
                        self.canvas.coord.origin_y = oy;
                        self.canvas.coord.y_up = oy > h * 0.25;
                        self.canvas.coord.is_custom = true;
                    }
                    _ => {
                        let ox = vals[0].to_f64();
                        let oy = vals[1].to_f64();
                        let y_up = vals[2].to_i64() != 0;
                        self.canvas.coord.origin_x = ox;
                        self.canvas.coord.origin_y = oy;
                        self.canvas.coord.y_up = y_up;
                        self.canvas.coord.is_custom = true;
                    }
                }
                Ok(Some(chain_or_void()))
            }
            "layer" | "addLayer" | "setLayer" | "setLayerZIndex" | "cav" if !vals.is_empty() => {
                let id = vals[0].to_i64() as i32;
                self.canvas.turtle.drawing_layer = id;
                if vals.len() >= 2 {
                    let z = vals[1].to_f64();
                    Self::emit_host_cmd(vm, "layer", vec![id as f64, z], String::new());
                } else {
                    Self::emit_host_cmd(vm, "layer", vec![id as f64], String::new());
                }
                Ok(Some(chain_or_void()))
            }
            "setTurtleLayer" if !vals.is_empty() => {
                self.canvas.turtle.turtle_layer = vals[0].to_i64() as i32;
                self.emit_turtle_state(vm);
                Ok(Some(chain_or_void()))
            }
            "clear" | "clearAll" => {
                if vals.is_empty() {
                    Self::emit_host_cmd(vm, "clear", vec![], String::new());
                } else {
                    let id = vals[0].to_i64() as f64;
                    Self::emit_host_cmd(vm, "clear", vec![id], String::new());
                }
                Ok(Some(chain_or_void()))
            }
            "clearLayer" if !vals.is_empty() => {
                let id = vals[0].to_i64() as f64;
                Self::emit_host_cmd(vm, "clear", vec![id], String::new());
                Ok(Some(chain_or_void()))
            }
            "cls" | "clsRec" => {
                let id = self.canvas.turtle.drawing_layer as f64;
                Self::emit_host_cmd(vm, "clear", vec![id], String::new());
                Ok(Some(chain_or_void()))
            }

            // ── 2. 颜色与笔触 ──
            "color" | "pencolor" if !vals.is_empty() => {
                let (r, g, b, a, css) = parse_rgba_color(vals);
                Self::emit_host_cmd(vm, "color", vec![r, g, b, a], css);
                Ok(Some(chain_or_void()))
            }
            "c" if !vals.is_empty() => {
                let (r, g, b, a, css) = self.canvas.resolve_goc_color(&vals[0]);
                Self::emit_host_cmd(vm, "color", vec![r, g, b, a], css);
                Ok(Some(chain_or_void()))
            }
            "rgb" if vals.len() >= 3 => {
                let r = vals[0].to_f64().clamp(0.0, 255.0);
                let g = vals[1].to_f64().clamp(0.0, 255.0);
                let b = vals[2].to_f64().clamp(0.0, 255.0);
                self.canvas.custom_rgb = (r, g, b);
                Self::emit_host_cmd(vm, "color", vec![r, g, b, self.canvas.alpha], String::new());
                Ok(Some(chain_or_void()))
            }
            "alp" if !vals.is_empty() => {
                let raw = vals[0].to_f64();
                self.canvas.alpha = if raw > 1.0 {
                    (raw / 255.0).clamp(0.0, 1.0)
                } else {
                    raw.clamp(0.0, 1.0)
                };
                Ok(Some(chain_or_void()))
            }
            "font" => Ok(Some(chain_or_void())),
            "stroke" if !vals.is_empty() => {
                let (r, g, b, a, css) = parse_rgba_color(vals);
                Self::emit_host_cmd(vm, "stroke", vec![r, g, b, a], css);
                Ok(Some(chain_or_void()))
            }
            "noStroke" => {
                Self::emit_host_cmd(vm, "noStroke", vec![], String::new());
                Ok(Some(chain_or_void()))
            }
            "fill" if !vals.is_empty() => {
                if !is_turtle_chain && vals.len() >= 3 && matches!(vals[0], Value::Pointer(_)) {
                    return Ok(None);
                }
                let (r, g, b, a, css) = parse_rgba_color(vals);
                Self::emit_host_cmd(vm, "fill", vec![r, g, b, a], css);
                Ok(Some(chain_or_void()))
            }
            "noFill" => {
                Self::emit_host_cmd(vm, "noFill", vec![], String::new());
                Ok(Some(chain_or_void()))
            }
            "width" | "strokeWeight" | "pensize" | "size" if !vals.is_empty() => {
                let w = vals[0].to_f64().max(0.0);
                Self::emit_host_cmd(vm, "width", vec![w], String::new());
                Ok(Some(chain_or_void()))
            }

            // ── 3. 基础图形与文字 ──
            "point" if vals.len() >= 2 => {
                let sx = self.canvas.to_screen_x(vals[0].to_f64());
                let sy = self.canvas.to_screen_y(vals[1].to_f64());
                Self::emit_host_cmd(vm, "dot", vec![sx, sy, 1.5], String::new());
                Ok(Some(chain_or_void()))
            }
            "dot" => {
                let (sx, sy, r) = match vals.len() {
                    0 => (self.canvas.turtle.x, self.canvas.turtle.y, 4.0),
                    1 => (
                        self.canvas.turtle.x,
                        self.canvas.turtle.y,
                        vals[0].to_f64().max(0.5),
                    ),
                    2 => (
                        self.canvas.to_screen_x(vals[0].to_f64()),
                        self.canvas.to_screen_y(vals[1].to_f64()),
                        4.0,
                    ),
                    _ => (
                        self.canvas.to_screen_x(vals[0].to_f64()),
                        self.canvas.to_screen_y(vals[1].to_f64()),
                        vals[2].to_f64().max(0.5),
                    ),
                };
                Self::emit_host_cmd(vm, "dot", vec![sx, sy, r], String::new());
                Ok(Some(chain_or_void()))
            }
            "line" if vals.len() >= 4 => {
                let x1 = self.canvas.to_screen_x(vals[0].to_f64());
                let y1 = self.canvas.to_screen_y(vals[1].to_f64());
                let x2 = self.canvas.to_screen_x(vals[2].to_f64());
                let y2 = self.canvas.to_screen_y(vals[3].to_f64());
                Self::emit_host_cmd(vm, "line", vec![x1, y1, x2, y2], String::new());
                Ok(Some(chain_or_void()))
            }
            "rect" if vals.len() >= 4 => {
                let sx = self.canvas.to_screen_x(vals[0].to_f64());
                let sy = self.canvas.to_screen_y(vals[1].to_f64());
                let rw = vals[2].to_f64();
                let rh = vals[3].to_f64();
                if vals.len() >= 5 {
                    let radius = vals[4].to_f64().max(0.0);
                    Self::emit_host_cmd(vm, "rect", vec![sx, sy, rw, rh, radius], String::new());
                } else {
                    Self::emit_host_cmd(vm, "rect", vec![sx, sy, rw, rh], String::new());
                }
                Ok(Some(chain_or_void()))
            }
            "circle" if !vals.is_empty() => {
                if vals.len() >= 3 {
                    let sx = self.canvas.to_screen_x(vals[0].to_f64());
                    let sy = self.canvas.to_screen_y(vals[1].to_f64());
                    let r = vals[2].to_f64().abs();
                    Self::emit_host_cmd(vm, "circle", vec![sx, sy, r], String::new());
                } else {
                    let r = vals[0].to_f64();
                    let extent = vals.get(1).map(|v| v.to_f64()).unwrap_or(360.0);
                    self.turtle_draw_tangent_circle(vm, r, extent);
                }
                Ok(Some(chain_or_void()))
            }
            "ellipse" if vals.len() >= 4 => {
                let sx = self.canvas.to_screen_x(vals[0].to_f64());
                let sy = self.canvas.to_screen_y(vals[1].to_f64());
                let rx = vals[2].to_f64().abs();
                let ry = vals[3].to_f64().abs();
                Self::emit_host_cmd(vm, "ellipse", vec![sx, sy, rx, ry], String::new());
                Ok(Some(chain_or_void()))
            }
            "arc" if vals.len() >= 5 => {
                let sx = self.canvas.to_screen_x(vals[0].to_f64());
                let sy = self.canvas.to_screen_y(vals[1].to_f64());
                let r = vals[2].to_f64().abs();
                let start = vals[3].to_f64();
                let sweep = vals[4].to_f64();
                let (screen_start, screen_sweep) = if self.canvas.coord.y_up {
                    (-start, -sweep)
                } else {
                    (start, sweep)
                };
                Self::emit_host_cmd(
                    vm,
                    "arc",
                    vec![sx, sy, r, screen_start, screen_sweep],
                    String::new(),
                );
                Ok(Some(chain_or_void()))
            }
            "bezier" | "quadraticBezier" if vals.len() >= 6 => {
                if vals.len() >= 8 {
                    let x1 = self.canvas.to_screen_x(vals[0].to_f64());
                    let y1 = self.canvas.to_screen_y(vals[1].to_f64());
                    let cx1 = self.canvas.to_screen_x(vals[2].to_f64());
                    let cy1 = self.canvas.to_screen_y(vals[3].to_f64());
                    let cx2 = self.canvas.to_screen_x(vals[4].to_f64());
                    let cy2 = self.canvas.to_screen_y(vals[5].to_f64());
                    let x2 = self.canvas.to_screen_x(vals[6].to_f64());
                    let y2 = self.canvas.to_screen_y(vals[7].to_f64());
                    Self::emit_host_cmd(
                        vm,
                        "bezier",
                        vec![x1, y1, cx1, cy1, cx2, cy2, x2, y2],
                        String::new(),
                    );
                } else {
                    let x1 = self.canvas.to_screen_x(vals[0].to_f64());
                    let y1 = self.canvas.to_screen_y(vals[1].to_f64());
                    let cx = self.canvas.to_screen_x(vals[2].to_f64());
                    let cy = self.canvas.to_screen_y(vals[3].to_f64());
                    let x2 = self.canvas.to_screen_x(vals[4].to_f64());
                    let y2 = self.canvas.to_screen_y(vals[5].to_f64());
                    Self::emit_host_cmd(vm, "qbezier", vec![x1, y1, cx, cy, x2, y2], String::new());
                }
                Ok(Some(chain_or_void()))
            }
            "vertex" if vals.len() >= 2 => {
                let sx = self.canvas.to_screen_x(vals[0].to_f64());
                let sy = self.canvas.to_screen_y(vals[1].to_f64());
                self.canvas.turtle.fill_polygon.push([sx, sy]);
                Ok(Some(chain_or_void()))
            }
            "text" | "write" if !vals.is_empty() => {
                let content = match &vals[0] {
                    Value::String(s) => s.clone(),
                    v => v.format_for_stdout(),
                };
                if is_turtle_chain {
                    let sx = self.canvas.turtle.x;
                    let sy = self.canvas.turtle.y;
                    if let Some(col_val) = vals.get(1) {
                        let (r, g, b, a, css) = self.canvas.resolve_goc_color(col_val);
                        Self::emit_host_cmd(vm, "fill", vec![r, g, b, a], css);
                    }
                    let size = vals
                        .get(2)
                        .map(|v| v.to_f64().max(8.0))
                        .unwrap_or(16.0);
                    Self::emit_host_cmd(vm, "text", vec![sx, sy, size], content);
                    return Ok(Some(chain_or_void()));
                }
                let (sx, sy, size) = match vals.len() {
                    1 => (self.canvas.turtle.x, self.canvas.turtle.y, 16.0),
                    2 => (
                        self.canvas.turtle.x,
                        self.canvas.turtle.y,
                        vals[1].to_f64().max(8.0),
                    ),
                    3 => (
                        self.canvas.to_screen_x(vals[1].to_f64()),
                        self.canvas.to_screen_y(vals[2].to_f64()),
                        16.0,
                    ),
                    _ => (
                        self.canvas.to_screen_x(vals[1].to_f64()),
                        self.canvas.to_screen_y(vals[2].to_f64()),
                        vals[3].to_f64().max(8.0),
                    ),
                };
                Self::emit_host_cmd(vm, "text", vec![sx, sy, size], content);
                Ok(Some(chain_or_void()))
            }

            // ── 3.5 GoC 风格居中图元（以海龟当前坐标为中心） ──
            "o" if !vals.is_empty() => {
                let radius = vals[0].to_f64().abs();
                if let Some(col_val) = vals.get(1) {
                    let (r, g, b, a, css) = self.canvas.resolve_goc_color(col_val);
                    Self::emit_host_cmd(vm, "stroke", vec![r, g, b, a], css);
                }
                Self::emit_host_cmd(vm, "noFill", vec![], String::new());
                Self::emit_host_cmd(
                    vm,
                    "circle",
                    vec![self.canvas.turtle.x, self.canvas.turtle.y, radius],
                    String::new(),
                );
                Ok(Some(chain_or_void()))
            }
            "oo" if !vals.is_empty() => {
                let radius = vals[0].to_f64().abs();
                let mut restore_color: Option<(f64, f64, f64, f64, String)> = None;
                if let Some(col_val) = vals.get(1) {
                    let c = self.canvas.resolve_goc_color(col_val);
                    Self::emit_host_cmd(vm, "fill", vec![c.0, c.1, c.2, c.3], c.4.clone());
                    restore_color = Some(c);
                }
                Self::emit_host_cmd(vm, "noStroke", vec![], String::new());
                Self::emit_host_cmd(
                    vm,
                    "circle",
                    vec![self.canvas.turtle.x, self.canvas.turtle.y, radius],
                    String::new(),
                );
                if let Some(c) = restore_color {
                    Self::emit_host_cmd(vm, "stroke", vec![c.0, c.1, c.2, c.3], c.4);
                }
                Ok(Some(chain_or_void()))
            }
            "r" if vals.len() >= 2 => {
                let rw = vals[0].to_f64().abs();
                let rh = vals[1].to_f64().abs();
                if let Some(col_val) = vals.get(2) {
                    let (r, g, b, a, css) = self.canvas.resolve_goc_color(col_val);
                    Self::emit_host_cmd(vm, "stroke", vec![r, g, b, a], css);
                }
                Self::emit_host_cmd(vm, "noFill", vec![], String::new());
                Self::emit_host_cmd(
                    vm,
                    "rect",
                    vec![
                        self.canvas.turtle.x - rw / 2.0,
                        self.canvas.turtle.y - rh / 2.0,
                        rw,
                        rh,
                    ],
                    String::new(),
                );
                Ok(Some(chain_or_void()))
            }
            "rr" if vals.len() >= 2 => {
                let rw = vals[0].to_f64().abs();
                let rh = vals[1].to_f64().abs();
                let mut restore_color: Option<(f64, f64, f64, f64, String)> = None;
                if let Some(col_val) = vals.get(2) {
                    let c = self.canvas.resolve_goc_color(col_val);
                    Self::emit_host_cmd(vm, "fill", vec![c.0, c.1, c.2, c.3], c.4.clone());
                    restore_color = Some(c);
                }
                Self::emit_host_cmd(vm, "noStroke", vec![], String::new());
                Self::emit_host_cmd(
                    vm,
                    "rect",
                    vec![
                        self.canvas.turtle.x - rw / 2.0,
                        self.canvas.turtle.y - rh / 2.0,
                        rw,
                        rh,
                    ],
                    String::new(),
                );
                if let Some(c) = restore_color {
                    Self::emit_host_cmd(vm, "stroke", vec![c.0, c.1, c.2, c.3], c.4);
                }
                Ok(Some(chain_or_void()))
            }
            "e" if vals.len() >= 2 => {
                let rx = vals[0].to_f64().abs();
                let ry = vals[1].to_f64().abs();
                if let Some(col_val) = vals.get(2) {
                    let (r, g, b, a, css) = self.canvas.resolve_goc_color(col_val);
                    Self::emit_host_cmd(vm, "stroke", vec![r, g, b, a], css);
                }
                Self::emit_host_cmd(vm, "noFill", vec![], String::new());
                self.emit_rotated_ellipse(vm, self.canvas.turtle.x, self.canvas.turtle.y, rx, ry);
                Ok(Some(chain_or_void()))
            }
            "ee" if vals.len() >= 2 => {
                let rx = vals[0].to_f64().abs();
                let ry = vals[1].to_f64().abs();
                let mut restore_color: Option<(f64, f64, f64, f64, String)> = None;
                if let Some(col_val) = vals.get(2) {
                    let c = self.canvas.resolve_goc_color(col_val);
                    Self::emit_host_cmd(vm, "fill", vec![c.0, c.1, c.2, c.3], c.4.clone());
                    restore_color = Some(c);
                }
                Self::emit_host_cmd(vm, "noStroke", vec![], String::new());
                self.emit_rotated_ellipse(vm, self.canvas.turtle.x, self.canvas.turtle.y, rx, ry);
                if let Some(c) = restore_color {
                    Self::emit_host_cmd(vm, "stroke", vec![c.0, c.1, c.2, c.3], c.4);
                }
                Ok(Some(chain_or_void()))
            }
            "a" if vals.len() >= 2 => {
                let radius = vals[0].to_f64().abs();
                let sweep = vals[1].to_f64();
                if let Some(col_val) = vals.get(2) {
                    let (r, g, b, a, css) = self.canvas.resolve_goc_color(col_val);
                    Self::emit_host_cmd(vm, "stroke", vec![r, g, b, a], css);
                }
                Self::emit_host_cmd(vm, "noFill", vec![], String::new());
                let start = -self.canvas.turtle.heading;
                Self::emit_host_cmd(
                    vm,
                    "arc",
                    vec![self.canvas.turtle.x, self.canvas.turtle.y, radius, start, -sweep],
                    String::new(),
                );
                Ok(Some(chain_or_void()))
            }
            "aa" if vals.len() >= 2 => {
                let radius = vals[0].to_f64().abs();
                let sweep = vals[1].to_f64();
                // 3 参数为 aa(r, angle, color)，4 参数为 aa(r, angle, steps, color)
                let col_opt = if vals.len() >= 4 { vals.get(3) } else { vals.get(2) };
                let mut restore_color: Option<(f64, f64, f64, f64, String)> = None;
                if let Some(col_val) = col_opt {
                    let c = self.canvas.resolve_goc_color(col_val);
                    Self::emit_host_cmd(vm, "fill", vec![c.0, c.1, c.2, c.3], c.4.clone());
                    restore_color = Some(c);
                }
                Self::emit_host_cmd(vm, "noStroke", vec![], String::new());
                let start = -self.canvas.turtle.heading;
                Self::emit_host_cmd(
                    vm,
                    "arc",
                    vec![self.canvas.turtle.x, self.canvas.turtle.y, radius, start, -sweep],
                    String::new(),
                );
                if let Some(c) = restore_color {
                    Self::emit_host_cmd(vm, "stroke", vec![c.0, c.1, c.2, c.3], c.4);
                }
                Ok(Some(chain_or_void()))
            }
            "picL" | "pic" | "soundL" | "sound" | "done" => Ok(Some(chain_or_void())),

            // ── 4. 海龟运动与显隐 ──
            "fd" | "forward" if !vals.is_empty() => {
                let d = vals[0].to_f64();
                self.turtle_move_distance(vm, d);
                Ok(Some(chain_or_void()))
            }
            "bk" | "backward" if !vals.is_empty() => {
                let d = vals[0].to_f64();
                self.turtle_move_distance(vm, -d);
                Ok(Some(chain_or_void()))
            }
            "lt" | "left" if !vals.is_empty() => {
                let deg = vals[0].to_f64();
                self.turtle_turn_delta(vm, deg);
                Ok(Some(chain_or_void()))
            }
            "rt" | "right" if !vals.is_empty() => {
                let deg = vals[0].to_f64();
                self.turtle_turn_delta(vm, -deg);
                Ok(Some(chain_or_void()))
            }
            "pu" | "penUp" | "penup" | "up" => {
                self.canvas.turtle.is_down = false;
                Ok(Some(chain_or_void()))
            }
            "pd" | "penDown" | "pendown" | "down" => {
                self.canvas.turtle.is_down = true;
                Ok(Some(chain_or_void()))
            }
            "goto" if vals.len() >= 2 => {
                let sx = self.canvas.to_screen_x(vals[0].to_f64());
                let sy = self.canvas.to_screen_y(vals[1].to_f64());
                self.turtle_move_to_screen(vm, sx, sy);
                Ok(Some(chain_or_void()))
            }
            "moveTo" if vals.len() >= 2 => {
                // GoC moveTo: 瞬移到目标坐标且不留笔迹
                let sx = self.canvas.to_screen_x(vals[0].to_f64());
                let sy = self.canvas.to_screen_y(vals[1].to_f64());
                self.canvas.turtle.x = sx;
                self.canvas.turtle.y = sy;
                self.emit_turtle_state(vm);
                Ok(Some(chain_or_void()))
            }
            "lineTo" if vals.len() >= 2 => {
                // GoC lineTo: 从当前位置画直线到目标坐标
                let sx = self.canvas.to_screen_x(vals[0].to_f64());
                let sy = self.canvas.to_screen_y(vals[1].to_f64());
                let prev_down = self.canvas.turtle.is_down;
                self.canvas.turtle.is_down = true;
                self.turtle_move_to_screen(vm, sx, sy);
                self.canvas.turtle.is_down = prev_down;
                Ok(Some(chain_or_void()))
            }
            "face" | "seth" | "setheading" if !vals.is_empty() => {
                let target = vals[0].to_f64();
                let delta = target - self.canvas.turtle.heading;
                self.canvas.turtle.heading = ((target % 360.0) + 360.0) % 360.0;
                vm.builtins.telemetry.record_turn(delta);
                self.emit_turtle_state(vm);
                Ok(Some(chain_or_void()))
            }
            "home" => {
                let ox = self.canvas.coord.origin_x;
                let oy = self.canvas.coord.origin_y;
                self.turtle_move_to_screen(vm, ox, oy);
                self.canvas.turtle.heading = 0.0;
                self.emit_turtle_state(vm);
                Ok(Some(chain_or_void()))
            }
            "bf" | "beginFill" => {
                self.canvas.turtle.filling = true;
                self.canvas.turtle.fill_polygon.clear();
                Ok(Some(chain_or_void()))
            }
            "ef" | "endFill" => {
                self.canvas.turtle.filling = false;
                let pts = std::mem::take(&mut self.canvas.turtle.fill_polygon);
                if pts.len() >= 3 {
                    let mut flat = Vec::with_capacity(pts.len() * 2);
                    for p in pts {
                        flat.push(p[0]);
                        flat.push(p[1]);
                    }
                    Self::emit_host_cmd(vm, "polygon", flat, String::new());
                }
                Ok(Some(chain_or_void()))
            }
            "show" | "showturtle" => {
                self.canvas.turtle.visible = true;
                self.emit_turtle_state(vm);
                Ok(Some(chain_or_void()))
            }
            "hide" | "hideturtle" => {
                self.canvas.turtle.visible = false;
                self.emit_turtle_state(vm);
                Ok(Some(chain_or_void()))
            }
            "speed" if !vals.is_empty() => {
                let s = vals[0].to_i64().clamp(0, 10) as i32;
                self.canvas.turtle_speed = s;
                Ok(Some(chain_or_void()))
            }

            // ── 5. 动画节拍 ──
            "delay" => {
                let ms = if !vals.is_empty() {
                    vals[0].to_f64().max(0.0).round() as u32
                } else {
                    0
                };
                Self::host_sleep_ms(vm, ms);
                Ok(Some(chain_or_void()))
            }
            "wait" => {
                let ms = if !vals.is_empty() {
                    let sec = vals[0].to_f64().max(0.0);
                    (sec * 1000.0).round().min(60_000.0) as u32
                } else {
                    0
                };
                Self::host_sleep_ms(vm, ms);
                Ok(Some(chain_or_void()))
            }
            "frame" => {
                Self::host_sleep_ms(vm, 16);
                Ok(Some(chain_or_void()))
            }

            // ── 6. 查询指令（有返回值，统一 get / is 前缀） ──
            "getX" | "xcor" => {
                let ux = self.canvas.from_screen_x(self.canvas.turtle.x);
                Ok(Some(Value::Double(ux)))
            }
            "getY" | "ycor" => {
                let uy = self.canvas.from_screen_y(self.canvas.turtle.y);
                Ok(Some(Value::Double(uy)))
            }
            "getFace" => Ok(Some(Value::Double(self.canvas.turtle.heading))),
            "getTime" => Ok(Some(Value::Int(vm.builtins.elapsed_ms()))),
            "getMX" | "getMouseX" => {
                let ux = self.canvas.from_screen_x(vm.builtins.input.mouse_x);
                Ok(Some(Value::Double(ux)))
            }
            "getMY" | "getMouseY" => {
                let uy = self.canvas.from_screen_y(vm.builtins.input.mouse_y);
                Ok(Some(Value::Double(uy)))
            }
            "isPress" | "isMouseDown" => Ok(Some(Value::Bool(vm.builtins.input.mouse_down))),
            "isClick" => {
                let clicked = vm.builtins.input.mouse_clicked;
                vm.builtins.input.mouse_clicked = false;
                Ok(Some(Value::Bool(clicked)))
            }
            "isKey" if !vals.is_empty() => {
                let arg = &vals[0];
                let pressed = match arg {
                    Value::String(ref s) => {
                        let norm = normalize_key_name(0, s);
                        vm.builtins.input.pressed_key_names.contains(&norm)
                    }
                    Value::Char(c) => {
                        let norm = normalize_key_name(0, &c.to_string());
                        vm.builtins.input.pressed_key_names.contains(&norm)
                    }
                    v => {
                        let code = v.to_i64() as i32;
                        if vm.builtins.input.pressed_keys.contains(&code) {
                            true
                        } else {
                            let norm = normalize_key_name(code, "");
                            !norm.is_empty()
                                && vm.builtins.input.pressed_key_names.contains(&norm)
                        }
                    }
                };
                Ok(Some(Value::Bool(pressed)))
            }
            "getKey" => {
                let name = std::mem::take(&mut vm.builtins.input.last_key_name);
                Ok(Some(Value::String(name)))
            }

            _ => Ok(None),
        }
    }

    pub fn call_music_method(
        &mut self,
        vm: &mut VirtualMachine,
        method: &str,
        vals: &[Value],
        span: Span,
    ) -> Result<Value, Diagnostic> {
        let beat_ms = 60000.0 / self.canvas.music_bpm.max(20.0);

        match method {
            "tempo" => {
                if let Some(v) = vals.first() {
                    let bpm = v.to_f64().clamp(20.0, 360.0);
                    self.canvas.music_bpm = bpm;
                    Self::emit_host_cmd(vm, "music_tempo", vec![bpm], String::new());
                }
            }
            "tone" => {
                if let Some(v) = vals.first() {
                    let name = match v {
                        Value::String(s) => s.trim().to_lowercase(),
                        other => other.format_for_stdout().to_lowercase(),
                    };
                    Self::emit_host_cmd(vm, "music_tone", vec![], name);
                }
            }
            "vol" | "volume" => {
                if let Some(v) = vals.first() {
                    let vol = v.to_f64().clamp(0.0, 100.0);
                    Self::emit_host_cmd(vm, "music_vol", vec![vol], String::new());
                }
            }
            "load" => {
                if vals.len() >= 2 {
                    let path = match &vals[0] {
                        Value::String(s) => s.clone(),
                        other => other.format_for_stdout(),
                    };
                    let id_str = match &vals[1] {
                        Value::String(s) => s.clone(),
                        other => other.format_for_stdout(),
                    };
                    #[cfg(target_arch = "wasm32")]
                    if !vm.is_recording_mode() {
                        let stdout = vm.builtins.flush_stdout();
                        let draw_cmds = vm.builtins.flush_draw_commands();
                        let draws_json = suanxincpp_core::json::draw_commands_json(&draw_cmds);
                        let line = vm.current_line;
                        let frames = vm.get_visual_call_stack();
                        let stack_json = suanxincpp_core::json::call_stack_json(&frames);
                        let _ = trigger_host_load_asset(
                            "music",
                            &path,
                            &id_str,
                            &stdout,
                            &draws_json,
                            line,
                            &stack_json,
                        );
                    }
                    self.register_music_track(id_str.clone());
                    let payload = suanxincpp_core::json::str_pair_json(&path, &id_str);
                    Self::emit_host_cmd(vm, "music_load", vec![], payload);
                }
            }
            "pause" => {
                let id_str = vals
                    .first()
                    .map(|v| match v {
                        Value::String(s) => s.clone(),
                        other => other.format_for_stdout(),
                    })
                    .unwrap_or_default();
                Self::emit_host_cmd(vm, "music_pause", vec![], id_str);
            }
            "stop" => {
                let id_str = vals
                    .first()
                    .map(|v| match v {
                        Value::String(s) => s.clone(),
                        other => other.format_for_stdout(),
                    })
                    .unwrap_or_default();
                Self::emit_host_cmd(vm, "music_stop", vec![], id_str);
            }
            "sfx" => {
                if let Some(v) = vals.first() {
                    let name = match v {
                        Value::String(s) => s.trim().to_lowercase(),
                        other => other.format_for_stdout().to_lowercase(),
                    };
                    Self::emit_host_cmd(vm, "music_sfx", vec![], name);
                }
            }
            "beep" => {
                if let Some(v) = vals.first() {
                    let dur_ms = vals
                        .get(1)
                        .map(|d| d.to_f64().clamp(15.0, 5000.0))
                        .unwrap_or(120.0);
                    if let Some(freq) = parse_pitch_to_freq(v) {
                        let label = v.format_for_stdout();
                        Self::emit_host_cmd(vm, "music_beep", vec![freq, dur_ms], label);
                    }
                }
            }
            "note" => {
                if let Some(v) = vals.first() {
                    let beats = vals.get(1).map(|b| b.to_f64().max(0.05)).unwrap_or(1.0);
                    let dur_ms = (beats * beat_ms).round();
                    if let Some(freq) = parse_pitch_to_freq(v) {
                        let label = v.format_for_stdout();
                        Self::emit_host_cmd(vm, "music_note", vec![freq, dur_ms], label);
                    }
                    Self::host_sleep_ms(vm, dur_ms as u32);
                }
            }
            "rest" => {
                let beats = vals.first().map(|b| b.to_f64().max(0.05)).unwrap_or(1.0);
                let dur_ms = (beats * beat_ms).round() as u32;
                Self::host_sleep_ms(vm, dur_ms);
            }
            "chord" => {
                if let Some(v) = vals.first() {
                    let notes_str = match v {
                        Value::String(s) => s.clone(),
                        other => other.format_for_stdout(),
                    };
                    let beats = vals.get(1).map(|b| b.to_f64().max(0.05)).unwrap_or(1.0);
                    let dur_ms = (beats * beat_ms).round();
                    let mut params = vec![dur_ms];
                    for tok in notes_str.split_whitespace() {
                        if let Some(freq) = parse_pitch_str(tok) {
                            params.push(freq);
                        }
                    }
                    if params.len() > 1 {
                        Self::emit_host_cmd(vm, "music_chord", params, notes_str);
                    }
                    Self::host_sleep_ms(vm, dur_ms as u32);
                }
            }
            "play" => {
                if let Some(v) = vals.first() {
                    let id_or_score = match v {
                        Value::String(s) => s.clone(),
                        other => other.format_for_stdout(),
                    };
                    let is_registered = self.has_music_track(&id_or_score);
                    let has_second_arg = vals.len() >= 2;
                    if is_registered || has_second_arg {
                        let loop_val = if has_second_arg {
                            if vals[1].to_f64() > 0.0 || vals[1].is_truthy() {
                                1.0
                            } else {
                                0.0
                            }
                        } else {
                            0.0
                        };
                        Self::emit_host_cmd(vm, "music_track_play", vec![loop_val], id_or_score);
                    } else {
                        let raw_tokens: Vec<&str> = id_or_score.split_whitespace().collect();
                        let mut items: Vec<(Option<f64>, f64, String)> = Vec::new();
                        for tok in raw_tokens {
                            if tok == "-" {
                                if let Some(last) = items.last_mut() {
                                    last.1 += 1.0;
                                }
                                continue;
                            }
                            let (pitch_part, beats) = if let Some(colon_idx) = tok.find(':') {
                                let p = &tok[..colon_idx];
                                let b = tok[colon_idx + 1..]
                                    .parse::<f64>()
                                    .unwrap_or(1.0)
                                    .max(0.05);
                                (p, b)
                            } else if tok.ends_with("/2") {
                                (&tok[..tok.len() - 2], 0.5)
                            } else if tok.ends_with("/4") {
                                (&tok[..tok.len() - 2], 0.25)
                            } else {
                                (tok, 1.0)
                            };
                            let freq = parse_pitch_str(pitch_part);
                            items.push((freq, beats, pitch_part.to_string()));
                        }
                        for (freq_opt, beats, label) in items {
                            let dur_ms = (beats * beat_ms).round();
                            if let Some(freq) = freq_opt {
                                Self::emit_host_cmd(vm, "music_note", vec![freq, dur_ms], label);
                            }
                            Self::host_sleep_ms(vm, dur_ms as u32);
                        }
                    }
                }
            }
            _ => {
                return Err(Diagnostic::error(
                    format!("未知的音乐指令 'music.{}'", method),
                    span,
                ));
            }
        }

        Ok(Value::String("__music_obj__".to_string()))
    }

    pub fn call_image_method(
        &mut self,
        vm: &mut VirtualMachine,
        method: &str,
        vals: &[Value],
        span: Span,
    ) -> Result<Value, Diagnostic> {
        match method {
            "load" => {
                if vals.len() >= 2 {
                    let path = match &vals[0] {
                        Value::String(s) => s.clone(),
                        other => other.format_for_stdout(),
                    };
                    let id_str = match &vals[1] {
                        Value::String(s) => s.clone(),
                        other => other.format_for_stdout(),
                    };

                    #[allow(unused_mut)]
                    let mut w = 100.0;
                    #[allow(unused_mut)]
                    let mut h = 100.0;

                    #[cfg(target_arch = "wasm32")]
                    if !vm.is_recording_mode() {
                        let stdout = vm.builtins.flush_stdout();
                        let draw_cmds = vm.builtins.flush_draw_commands();
                        let draws_json = suanxincpp_core::json::draw_commands_json(&draw_cmds);
                        let line = vm.current_line;
                        let frames = vm.get_visual_call_stack();
                        let stack_json = suanxincpp_core::json::call_stack_json(&frames);
                        if let Some(resp_json) = trigger_host_load_asset(
                            "image",
                            &path,
                            &id_str,
                            &stdout,
                            &draws_json,
                            line,
                            &stack_json,
                        ) {
                            let (nw, nh) = suanxincpp_core::json::parse_w_h(&resp_json);
                            if let Some(nw) = nw {
                                w = nw;
                            }
                            if let Some(nh) = nh {
                                h = nh;
                            }
                        }
                    }

                    self.register_image(id_str.clone(), w, h, path.clone());
                    let payload = suanxincpp_core::json::str_pair_json(&path, &id_str);
                    Self::emit_host_cmd(vm, "image_load", vec![w, h], payload);
                }
                Ok(Value::String("__image_obj__".to_string()))
            }
            "draw" => {
                if vals.len() >= 3 {
                    let id_str = match &vals[0] {
                        Value::String(s) => s.clone(),
                        other => other.format_for_stdout(),
                    };
                    let x = vals[1].to_f64();
                    let y = vals[2].to_f64();
                    let (default_w, default_h) = self.get_image_size(&id_str);
                    let w = vals
                        .get(3)
                        .map(|v| v.to_f64())
                        .filter(|v| *v > 0.0)
                        .unwrap_or(default_w.max(1.0));
                    let h = vals
                        .get(4)
                        .map(|v| v.to_f64())
                        .filter(|v| *v > 0.0)
                        .unwrap_or(default_h.max(1.0));
                    let angle = vals.get(5).map(|v| v.to_f64()).unwrap_or(0.0);

                    let sx = self.canvas.to_screen_x(x);
                    let sy = self.canvas.to_screen_y(y);

                    Self::emit_host_cmd(vm, "image_draw", vec![sx, sy, w, h, angle], id_str);
                }
                Ok(Value::String("__image_obj__".to_string()))
            }
            "getW" => {
                let id_str = vals
                    .first()
                    .map(|v| match v {
                        Value::String(s) => s.clone(),
                        other => other.format_for_stdout(),
                    })
                    .unwrap_or_default();
                let (w, _) = self.get_image_size(&id_str);
                Ok(Value::Double(w))
            }
            "getH" => {
                let id_str = vals
                    .first()
                    .map(|v| match v {
                        Value::String(s) => s.clone(),
                        other => other.format_for_stdout(),
                    })
                    .unwrap_or_default();
                let (_, h) = self.get_image_size(&id_str);
                Ok(Value::Double(h))
            }
            _ => Err(Diagnostic::error(
                format!("未知的图片指令 'image.{}'", method),
                span,
            )),
        }
    }
}

impl VmExtension for CreativeExtension {
    /// 创意扩展在编译期告诉内核：哪些头文件、关键字、全局对象与内建类型属于创意语法。
    /// 内核本身不认识这些名字，因此核心包在没有创意扩展时完全等价于纯 C++ 解释器。
    fn lexer_hints(&self) -> ExtensionHints {
        ExtensionHints {
            headers: &["turtle.h", "turtle", "creative.h", "creative", "graphics.h", "graphics"],
            keywords: &[
                "canvas", "createCanvas", "screensize", "bg", "background", "bgcolor",
                "coord", "coordMode", "layer", "addLayer", "setLayer", "clearLayer", "clearAll",
                "setTurtleLayer", "cav", "noStroke", "noFill", "bezier", "quadraticBezier",
                "vertex", "fd", "forward", "bk", "backward", "lt", "left", "rt", "right",
                "pu", "penUp", "penup", "up", "pd", "penDown", "pendown", "down",
                "goto", "moveTo", "lineTo", "face", "seth", "setheading", "home",
                "bf", "beginFill", "ef", "endFill", "show", "showturtle", "hide", "hideturtle",
                "speed", "frame", "getFace", "getTime", "getMX", "getMY",
                "getMouseX", "getMouseY", "isPress", "isMouseDown", "isClick", "isKey", "getKey",
                "xcor", "ycor", "circle", "arc", "ellipse", "rect", "line", "point", "text",
                "write", "dot", "delay", "wait", "width", "strokeWeight", "pensize", "pencolor",
                "color", "stroke", "fill", "oo", "rr", "ee", "aa",
            ],
            object_tags: &["t", "music", "mu", "image", "img"],
            type_names: &["turtle", "pen"],
        }
    }

    fn declared_type_object_tag(&self, type_name: &str) -> Option<String> {
        match type_name {
            "turtle" | "pen" => Some("__turtle_obj__".to_string()),
            _ => None,
        }
    }

    fn resolve_identifier(&self, name: &str) -> Option<Value> {
        match name {
            "CENTER" | "CARTESIAN" => Some(Value::Int(0)),
            "SCREEN" => Some(Value::Int(1)),
            "t" => Some(Value::String("__turtle_obj__".to_string())),
            "music" | "mu" => Some(Value::String("__music_obj__".to_string())),
            "image" | "img" => Some(Value::String("__image_obj__".to_string())),
            _ => None,
        }
    }

    fn try_call_global(
        &mut self,
        vm: &mut VirtualMachine,
        callee: &str,
        args: &[Value],
        span: Span,
    ) -> Result<Option<Value>, Diagnostic> {
        self.dispatch_creative_builtin(vm, callee, args, false, span)
    }

    fn try_call_method(
        &mut self,
        vm: &mut VirtualMachine,
        object_tag: &str,
        method: &str,
        args: &[Value],
        span: Span,
    ) -> Result<Option<Value>, Diagnostic> {
        match object_tag {
            "__music_obj__" => Ok(Some(self.call_music_method(vm, method, args, span)?)),
            "__image_obj__" => Ok(Some(self.call_image_method(vm, method, args, span)?)),
            "__turtle_obj__" => {
                if let Some(res) = self.dispatch_creative_builtin(vm, method, args, true, span)? {
                    Ok(Some(res))
                } else {
                    Err(Diagnostic::error(
                        format!("未知的绘图指令 't.{}'", method),
                        span,
                    ))
                }
            }
            _ => Ok(None),
        }
    }
}
