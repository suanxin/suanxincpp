use suanxincpp_core::lexer::Lexer;
use suanxincpp_core::parser::Parser;
use suanxincpp_core::vm::{Value, VirtualMachine, VmExtension};
use suanxincpp_core::builtins::MockEvent;
use suanxincpp_creative::CreativeExtension;

fn create_vm(source: &str) -> VirtualMachine {
    // 创意语法提示与扩展由创意包提供，核心解释器不再内置任何创意关键字
    let hints = CreativeExtension::new().lexer_hints();
    let mut lexer = Lexer::with_hints(source, hints);
    let tokens = lexer.tokenize().expect("词法解析失败");
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens)
        .with_header_info(header_info)
        .with_extension_types(hints.type_names);
    let program = parser.parse_program().expect("语法解析失败");
    let mut vm = VirtualMachine::new(program, None)
        .with_extension(Box::new(CreativeExtension::new()));
    vm.initialize().expect("初始化失败");
    vm
}

#[test]
fn test_clockwise_square_invariants() {
    let code = r#"
        #include <turtle.h>
        int main() {
            turtle t;
            for (int i = 0; i < 4; i++) {
                t.fd(100);
                t.rt(90);
            }
            return 0;
        }
    "#;
    let mut vm = create_vm(code);
    vm.run_slice(100_000);

    let telem = vm.get_geometric_telemetry();
    assert!(telem.is_closed, "顺时针正方形应闭合，位移: {}", telem.displacement);
    assert!(telem.displacement <= 2.5, "位移应在容差内");
    assert_eq!(telem.total_line_count, 4, "总线段应为 4");
    assert_eq!(telem.unique_edge_count, 4, "独立边应为 4");
    assert_eq!(telem.overlap_ratio, 1.0, "重合系数应为 1.0");
    assert_eq!(telem.winding_number.abs(), 1.0, "正多边形卷绕数绝对值必须为 1.0");
    assert!((telem.bounding_box.aspect_ratio - 1.0).abs() <= 0.05, "正方形长宽比应约为 1.0");
}

#[test]
fn test_counter_clockwise_square_invariants() {
    let code = r#"
        #include <turtle.h>
        int main() {
            turtle t;
            for (int i = 0; i < 4; i++) {
                t.fd(100);
                t.lt(90);
            }
            return 0;
        }
    "#;
    let mut vm = create_vm(code);
    vm.run_slice(100_000);

    let telem = vm.get_geometric_telemetry();
    assert!(telem.is_closed, "逆时针正方形应闭合，位移: {}", telem.displacement);
    assert_eq!(telem.total_line_count, 4);
    assert_eq!(telem.unique_edge_count, 4);
    assert_eq!(telem.overlap_ratio, 1.0);
    assert_eq!(telem.winding_number, 1.0, "逆时针左转卷绕数应为 +1.0");
    assert!((telem.bounding_box.aspect_ratio - 1.0).abs() <= 0.05);
}

#[test]
fn test_loop_12_times_square_deduplication() {
    let code = r#"
        #include <turtle.h>
        int main() {
            turtle t;
            // 循环 12 次转 90 度，绕正方形跑了 3 圈
            for (int i = 0; i < 12; i++) {
                t.fd(100);
                t.rt(90);
            }
            return 0;
        }
    "#;
    let mut vm = create_vm(code);
    vm.run_slice(100_000);

    let telem = vm.get_geometric_telemetry();
    assert!(telem.is_closed, "跑 3 圈正方形应闭合");
    assert_eq!(telem.total_line_count, 12, "总绘制线段数应为 12");
    assert_eq!(telem.unique_edge_count, 4, "共线去重合并后独立边数必须为 4");
    assert_eq!(telem.overlap_ratio, 3.0, "重复重叠系数必须为 3.0 (12 / 4)");
    assert_eq!(telem.winding_number.abs(), 3.0, "跑 3 圈卷绕数绝对值必须为 3.0");
    assert_eq!(telem.abs_turn_angle_sum, 1080.0, "累计转向角和必须为 1080 度");
}

#[test]
fn test_five_pointed_star_invariants() {
    let code = r#"
        #include <turtle.h>
        int main() {
            turtle t;
            // 五角星：每次右转 144 度，共 5 次
            for (int i = 0; i < 5; i++) {
                t.fd(100);
                t.rt(144);
            }
            return 0;
        }
    "#;
    let mut vm = create_vm(code);
    vm.run_slice(100_000);

    let telem = vm.get_geometric_telemetry();
    assert!(telem.is_closed, "五角星应闭合");
    assert_eq!(telem.total_line_count, 5);
    assert_eq!(telem.unique_edge_count, 5);
    assert_eq!(telem.winding_number.abs(), 2.0, "五角星拓扑卷绕数绝对值必须为 2.0");
    assert_eq!(telem.abs_turn_angle_sum, 720.0, "五角星累计转向角必须为 720 度");
}

#[test]
fn test_variable_inspector() {
    let code = r#"
        #include <iostream>
        #include <string>
        using namespace std;

        int score = 100;
        double hp = 98.5;
        bool is_alive = true;
        string player_name = "alex";

        int main() {
            score += 50;
            hp -= 10.0;
            return 0;
        }
    "#;
    let mut vm = create_vm(code);
    vm.run_slice(100_000);

    assert_eq!(vm.get_variable_value("score"), Some(Value::Int(150)));
    assert_eq!(vm.get_variable_value("hp"), Some(Value::Double(88.5)));
    assert_eq!(vm.get_variable_value("is_alive"), Some(Value::Bool(true)));
    assert_eq!(vm.get_variable_value("player_name"), Some(Value::String("alex".to_string())));
    assert_eq!(vm.get_variable_value("not_exist"), None);

    let vars = vm.read_variables(&[
        "score".to_string(),
        "hp".to_string(),
        "is_alive".to_string(),
        "player_name".to_string(),
    ]);
    assert_eq!(vars.get("score"), Some(&Value::Int(150)));
    assert_eq!(vars.get("hp"), Some(&Value::Double(88.5)));
}

#[test]
fn test_headless_mock_event_and_step_frames() {
    let code = r#"
        #include <iostream>
        using namespace std;

        int x = 0;
        int score = 0;

        void update() {
            if (isKey(39)) { // ArrowRight，创意扩展的按键查询接口
                x += 10;
                score += 1;
            }
        }

        int main() {
            return 0;
        }
    "#;
    let mut vm = create_vm(code);

    // 1. 模拟按下向右箭头键 (ArrowRight)
    vm.inject_mock_event(MockEvent::KeyDown {
        key_code: "ArrowRight".to_string(),
    });

    // 2. 步进 3 帧
    let stepped = vm.step_frames(3).expect("步进失败");
    assert_eq!(stepped, 3);
    assert_eq!(vm.get_variable_value("x"), Some(Value::Int(30)));
    assert_eq!(vm.get_variable_value("score"), Some(Value::Int(3)));

    // 3. 模拟松开按键 (ArrowRight)
    vm.inject_mock_event(MockEvent::KeyUp {
        key_code: "ArrowRight".to_string(),
    });

    // 4. 再步进 2 帧，状态不应再增加
    let stepped2 = vm.step_frames(2).expect("步进失败");
    assert_eq!(stepped2, 2);
    assert_eq!(vm.get_variable_value("x"), Some(Value::Int(30)));
    assert_eq!(vm.get_variable_value("score"), Some(Value::Int(3)));
}
