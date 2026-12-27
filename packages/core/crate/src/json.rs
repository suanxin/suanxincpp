//! 极简 JSON 输出器：只服务宿主调用通道（绘图指令批次、调用栈、素材载荷）。
//!
//! 历史上这里用 serde_json 生成 JSON 字符串交给前端 `JSON.parse`。为了把 JSON 库
//! 从 wasm 产物里去掉（约 40KB），改为手写输出；**输出的字段名与嵌套结构与 serde
//! 默认序列化完全一致**，前端解析代码无需改动。

use crate::builtins::DrawCommand;
use crate::wasm::VisualCallFrame;

/// 转义 JSON 字符串（与 serde_json 行为一致：控制字符走 \u00XX，斜杠不转义）
pub fn escape_str(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            '\u{08}' => out.push_str("\\b"),
            '\u{0c}' => out.push_str("\\f"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

/// 输出 JSON 数字：非有限值（NaN / Infinity）按 JSON 规范输出 null
fn push_num(out: &mut String, v: f64) {
    if v.is_finite() {
        if v == v.trunc() && v.abs() < 1e15 {
            out.push_str(&format!("{}", v as i64));
        } else {
            out.push_str(&format!("{}", v));
        }
    } else {
        out.push_str("null");
    }
}

fn push_params(out: &mut String, params: &[f64]) {
    out.push('[');
    for (i, p) in params.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        push_num(out, *p);
    }
    out.push(']');
}

fn push_points(out: &mut String, points: &[[f64; 2]]) {
    out.push('[');
    for (i, p) in points.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push('[');
        push_num(out, p[0]);
        out.push(',');
        push_num(out, p[1]);
        out.push(']');
    }
    out.push(']');
}

/// 单条绘图指令（与 serde 默认的外部标签枚举表示一致）
pub fn push_draw_command(out: &mut String, cmd: &DrawCommand) {
    match cmd {
        DrawCommand::CreateCanvas { width, height } => {
            out.push_str("{\"CreateCanvas\":{\"width\":");
            out.push_str(&width.to_string());
            out.push_str(",\"height\":");
            out.push_str(&height.to_string());
            out.push_str("}}");
        }
        DrawCommand::Background { r, g, b } => push_rgb(out, "Background", *r, *g, *b),
        DrawCommand::Fill { r, g, b } => push_rgb(out, "Fill", *r, *g, *b),
        DrawCommand::NoFill => out.push_str("\"NoFill\""),
        DrawCommand::Stroke { r, g, b } => push_rgb(out, "Stroke", *r, *g, *b),
        DrawCommand::StrokeWeight { weight } => {
            out.push_str("{\"StrokeWeight\":{\"weight\":");
            out.push_str(&weight.to_string());
            out.push_str("}}");
        }
        DrawCommand::NoStroke => out.push_str("\"NoStroke\""),
        DrawCommand::Line { x1, y1, x2, y2 } => {
            out.push_str("{\"Line\":{\"x1\":");
            push_num(out, *x1);
            out.push_str(",\"y1\":");
            push_num(out, *y1);
            out.push_str(",\"x2\":");
            push_num(out, *x2);
            out.push_str(",\"y2\":");
            push_num(out, *y2);
            out.push_str("}}");
        }
        DrawCommand::Rect { x, y, width, height } => {
            out.push_str("{\"Rect\":{\"x\":");
            out.push_str(&x.to_string());
            out.push_str(",\"y\":");
            out.push_str(&y.to_string());
            out.push_str(",\"width\":");
            out.push_str(&width.to_string());
            out.push_str(",\"height\":");
            out.push_str(&height.to_string());
            out.push_str("}}");
        }
        DrawCommand::Circle { x, y, radius } => {
            out.push_str("{\"Circle\":{\"x\":");
            out.push_str(&x.to_string());
            out.push_str(",\"y\":");
            out.push_str(&y.to_string());
            out.push_str(",\"radius\":");
            out.push_str(&radius.to_string());
            out.push_str("}}");
        }
        DrawCommand::Sector { x, y, radius, start_angle, sweep_angle } => {
            out.push_str("{\"Sector\":{\"x\":");
            out.push_str(&x.to_string());
            out.push_str(",\"y\":");
            out.push_str(&y.to_string());
            out.push_str(",\"radius\":");
            out.push_str(&radius.to_string());
            out.push_str(",\"start_angle\":");
            push_num(out, *start_angle);
            out.push_str(",\"sweep_angle\":");
            push_num(out, *sweep_angle);
            out.push_str("}}");
        }
        DrawCommand::Ellipse { x, y, rx, ry } => {
            out.push_str("{\"Ellipse\":{\"x\":");
            out.push_str(&x.to_string());
            out.push_str(",\"y\":");
            out.push_str(&y.to_string());
            out.push_str(",\"rx\":");
            out.push_str(&rx.to_string());
            out.push_str(",\"ry\":");
            out.push_str(&ry.to_string());
            out.push_str("}}");
        }
        DrawCommand::Point { x, y } => {
            out.push_str("{\"Point\":{\"x\":");
            out.push_str(&x.to_string());
            out.push_str(",\"y\":");
            out.push_str(&y.to_string());
            out.push_str("}}");
        }
        DrawCommand::Bezier { x1, y1, cx1, cy1, cx2, cy2, x2, y2 } => {
            out.push_str("{\"Bezier\":{\"x1\":");
            out.push_str(&x1.to_string());
            out.push_str(",\"y1\":");
            out.push_str(&y1.to_string());
            out.push_str(",\"cx1\":");
            out.push_str(&cx1.to_string());
            out.push_str(",\"cy1\":");
            out.push_str(&cy1.to_string());
            out.push_str(",\"cx2\":");
            out.push_str(&cx2.to_string());
            out.push_str(",\"cy2\":");
            out.push_str(&cy2.to_string());
            out.push_str(",\"x2\":");
            out.push_str(&x2.to_string());
            out.push_str(",\"y2\":");
            out.push_str(&y2.to_string());
            out.push_str("}}");
        }
        DrawCommand::QuadraticBezier { x1, y1, cx, cy, x2, y2 } => {
            out.push_str("{\"QuadraticBezier\":{\"x1\":");
            out.push_str(&x1.to_string());
            out.push_str(",\"y1\":");
            out.push_str(&y1.to_string());
            out.push_str(",\"cx\":");
            out.push_str(&cx.to_string());
            out.push_str(",\"cy\":");
            out.push_str(&cy.to_string());
            out.push_str(",\"x2\":");
            out.push_str(&x2.to_string());
            out.push_str(",\"y2\":");
            out.push_str(&y2.to_string());
            out.push_str("}}");
        }
        DrawCommand::Text { content, x, y } => {
            out.push_str("{\"Text\":{\"content\":");
            out.push_str(&escape_str(content));
            out.push_str(",\"x\":");
            out.push_str(&x.to_string());
            out.push_str(",\"y\":");
            out.push_str(&y.to_string());
            out.push_str("}}");
        }
        DrawCommand::Polygon { points } => {
            out.push_str("{\"Polygon\":{\"points\":");
            push_points(out, points);
            out.push_str("}}");
        }
        DrawCommand::Clear => out.push_str("\"Clear\""),
        DrawCommand::AddLayer { id, z_index } => {
            out.push_str("{\"AddLayer\":{\"id\":");
            out.push_str(&id.to_string());
            out.push_str(",\"z_index\":");
            out.push_str(&z_index.to_string());
            out.push_str("}}");
        }
        DrawCommand::SetLayer { id } => {
            out.push_str("{\"SetLayer\":{\"id\":");
            out.push_str(&id.to_string());
            out.push_str("}}");
        }
        DrawCommand::SetLayerZIndex { id, z_index } => {
            out.push_str("{\"SetLayerZIndex\":{\"id\":");
            out.push_str(&id.to_string());
            out.push_str(",\"z_index\":");
            out.push_str(&z_index.to_string());
            out.push_str("}}");
        }
        DrawCommand::SetTurtleLayer { id } => {
            out.push_str("{\"SetTurtleLayer\":{\"id\":");
            out.push_str(&id.to_string());
            out.push_str("}}");
        }
        DrawCommand::ClearLayer { id } => {
            out.push_str("{\"ClearLayer\":{\"id\":");
            out.push_str(&id.to_string());
            out.push_str("}}");
        }
        DrawCommand::ClearAll => out.push_str("\"ClearAll\""),
        DrawCommand::TurtleState { x, y, heading, visible, layer } => {
            out.push_str("{\"TurtleState\":{\"x\":");
            push_num(out, *x);
            out.push_str(",\"y\":");
            push_num(out, *y);
            out.push_str(",\"heading\":");
            push_num(out, *heading);
            out.push_str(",\"visible\":");
            out.push_str(if *visible { "true" } else { "false" });
            out.push_str(",\"layer\":");
            out.push_str(&layer.to_string());
            out.push_str("}}");
        }
        DrawCommand::HostSyscall { action, params, payload } => {
            out.push_str("{\"HostSyscall\":{\"action\":");
            out.push_str(&escape_str(action));
            out.push_str(",\"params\":");
            push_params(out, params);
            out.push_str(",\"payload\":");
            out.push_str(&escape_str(payload));
            out.push_str("}}");
        }
    }
}

fn push_rgb(out: &mut String, name: &str, r: i32, g: i32, b: i32) {
    out.push('{');
    out.push('"');
    out.push_str(name);
    out.push_str("\":{\"r\":");
    out.push_str(&r.to_string());
    out.push_str(",\"g\":");
    out.push_str(&g.to_string());
    out.push_str(",\"b\":");
    out.push_str(&b.to_string());
    out.push_str("}}");
}

/// 绘图指令批次 → JSON 数组字符串
pub fn draw_commands_json(cmds: &[DrawCommand]) -> String {
    let mut out = String::with_capacity(cmds.len() * 48 + 2);
    out.push('[');
    for (i, c) in cmds.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        push_draw_command(&mut out, c);
    }
    out.push(']');
    out
}

/// 结构化调用栈 → JSON 数组字符串（字段名与旧版 serde 输出一致）
pub fn call_stack_json(frames: &[VisualCallFrame]) -> String {
    let mut out = String::with_capacity(frames.len() * 64 + 2);
    out.push('[');
    for (i, f) in frames.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str("{\"function_name\":");
        out.push_str(&escape_str(&f.function_name));
        out.push_str(",\"line\":");
        out.push_str(&f.line.to_string());
        out.push_str(",\"locals\":[");
        for (j, (k, v)) in f.locals.iter().enumerate() {
            if j > 0 {
                out.push(',');
            }
            out.push('[');
            out.push_str(&escape_str(k));
            out.push(',');
            out.push_str(&escape_str(v));
            out.push(']');
        }
        out.push_str("]}");
    }
    out.push(']');
    out
}

/// 二元字符串载荷 → JSON 数组字符串（原 serde_json::to_string(&(a, b))）
pub fn str_pair_json(a: &str, b: &str) -> String {
    let mut out = String::with_capacity(a.len() + b.len() + 5);
    out.push('[');
    out.push_str(&escape_str(a));
    out.push(',');
    out.push_str(&escape_str(b));
    out.push(']');
    out
}

/// 从宿主返回的素材回包里取出 width / height（原 serde_json::from_str 的替代）
pub fn parse_w_h(json: &str) -> (Option<f64>, Option<f64>) {
    fn pick(json: &str, key: &str) -> Option<f64> {
        let pat = format!("\"{}\"", key);
        let start = json.find(&pat)? + pat.len();
        let rest = &json[start..];
        let colon = rest.find(':')?;
        let tail = &rest[colon + 1..];
        let num: String = tail
            .chars()
            .skip_while(|c| c.is_whitespace())
            .take_while(|c| c.is_ascii_digit() || *c == '.' || *c == '-' || *c == '+' || *c == 'e' || *c == 'E')
            .collect();
        num.parse::<f64>().ok()
    }
    (pick(json, "w"), pick(json, "h"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::builtins::DrawCommand;
    use crate::wasm::VisualCallFrame;

    #[test]
    fn unit_variants_are_bare_strings() {
        let cmds = vec![DrawCommand::Clear, DrawCommand::NoFill, DrawCommand::ClearAll];
        assert_eq!(draw_commands_json(&cmds), "[\"Clear\",\"NoFill\",\"ClearAll\"]");
    }

    #[test]
    fn struct_variants_keep_serde_field_names() {
        let cmds = vec![
            DrawCommand::Line { x1: 0.0, y1: 10.5, x2: 100.0, y2: -3.0 },
            DrawCommand::AddLayer { id: 2, z_index: 15 },
        ];
        let json = draw_commands_json(&cmds);
        assert!(json.contains("\"Line\":{\"x1\":0,\"y1\":10.5,\"x2\":100,\"y2\":-3}"), "{}", json);
        assert!(json.contains("\"AddLayer\":{\"id\":2,\"z_index\":15}"), "{}", json);
    }

    #[test]
    fn host_syscall_and_text_escape_correctly() {
        let cmds = vec![
            DrawCommand::HostSyscall {
                action: "line".to_string(),
                params: vec![1.0, 2.5],
                payload: "a\"b\\c\nd".to_string(),
            },
            DrawCommand::Text { content: "他说\"好\"".to_string(), x: 1, y: 2 },
        ];
        let json = draw_commands_json(&cmds);
        assert!(json.contains("\"action\":\"line\""), "{}", json);
        assert!(json.contains("\"payload\":\"a\\\"b\\\\c\\nd\""), "{}", json);
        assert!(json.contains("\"content\":\"他说\\\"好\\\"\""), "{}", json);
    }

    #[test]
    fn polygon_points_and_non_finite_numbers() {
        let cmds = vec![
            DrawCommand::Polygon { points: vec![[0.0, 0.0], [10.0, -5.5]] },
            DrawCommand::Circle { x: 1, y: 2, radius: 3 },
        ];
        let json = draw_commands_json(&cmds);
        assert!(json.contains("\"points\":[[0,0],[10,-5.5]]"), "{}", json);
        let nan = draw_commands_json(&[DrawCommand::HostSyscall {
            action: "x".to_string(),
            params: vec![f64::NAN],
            payload: String::new(),
        }]);
        assert!(nan.contains("null"), "NaN 应输出为 null: {}", nan);
    }

    #[test]
    fn call_stack_shape_matches_visual_frames() {
        let frames = vec![VisualCallFrame {
            function_name: "main".to_string(),
            line: 7,
            locals: vec![("a".to_string(), "1".to_string())],
        }];
        assert_eq!(
            call_stack_json(&frames),
            "[{\"function_name\":\"main\",\"line\":7,\"locals\":[[\"a\",\"1\"]]}]"
        );
    }

    #[test]
    fn payload_pair_and_asset_parse() {
        assert_eq!(str_pair_json("bgm.mp3", "track1"), "[\"bgm.mp3\",\"track1\"]");
        let (w, h) = parse_w_h("{\"w\":320,\"h\":240.5,\"success\":true}");
        assert_eq!(w, Some(320.0));
        assert_eq!(h, Some(240.5));
        assert_eq!(parse_w_h("not json"), (None, None));
    }
}
