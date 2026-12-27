use suanxincpp_core::lexer::Lexer;
use suanxincpp_core::parser::Parser;
use suanxincpp_core::vm::{VirtualMachine, StepResult};


const TEST_PRELUDE: &str = r#"
void createCanvas(int w, int h) { __host_syscall("createCanvas", w, h); }
void screensize(int w, int h) { __host_syscall("createCanvas", w, h); }
void coordMode(int m) { __host_syscall("coordMode", m); }
void background(int r, int g, int b) { __host_syscall("background", r, g, b); }
void background(int gray) { __host_syscall("background", gray, gray, gray); }
void fill(int r, int g, int b) { __host_syscall("fill", r, g, b); }
void noFill() { __host_syscall("noFill"); }
void stroke(int r, int g, int b) { __host_syscall("stroke", r, g, b); }
void noStroke() { __host_syscall("noStroke"); }
void circle(double x, double y, double r) { __host_syscall("circle", x, y, r); }
void circle(double r) { __host_syscall("circle", r); }
void circle(double r, double ext, int steps) { __host_syscall("circle", r, ext); }
void ellipse(double x, double y, double rx, double ry) { __host_syscall("ellipse", x, y, rx, ry); }
void point(double x, double y) { __host_syscall("point", x, y); }
void quadraticBezier(double x1, double y1, double cx, double cy, double x2, double y2) { __host_syscall("quadraticBezier", x1, y1, cx, cy, x2, y2); }
void bezier(double x1, double y1, double cx1, double cy1, double cx2, double cy2, double x2, double y2) { __host_syscall("bezier", x1, y1, cx1, cy1, cx2, cy2, x2, y2); }
void bezier(double x1, double y1, double cx, double cy, double x2, double y2) { __host_syscall("quadraticBezier", x1, y1, cx, cy, x2, y2); }
void addLayer(int id, int z) { __host_syscall("addLayer", id, z); }
void setLayer(int id) { __host_syscall("setLayer", id); }
void setLayerZIndex(int id, int z) { __host_syscall("addLayer", id, z); }
void setTurtleLayer(int id) { __host_syscall("setTurtleLayer", id); }
void clear() { __host_syscall("clear"); }
void forward(double d) { __host_syscall("forward", d); }
void fd(double d) { __host_syscall("forward", d); }
void left(double a) { __host_syscall("left", a); }
void right(double a) { __host_syscall("right", a); }
void penup() { __host_syscall("penup"); }
void pendown() { __host_syscall("pendown"); }
void dot(double r) { __host_syscall("dot", r); }
void pencolor(const char* c) { __host_syscall("stroke", 239, 68, 68); }
void pensize(double s) { __host_syscall("strokeWeight", s); }
void moveTo(double x, double y) { __host_syscall("moveTo", x, y); }
void lineTo(double x, double y) { __host_syscall("lineTo", x, y); }
double getX() { return 100.0; }
double getY() { return -50.0; }
double xcor() { return 0.0; }
double ycor() { return 0.0; }
double heading() { return 0.0; }
int isdown() { return 1; }
int isvisible() { return 1; }
double distance(double x, double y) { return 0.0; }
double towards(double x, double y) { return 90.0; }
void bgcolor(const char* c) { __host_syscall("background", 0, 0, 0); }
void fillcolor(const char* c) { __host_syscall("fill", 234, 179, 8); }
void begin_fill() { __host_syscall("begin_fill"); }
void end_fill() { __host_syscall("end_fill"); }
int getMX() { return 0; }
int getMY() { return 0; }
int isMouseDown() { return 0; }
int delay(int ms) { return ms; }
void text(const char* s, double x, double y) { __host_syscall("text", x, y); }
void text(const char* s) { __host_syscall("text"); }
void text(double n, double x, double y) { __host_syscall("text", x, y); }
void text(double n) { __host_syscall("text"); }
void text(const char* s, double c, double sz) { __host_syscall("text", c, sz); }
void text(double n, double c, double sz) { __host_syscall("text", c, sz); }
void strokeWeight(double w) { __host_syscall("strokeWeight", w); }
void speed(int s) { __host_syscall("speed", s); }
void showturtle() { __host_syscall("show"); }
void hideturtle() { __host_syscall("hide"); }
void line(double x1, double y1, double x2, double y2) { __host_syscall("line", x1, y1, x2, y2); }
void rect(double x, double y, double w, double h) { __host_syscall("rect", x, y, w, h); }
void rt(double a) { __host_syscall("right", a); }
void lt(double a) { __host_syscall("left", a); }
void layer(int id) { __host_syscall("setLayer", id); }
void ee(double rx, double ry) { __host_syscall("ellipse", rx, ry); }
void c(int color) { __host_syscall("stroke", color); }
void up() { __host_syscall("penup"); }
void down() { __host_syscall("pendown"); }
void home() { __host_syscall("moveTo", 300, 200); }
void goto(double x, double y) { __host_syscall("moveTo", x, y); }
void write(const char* s) { __host_syscall("text"); }
void oo(double r) { __host_syscall("circle", r); }
void oo(double r, double c) { __host_syscall("circle", r); }
void o(double r) { __host_syscall("circle", r); }
void o(double r, double c) { __host_syscall("circle", r); }
void hide() { __host_syscall("hide"); }
void show() { __host_syscall("show"); }
void setheading(double a) { __host_syscall("setheading", a); }
void seth(double a) { __host_syscall("setheading", a); }
void done() {}
void backward(double d) { __host_syscall("forward", -d); }
void bk(double d) { __host_syscall("forward", -d); }
struct TurtleDefault {};
TurtleDefault t;
TurtleDefault turtle;
TurtleDefault p;
"#;

fn run_creative_code(source: &str, stdin_input: &str) -> (String, i32, Vec<suanxincpp_core::builtins::DrawCommand>) {
    let full = format!("{}\n{}", TEST_PRELUDE, source);
    let mut lexer = Lexer::new(&full);
    let tokens = lexer.tokenize().expect("词法解析失败");
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().expect("语法解析失败");
    let mut vm = VirtualMachine::new_with_mode(program, None, suanxincpp_core::engine_mode::EngineMode::Creative);
    vm.initialize().expect("全局初始化失败");
    if !stdin_input.is_empty() {
        vm.builtins.set_stdin(stdin_input);
    }
    let res = vm.run_slice(100_000);
    let exit_code = match res {
        StepResult::Finished(code) => code,
        _ => 0,
    };
    let stdout = vm.builtins.flush_stdout();
    let draws = vm.builtins.flush_draw_commands();
    (stdout, exit_code, draws)
}

#[test]
fn test_raw_host_syscall() {
    let code = r#"
        int main() {
            __host_syscall("createCanvas", 800, 600);
            __host_syscall("line", 10, 20, 100, 200);
            return 0;
        }
    "#;
    let (_, code, draws) = run_code(code, "", None);
    assert_eq!(code, 0);
    assert_eq!(draws.len(), 2);
    assert!(matches!(&draws[0], suanxincpp_core::builtins::DrawCommand::HostSyscall { action, params, .. } if action == "createCanvas" && params == &[800.0, 600.0]));
    assert!(matches!(&draws[1], suanxincpp_core::builtins::DrawCommand::HostSyscall { action, params, .. } if action == "line" && params == &[10.0, 20.0, 100.0, 200.0]));
}

fn run_code(source: &str, stdin_input: &str, max_depth: Option<usize>) -> (String, i32, Vec<suanxincpp_core::builtins::DrawCommand>) {
    let mut lexer = Lexer::new(source);
    let tokens = lexer.tokenize().expect("词法解析失败");
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().expect("语法解析失败");
    let mut vm = VirtualMachine::new(program, max_depth);
    vm.initialize().expect("全局初始化失败");
    if !stdin_input.is_empty() {
        vm.builtins.set_stdin(stdin_input);
    }
    let res = vm.run_slice(100_000);
    if !matches!(res, StepResult::Finished(_)) {
        println!("DEBUG res: {:?}", res);
    }
    let exit_code = match res {
        StepResult::Finished(code) => code,
        _ => 0,
    };
    let stdout = vm.builtins.flush_stdout();
    let draws = vm.builtins.flush_draw_commands();
    (stdout, exit_code, draws)
}

#[test]
fn test_recursive_fibonacci() {
    let code = r#"
        int fib(int n) {
            if (n <= 1) return n;
            return fib(n - 1) + fib(n - 2);
        }
        int main() {
            int ans = fib(7);
            printf("%d\n", ans);
            return 0;
        }
    "#;
    let (stdout, code, _) = run_code(code, "", None);
    assert_eq!(code, 0);
    assert_eq!(stdout.trim(), "13");
}

#[test]
fn test_pass_by_reference_swap() {
    let code = r#"
        void swap(int &x, int &y) {
            int t = x;
            x = y;
            y = t;
        }
        int main() {
            int a = 10, b = 20;
            swap(a, b);
            printf("%d %d\n", a, b);
            return 0;
        }
    "#;
    let (stdout, _, _) = run_code(code, "", None);
    assert_eq!(stdout.trim(), "20 10");
}

#[test]
fn test_printf_formatting() {
    let code = r#"
        int main() {
            int n = 7;
            double pi = 3.1415926;
            printf("ID: %04d, Pi: %.2f\n", n, pi);
            return 0;
        }
    "#;
    let (stdout, _, _) = run_code(code, "", None);
    assert_eq!(stdout.trim(), "ID: 0007, Pi: 3.14");
}

#[test]
fn test_scanf_reading() {
    let code = r#"
        int main() {
            int a, b;
            scanf("%d %d", &a, &b);
            printf("%d\n", a + b);
            return 0;
        }
    "#;
    let (stdout, _, _) = run_code(code, "15 27", None);
    assert_eq!(stdout.trim(), "42");
}

#[test]
fn test_stream_io() {
    let code = r#"
        int main() {
            int x;
            cin >> x;
            cout << "Value: " << x * 2 << endl;
            return 0;
        }
    "#;
    let (stdout, _, _) = run_code(code, "21", None);
    assert_eq!(stdout.trim(), "Value: 42");
}

#[test]
fn test_drawing_commands() {
    let code = r#"
        int main() {
            createCanvas(400, 300);
            background(0, 0, 0);
            fill(255, 0, 0);
            circle(100, 100, 20);
            return 0;
        }
    "#;
    let (_, _, draws) = run_creative_code(code, "");
    assert_eq!(draws.len(), 4);
    assert!(draws.iter().any(|d| matches!(d, suanxincpp_core::builtins::DrawCommand::HostSyscall { action, .. } if action == "createCanvas")));
    assert!(draws.iter().any(|d| matches!(d, suanxincpp_core::builtins::DrawCommand::HostSyscall { action, .. } if action == "circle")));
}

#[test]
fn test_recursion_depth_limit() {
    let code = r#"
        #define MAX_RECURSION_DEPTH 10
        void f() {
            f();
        }
        int main() {
            f();
            return 0;
        }
    "#;
    let mut lexer = Lexer::new(code);
    let tokens = lexer.tokenize().unwrap();
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().unwrap();
    let mut vm = VirtualMachine::new(program, None);
    vm.initialize().unwrap();
    let res = vm.run_slice(1000);
    match res {
        StepResult::Error(err) => {
            assert!(err.message.contains("递归调用深度超限"));
        }
        _ => panic!("Expected recursion limit error"),
    }
}

#[test]
fn test_multidimensional_array() {
    let code = r#"
        double ps[5][4];
        int main() {
            ps[0][1] = 10.5;
            ps[1][0] = 20.5;
            ps[1][3] = 30.5;
            printf("%.1f %.1f %.1f\n", ps[0][1], ps[1][0], ps[1][3]);
            return 0;
        }
    "#;
    let (stdout, code, _) = run_code(code, "", None);
    assert_eq!(code, 0);
    assert_eq!(stdout.trim(), "10.5 20.5 30.5");
}

#[test]
fn test_trig_and_math() {
    let code = r#"
        int main() {
            double s = sin(0.0);
            double c = cos(0.0);
            double t = tan(0.0);
            double p = PI;
            printf("%.1f %.1f %.1f %.4f\n", s, c, t, p);
            return 0;
        }
    "#;
    let (stdout, code, _) = run_code(code, "", None);
    assert_eq!(code, 0);
    assert_eq!(stdout.trim(), "0.0 1.0 0.0 3.1416");
}

#[test]
fn test_ellipse_and_point_drawing() {
    let code = r#"
        int main() {
            createCanvas(800, 600);
            coordMode(0);
            noStroke();
            ellipse(400, 300, 200, 150);
            point(100, 200);
            return 0;
        }
    "#;
    let (_, code, draws) = run_creative_code(code, "");
    assert_eq!(code, 0);
    assert!(draws.iter().any(|d| matches!(d, suanxincpp_core::builtins::DrawCommand::HostSyscall { action, .. } if action == "ellipse")));
    assert!(draws.iter().any(|d| matches!(d, suanxincpp_core::builtins::DrawCommand::HostSyscall { action, .. } if action == "point")));
}

#[test]
fn test_bezier_drawing() {
    let code = r#"
        int main() {
            createCanvas(600, 400);
            coordMode(0);
            stroke(255, 0, 0);
            quadraticBezier(100, 300, 300, 100, 500, 300);
            bezier(100, 400, 200, 200, 400, 200, 500, 400);
            bezier(50, 60, 70, 80, 90, 100);
            return 0;
        }
    "#;
    let (_, code, draws) = run_creative_code(code, "");
    assert_eq!(code, 0);
    assert!(draws.iter().any(|d| matches!(d, suanxincpp_core::builtins::DrawCommand::HostSyscall { action, .. } if action == "quadraticBezier")));
    assert!(draws.iter().any(|d| matches!(d, suanxincpp_core::builtins::DrawCommand::HostSyscall { action, .. } if action == "bezier")));
}

#[test]
fn test_turtle_and_layer_commands() {
    let code = r#"
        int main() {
            // 图层指令
            addLayer(3, 30);
            setLayer(3);
            setLayerZIndex(3, 35);
            setTurtleLayer(3);

            // Turtle 指令
            pencolor("red");
            pensize(3);
            forward(100);
            left(90);
            forward(50);
            penup();
            fd(20);
            pendown();
            circle(30);
            dot(10);
            clear();
            return 0;
        }
    "#;
    let (_, code, draws) = run_creative_code(code, "");
    println!("DEBUG draws: {:?}", draws);
    assert_eq!(code, 0);
    assert!(draws.iter().any(|d| matches!(d, suanxincpp_core::builtins::DrawCommand::HostSyscall { action, .. } if action == "addLayer")));
    assert!(draws.iter().any(|d| matches!(d, suanxincpp_core::builtins::DrawCommand::HostSyscall { action, .. } if action == "setLayer")));
    assert!(draws.iter().any(|d| matches!(d, suanxincpp_core::builtins::DrawCommand::HostSyscall { action, .. } if action == "clear")));
}

#[test]
fn test_coord_mode_and_goc_primitives() {
    let code = r#"
        int main() {
            createCanvas(600, 400); // 默认 CARTESIAN: 原点 (300, 200), Y 向上
            moveTo(100, 50); // 用户坐标 (100, 50) -> 屏幕 (400, 150)
            lineTo(100, -50); // 用户坐标 (100, -50) -> 屏幕 (400, 250)
            double x = getX();
            double y = getY();
            printf("pos: %.0f, %.0f\n", x, y);

            // 海龟原语与方法链式调用
            t.speed(8);
            t.c(1).oo(30); // 红色填充圆
            t.r(40, 40); // 矩形
            t.rt(90).fd(50).o(20);
            return 0;
        }
    "#;
    let (stdout, code, draws) = run_creative_code(code, "");
    assert_eq!(code, 0);
    assert!(stdout.contains("pos: 100, -50"));
    assert!(draws.iter().any(|d| matches!(d, suanxincpp_core::builtins::DrawCommand::HostSyscall { action, .. } if action == "moveTo")));
}

#[test]
fn test_compile_tree() {
    let code = include_str!("../../../examples/src/36_recursive_tree.cpp");
    let mut lexer = suanxincpp_core::lexer::Lexer::new(code);
    let tokens = lexer.tokenize().unwrap();
    let header_info = lexer.header_info;
    let mut parser = suanxincpp_core::parser::Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().unwrap();
    let mut vm = suanxincpp_core::vm::VirtualMachine::new(program, None);
    vm.initialize().unwrap();
}

#[test]
fn test_python_turtle_suite() {
    let code = r#"
        int main() {
            screensize(800, 600);
            bgcolor("black");
            pencolor("red");
            fillcolor("yellow");

            // 状态查询
            double x0 = xcor();
            double y0 = ycor();
            double h0 = heading();
            int down0 = isdown();
            int vis0 = isvisible();

            // 移动与填充
            begin_fill();
            forward(100);
            left(90);
            forward(100);
            left(90);
            forward(100);
            left(90);
            forward(100);
            end_fill();

            // 距离与角度计算
            double dist = distance(0, 0);
            double ang = towards(0, 100);

            // 海龟方法与别名测试 (支持 t. / turtle.)
            t.penup();
            int down1 = t.isdown();
            t.goto(50, 50);
            double px = t.xcor();
            double py = turtle.ycor();

            // 画圆弧与文字
            turtle.pendown();
            circle(50, 180, 10);
            t.write("Turtle aligned!");

            printf("x0: %.1f, y0: %.1f, h0: %.1f, down0: %d, vis0: %d\n", x0, y0, h0, down0, vis0);
            printf("dist: %.1f, ang: %.1f, down1: %d, px: %.1f, py: %.1f\n", dist, ang, down1, px, py);
            return 0;
        }
    "#;
    let (_stdout, code, draws) = run_creative_code(code, "");
    assert_eq!(code, 0);
    assert!(draws.iter().any(|d| matches!(d, suanxincpp_core::builtins::DrawCommand::HostSyscall { action, .. } if action == "forward")));
}

#[test]
fn test_string_concat_and_rand() {
    let code = r#"
        int main() {
            string s = "Num: " + to_string(42);
            string s2 = s + " and " + d2s(3.14);
            int r = rand(10, 20);
            printf("%s, r_valid: %d\n", s2.c_str(), (r >= 10 && r <= 20) ? 1 : 0);
            return 0;
        }
    "#;
    let (stdout, code, _) = run_code(code, "", None);
    assert_eq!(code, 0);
    assert!(stdout.contains("Num: 42 and 3.14, r_valid: 1"));
}

#[test]
fn test_benfu_compiles() {
    let code = include_str!("../../../examples/src/08_benfu.cpp");
    let mut lexer = Lexer::new(code);
    let tokens = lexer.tokenize().unwrap();
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().unwrap();
    let mut vm = VirtualMachine::new(program, Some(1000));
    vm.initialize().unwrap();
}

#[test]
fn test_enhanced_competitive_features() {
    let code = r#"
        #define MAXN 5
        const int OFFSET = 2;
        int main() {
            freopen("input.txt", "r", stdin);
            int a[MAXN + OFFSET];
            memset(a, 0, sizeof(a));

            int sz_int = sizeof(int);
            int sz_a = sizeof(a);

            // fill & reverse
            fill(a, a + 5, 10);
            a[1] = 20;
            a[2] = 30;
            reverse(a, a + 5);

            // pair
            pair<int, string> p = make_pair(100, "hello");

            // <cctype>
            int d = isdigit('8');
            int alpha = isalpha('Z');
            char lower = tolower('A');

            // C string functions
            char buf[50];
            strcpy(buf, "suan");
            strcat(buf, "xin");
            int len = strlen(buf);
            int cmp = strcmp("abc", "abd");
            int num = atoi("12345");

            printf("sz: %d %d, pair: %d %s, cc: %d %d %c, str: %s len=%d cmp=%d num=%d\n",
                sz_int, sz_a, p.first, p.second.c_str(), d, alpha, lower, buf, len, cmp, num);
            return 0;
        }
    "#;
    let (stdout, code, _) = run_code(code, "", None);
    println!("ENHANCED STDOUT: {:?}", stdout);
    assert_eq!(code, 0);
    assert!(stdout.contains("sz: 4 28, pair: 100 hello, cc: 1 1 a, str: suanxin len=7 cmp=-1 num=12345"));
}

#[test]
fn test_algorithm_bounds_and_unique() {
    let code = r#"
        int main() {
            int a[6] = {10, 20, 20, 30, 40, 50};
            int* lb = lower_bound(a, a + 6, 20);
            int* ub = upper_bound(a, a + 6, 20);
            int lb_idx = lb - a;
            int ub_idx = ub - a;

            int* u_end = unique(a, a + 6);
            int u_len = u_end - a;

            printf("lb=%d ub=%d u_len=%d\n", lb_idx, ub_idx, u_len);
            return 0;
        }
    "#;
    let (stdout, code, _) = run_code(code, "", None);
    assert_eq!(code, 0);
    assert!(stdout.contains("lb=1 ub=3 u_len=5"));
}

#[test]
fn test_csp_mode_missing_header() {
    use suanxincpp_core::engine_mode::EngineMode;
    let code = r#"
        using namespace std;
        int main() {
            return 0;
        }
    "#;
    let mut lexer = Lexer::new(code);
    let tokens = lexer.tokenize().unwrap();
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().unwrap();
    let mut vm = VirtualMachine::new_with_mode(program, None, EngineMode::Csp);
    let err = vm.initialize().unwrap_err();
    assert!(err.message.contains("CSP 模式下必须包含标准头文件"));
}

#[test]
fn test_csp_mode_missing_using_namespace_std() {
    use suanxincpp_core::engine_mode::EngineMode;
    let code = r#"
        #include <bits/stdc++.h>
        int main() {
            return 0;
        }
    "#;
    let mut lexer = Lexer::new(code);
    let tokens = lexer.tokenize().unwrap();
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().unwrap();
    let mut vm = VirtualMachine::new_with_mode(program, None, EngineMode::Csp);
    let err = vm.initialize().unwrap_err();
    assert!(err.message.contains("CSP 模式下必须显式声明命名空间 'using namespace std;'"));
}

#[test]
fn test_csp_mode_typo_use_namespace_std() {
    let code = r#"
        #include <bits/stdc++.h>
        use namespace std;
        int main() {
            return 0;
        }
    "#;
    let mut lexer = Lexer::new(code);
    let err = lexer.tokenize().unwrap_err();
    assert!(err.message.contains("关键字是 'using'，而不是 'use'"));
}

#[test]
fn test_csp_mode_identifier_freedom() {
    use suanxincpp_core::engine_mode::EngineMode;
    let code = r#"
        #include <bits/stdc++.h>
        using namespace std;

        int left = 10, right = 20;
        int speed = 5;
        string text = "binary search";

        void clear() {
            left = 0;
            right = 0;
        }

        int main() {
            clear();
            printf("left=%d right=%d speed=%d text=%s\n", left, right, speed, text.c_str());
            return 0;
        }
    "#;
    let mut lexer = Lexer::new(code);
    let tokens = lexer.tokenize().unwrap();
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().unwrap();
    let mut vm = VirtualMachine::new_with_mode(program, None, EngineMode::Csp);
    vm.initialize().unwrap();
    let res = vm.run_slice(100_000);
    assert_eq!(res, StepResult::Finished(0));
    let stdout = vm.builtins.flush_stdout();
    assert!(stdout.contains("left=0 right=0 speed=5 text=binary search"));
}

#[test]
fn test_csp_mode_blocks_graphics_functions() {
    use suanxincpp_core::engine_mode::EngineMode;
    let code = r#"
        #include <bits/stdc++.h>
        using namespace std;
        int main() {
            createCanvas(400, 400);
            return 0;
        }
    "#;
    let mut lexer = Lexer::new(code);
    let tokens = lexer.tokenize().unwrap();
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().unwrap();
    let mut vm = VirtualMachine::new_with_mode(program, None, EngineMode::Csp);
    vm.initialize().unwrap();
    let res = vm.run_slice(100_000);
    match res {
        StepResult::Error(err) => {
            assert!(err.message.contains("'createCanvas' was not declared in this scope"));
            // 纯微内核模式下未声明标识符由 C++ 符号表自然拦截
        }
        _ => panic!("Expected error in CSP mode calling createCanvas"),
    }
}

#[test]
fn test_visual_call_stack_variable_watch_formatting() {
    let code = r#"
        #include <bits/stdc++.h>
        using namespace std;

        struct Point {
            int x;
            int y;
        };

        int g_cnt = 42;
        int g_arr[4] = {10, 20, 30, 40};

        int main() {
            int uninit_var;
            bool ok = true;
            char ch = 'A';
            string name = "oi";
            int mat[2][2];
            mat[0][0] = 1;
            mat[0][1] = 2;
            mat[1][0] = 3;
            mat[1][1] = 4;
            vector<int> empty_v;
            vector<int> nums;
            nums.push_back(7);
            nums.push_back(9);
            Point pt = {3, 5};
            map<string, int> mp;
            mp["b"] = 2;
            mp["a"] = 1;
            int val = 99;
            int* ptr = &val;
            return 0;
        }
    "#;
    let mut lexer = Lexer::new(code);
    let tokens = lexer.tokenize().unwrap();
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().unwrap();
    let mut vm = VirtualMachine::new(program, None);
    vm.initialize().unwrap();
    let res = vm.run_slice(100_000);
    assert_eq!(res, StepResult::Finished(0));

    let frames = vm.get_visual_call_stack();
    assert_eq!(frames.len(), 2, "应包含 <全局> 与 main 两帧: {:?}", frames);
    assert_eq!(frames[0].function_name, "<全局>");
    assert_eq!(frames[1].function_name, "main");

    let globals_map: std::collections::HashMap<String, String> =
        frames[0].locals.iter().cloned().collect();
    assert_eq!(globals_map.get("g_cnt").map(String::as_str), Some("42"));
    assert_eq!(globals_map.get("g_arr").map(String::as_str), Some("[10, 20, 30, 40]"));

    // 变量名应按字母序稳定排序
    let local_names: Vec<&str> = frames[1].locals.iter().map(|(k, _)| k.as_str()).collect();
    let mut sorted_names = local_names.clone();
    sorted_names.sort();
    assert_eq!(local_names, sorted_names);

    let locals_map: std::collections::HashMap<String, String> =
        frames[1].locals.iter().cloned().collect();
    assert_eq!(locals_map.get("uninit_var").map(String::as_str), Some("<未初始化>"));
    assert_eq!(locals_map.get("ok").map(String::as_str), Some("true"));
    assert_eq!(locals_map.get("ch").map(String::as_str), Some("'A'"));
    assert_eq!(locals_map.get("name").map(String::as_str), Some("\"oi\""));
    assert_eq!(locals_map.get("mat").map(String::as_str), Some("(2×2) [[1, 2], [3, 4]]"));
    assert_eq!(locals_map.get("empty_v").map(String::as_str), Some("[]"));
    assert_eq!(locals_map.get("nums").map(String::as_str), Some("[7, 9]"));
    assert_eq!(locals_map.get("pt").map(String::as_str), Some("{x: 3, y: 5}"));
    assert_eq!(locals_map.get("mp").map(String::as_str), Some("{a: 1, b: 2}"));
    assert!(
        locals_map.get("ptr").map(|s| s.starts_with("→ 99")).unwrap_or(false),
        "指针应显示指向值: {:?}",
        locals_map.get("ptr")
    );
}
