use suanxincpp_core::builtins::{DrawCommand, MockEvent};
use suanxincpp_core::engine_mode::EngineMode;
use suanxincpp_core::lexer::Lexer;
use suanxincpp_core::parser::Parser;
use suanxincpp_core::vm::{StepResult, VirtualMachine, VmExtension};
use suanxincpp_creative::CreativeExtension;

fn run_creative(source: &str) -> (String, StepResult, Vec<DrawCommand>, VirtualMachine) {
    // 创意语法提示由扩展包提供，核心解释器不再内置任何创意关键字
    let hints = CreativeExtension::new().lexer_hints();
    let mut lexer = Lexer::with_hints(source, hints);
    let tokens = lexer.tokenize().expect("词法解析失败");
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens)
        .with_header_info(header_info)
        .with_extension_types(hints.type_names);
    let program = parser.parse_program().expect("语法解析失败");
    let mut vm = VirtualMachine::new_with_mode(program, None, EngineMode::Auto)
        .with_extension(Box::new(CreativeExtension::new()));
    vm.initialize().expect("全局初始化失败");
    let res = vm.run_slice(200_000);
    let stdout = vm.builtins.flush_stdout();
    let draws = vm.builtins.flush_draw_commands();
    (stdout, res, draws, vm)
}

#[test]
fn test_canvas_coord_layers_and_styles() {
    let code = r##"
        #include <creative.h>
        int main() {
            canvas(800, 600);
            bg("#0f172a");
            coord(SCREEN);
            layer(2, 15);
            color(255, 100, 50, 128);
            stroke("cyan");
            fill(30, 144, 255);
            width(4);
            rect(10, 20, 100, 50, 8);
            noFill();
            circle(200, 150, 40);
            noStroke();
            ellipse(300, 200, 60, 30);
            arc(400, 200, 50, 0, 180);
            dot(50, 60, 6);
            bezier(0, 0, 50, 100, 100, 0);
            bezier(0, 0, 20, 80, 80, 80, 100, 0);
            text("Hello", 10, 30, 20);
            clear(2);
            clear();
            return 0;
        }
    "##;
    let (_out, res, draws, vm) = run_creative(code);
    assert_eq!(vm.effective_mode, EngineMode::Creative);
    assert_eq!(res, StepResult::Finished(0));

    let actions: Vec<&str> = draws
        .iter()
        .filter_map(|d| match d {
            DrawCommand::HostSyscall { action, .. } => Some(action.as_str()),
            _ => None,
        })
        .collect();

    assert!(actions.contains(&"canvas"));
    assert!(actions.contains(&"bg"));
    assert!(actions.contains(&"layer"));
    assert!(actions.contains(&"color"));
    assert!(actions.contains(&"stroke"));
    assert!(actions.contains(&"fill"));
    assert!(actions.contains(&"width"));
    assert!(actions.contains(&"rect"));
    assert!(actions.contains(&"noFill"));
    assert!(actions.contains(&"circle"));
    assert!(actions.contains(&"noStroke"));
    assert!(actions.contains(&"ellipse"));
    assert!(actions.contains(&"arc"));
    assert!(actions.contains(&"dot"));
    assert!(actions.contains(&"qbezier"));
    assert!(actions.contains(&"bezier"));
    assert!(actions.contains(&"text"));
    assert!(actions.contains(&"clear"));

    let color_cmd = draws
        .iter()
        .find(|d| matches!(d, DrawCommand::HostSyscall { action, .. } if action == "color"))
        .unwrap();
    if let DrawCommand::HostSyscall { params, .. } = color_cmd {
        assert!((params[3] - 128.0 / 255.0).abs() < 1e-4);
    }

    let clears: Vec<&Vec<f64>> = draws
        .iter()
        .filter_map(|d| match d {
            DrawCommand::HostSyscall { action, params, .. } if action == "clear" => Some(params),
            _ => None,
        })
        .collect();
    assert_eq!(clears.len(), 2);
    assert_eq!(clears[0], &vec![2.0]);
    assert!(clears[1].is_empty());
}

#[test]
fn test_turtle_global_and_t_chaining_and_polygon_fill() {
    let code = r#"
        int main() {
            canvas(600, 400);
            speed(10);
            show();
            bf();
            t.color("gold").width(2).fd(100).lt(90).forward(50);
            left(90);
            bk(-100);
            ef();

            double x = getX();
            double y = getY();
            double f = getFace();
            printf("%.0f %.0f %.0f\n", x, y, f);

            t.pu().goto(10, 20).pd().face(45).hide();
            printf("%.0f %.0f %.0f\n", t.getX(), t.getY(), t.getFace());

            home();
            printf("%.0f %.0f %.0f\n", getX(), getY(), getFace());

            beginFill();
            vertex(0, 0);
            vertex(40, 0);
            vertex(20, 40);
            endFill();

            circle(30);
            return 0;
        }
    "#;
    let (stdout, res, draws, _vm) = run_creative(code);
    assert_eq!(res, StepResult::Finished(0));
    let lines: Vec<&str> = stdout.trim().lines().collect();
    assert_eq!(lines[0], "0 50 180");
    assert_eq!(lines[1], "10 20 45");
    assert_eq!(lines[2], "0 0 0");

    let poly_count = draws
        .iter()
        .filter(|d| matches!(d, DrawCommand::HostSyscall { action, .. } if action == "polygon"))
        .count();
    assert_eq!(poly_count, 2);
}

#[test]
fn test_music_and_mu_prefixes() {
    let code = r#"
        int main() {
            music.tempo(120);
            music.tone("guzheng");
            music.vol(80);
            music.note("C4", 1);
            mu.note("5+", 0.5);
            mu.beep(440, 80);
            mu.sfx("coin");
            mu.chord("C4 E4 G4", 1);
            mu.play("1 1 5 5 6 6 5 - 0 1/2");
            mu.rest(0.5);
            mu.stop();
            return 0;
        }
    "#;
    let (_out, res, draws, vm) = run_creative(code);
    assert_eq!(vm.effective_mode, EngineMode::Creative);
    assert_eq!(res, StepResult::Finished(0));

    let note_cmds: Vec<&Vec<f64>> = draws
        .iter()
        .filter_map(|d| match d {
            DrawCommand::HostSyscall { action, params, .. } if action == "music_note" => Some(params),
            _ => None,
        })
        .collect();
    assert_eq!(note_cmds.len(), 10);
    assert!((note_cmds[0][0] - 261.63).abs() < 0.2);
    assert_eq!(note_cmds[0][1], 500.0);
    assert_eq!(note_cmds[8][1], 1000.0);
    assert_eq!(note_cmds[9][1], 250.0);

    assert!(draws.iter().any(|d| matches!(d, DrawCommand::HostSyscall { action, payload, .. } if action == "music_tone" && payload == "guzheng")));
    assert!(draws.iter().any(|d| matches!(d, DrawCommand::HostSyscall { action, payload, .. } if action == "music_sfx" && payload == "coin")));
    assert!(draws.iter().any(|d| matches!(d, DrawCommand::HostSyscall { action, .. } if action == "music_beep")));
    assert!(draws.iter().any(|d| matches!(d, DrawCommand::HostSyscall { action, params, .. } if action == "music_chord" && params.len() == 4)));
    assert!(draws.iter().any(|d| matches!(d, DrawCommand::HostSyscall { action, .. } if action == "music_stop")));
}

#[test]
fn test_input_queries_and_time() {
    let code = r#"
        #include <creative.h>
        int main() {
            canvas(600, 400);
            coord(SCREEN);
            double mx = getMX();
            double my = getMY();
            bool down = isPress();
            bool c1 = isClick();
            bool c2 = isClick();
            bool k_up = isKey("up");
            string k1 = getKey();
            string k2 = getKey();
            int tms = getTime();
            printf("%.0f %.0f %d %d %d %d [%s] [%s] %d\n",
                mx, my, down ? 1 : 0, c1 ? 1 : 0, c2 ? 1 : 0, k_up ? 1 : 0,
                k1.c_str(), k2.c_str(), tms >= 0 ? 1 : 0);
            return 0;
        }
    "#;
    let mut lexer = Lexer::new(code);
    let tokens = lexer.tokenize().unwrap();
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().unwrap();
    let mut vm = VirtualMachine::new_with_mode(program, None, EngineMode::Creative)
        .with_extension(Box::new(CreativeExtension::new()));
    vm.initialize().unwrap();
    vm.inject_mock_event(MockEvent::MouseDown { x: 120.0, y: 80.0 });
    vm.inject_mock_event(MockEvent::KeyDown { key_code: "ArrowUp".to_string() });

    let res = vm.run_slice(50_000);
    assert_eq!(res, StepResult::Finished(0));
    let out = vm.builtins.flush_stdout();
    assert_eq!(out.trim(), "120 80 1 1 0 1 [up] [] 1");
}

#[test]
fn test_removed_legacy_objects_and_stl_fill_coexistence() {
    for legacy in ["p.fd(10);", "pen.fd(10);", "turtle.fd(10);"] {
        let code = format!("#include <creative.h>\nint main() {{ {} return 0; }}", legacy);
        let (_out, res, _draws, _vm) = run_creative(&code);
        assert!(matches!(res, StepResult::Error(_)), "{} 应该报错", legacy);
    }

    let code = r#"
        #include <creative.h>
        int main() {
            int a[3] = {0, 0, 0};
            fill(a, a + 3, 7);
            fill("red");
            printf("%d %d %d\n", a[0], a[1], a[2]);
            return 0;
        }
    "#;
    let (out, res, draws, _vm) = run_creative(code);
    assert_eq!(res, StepResult::Finished(0));
    assert_eq!(out.trim(), "7 7 7");
    assert!(draws.iter().any(|d| matches!(d, DrawCommand::HostSyscall { action, payload, .. } if action == "fill" && payload == "red")));
}

#[test]
fn test_image_and_music_file_load_play() {
    let code = r#"
        int main() {
            img.load("hero.png", "hero");
            image.load("bg.jpg", 1);

            int w = img.getW("hero");
            int h = img.getH("hero");
            printf("%d %d\n", w, h);

            img.draw("hero", 0, 0);
            image.draw(1, 10, 20, 200, 150, 45);

            mu.load("bgm.mp3", "bgm");
            music.load("sound.wav", 2);

            mu.play("bgm", true);
            music.play(2);
            mu.pause("bgm");
            mu.stop("bgm");
            music.stop();

            return 0;
        }
    "#;
    let (out, res, draws, _vm) = run_creative(code);
    assert_eq!(res, StepResult::Finished(0));
    assert_eq!(out.trim(), "100 100");

    let img_load_count = draws
        .iter()
        .filter(|d| matches!(d, DrawCommand::HostSyscall { action, .. } if action == "image_load"))
        .count();
    assert_eq!(img_load_count, 2);

    let img_draw_count = draws
        .iter()
        .filter(|d| matches!(d, DrawCommand::HostSyscall { action, .. } if action == "image_draw"))
        .count();
    assert_eq!(img_draw_count, 2);

    let music_load_count = draws
        .iter()
        .filter(|d| matches!(d, DrawCommand::HostSyscall { action, .. } if action == "music_load"))
        .count();
    assert_eq!(music_load_count, 2);

    let track_play_count = draws
        .iter()
        .filter(|d| matches!(d, DrawCommand::HostSyscall { action, .. } if action == "music_track_play"))
        .count();
    assert_eq!(track_play_count, 2);
}

#[test]
fn test_csp_mode_keeps_identifier_freedom() {
    let code = r#"
        #include <bits/stdc++.h>
        using namespace std;
        int main() {
            int canvas = 1, fd = 2, clear = 3, music = 4, mu = 5, t = 6, color = 7;
            cout << canvas + fd + clear + music + mu + t + color << endl;
            return 0;
        }
    "#;
    let (out, res, _draws, vm) = run_creative(code);
    assert_eq!(vm.effective_mode, EngineMode::Csp);
    assert_eq!(res, StepResult::Finished(0));
    assert_eq!(out.trim(), "28");
}
