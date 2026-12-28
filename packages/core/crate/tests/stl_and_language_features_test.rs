use suanxincpp_core::lexer::Lexer;
use suanxincpp_core::parser::Parser;
use suanxincpp_core::vm::{VirtualMachine, StepResult};

fn run_code(source: &str, stdin_input: &str) -> (String, i32) {
    let mut lexer = Lexer::new(source);
    let tokens = lexer.tokenize().expect("词法解析失败");
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().expect("语法解析失败");
    let mut vm = VirtualMachine::new(program, None);
    vm.initialize().expect("全局初始化失败");
    if !stdin_input.is_empty() {
        vm.builtins.set_stdin(stdin_input);
    }
    let res = vm.run_slice(100_000);
    let exit_code = match res {
        StepResult::Finished(code) => code,
        _ => -1,
    };
    let stdout = vm.builtins.flush_stdout();
    (stdout, exit_code)
}

#[test]
fn test_std_map_basic_operations() {
    let code = r#"
        #include <bits/stdc++.h>
        using namespace std;
        int main() {
            map<string, int> mp;
            printf("empty1:%d\n", mp.empty());
            mp["apple"] = 100;
            mp["banana"] = 200;
            printf("size1:%d\n", mp.size());
            printf("apple:%d\n", mp["apple"]);
            printf("banana:%d\n", mp["banana"]);
            printf("count_apple:%d\n", mp.count("apple"));
            printf("count_cherry:%d\n", mp.count("cherry"));
            
            // 下标访问不存在的键时自动默认初始化为 0
            printf("cherry_default:%d\n", mp["cherry"]);
            printf("size2:%d\n", mp.size());
            
            mp["apple"] = mp["apple"] + 50;
            printf("apple_new:%d\n", mp["apple"]);
            
            mp.clear();
            printf("size_after_clear:%d\n", mp.size());
            printf("empty2:%d\n", mp.empty());
            return 0;
        }
    "#;
    let (stdout, code) = run_code(code, "");
    assert_eq!(code, 0);
    assert!(stdout.contains("empty1:1"));
    assert!(stdout.contains("size1:2"));
    assert!(stdout.contains("apple:100"));
    assert!(stdout.contains("banana:200"));
    assert!(stdout.contains("count_apple:1"));
    assert!(stdout.contains("count_cherry:0"));
    assert!(stdout.contains("cherry_default:0"));
    assert!(stdout.contains("size2:3"));
    assert!(stdout.contains("apple_new:150"));
    assert!(stdout.contains("size_after_clear:0"));
    assert!(stdout.contains("empty2:1"));
}

#[test]
fn test_template_function_basic_and_explicit() {
    let code = r#"
        #include <iostream>
        using namespace std;

        template<typename T>
        T add(T a, T b) {
            return a + b;
        }

        template<class T>
        T my_max(T a, T b) {
            if (a > b) return a;
            return b;
        }

        int main() {
            int v1 = add(10, 25);
            printf("add_int:%d\n", v1);
            
            int v2 = my_max<int>(100, 45);
            printf("max_int:%d\n", v2);
            return 0;
        }
    "#;
    let (stdout, code) = run_code(code, "");
    assert_eq!(code, 0);
    assert!(stdout.contains("add_int:35"));
    assert!(stdout.contains("max_int:100"));
}

#[test]
fn test_template_function_with_reference_swap() {
    let code = r#"
        #include <iostream>
        using namespace std;

        template<typename T>
        void my_swap(T &a, T &b) {
            T t = a;
            a = b;
            b = t;
        }

        int main() {
            int x = 11, y = 22;
            my_swap(x, y);
            printf("swapped:%d %d\n", x, y);
            return 0;
        }
    "#;
    let (stdout, code) = run_code(code, "");
    assert_eq!(code, 0);
    assert!(stdout.contains("swapped:22 11"));
}

#[test]
fn test_ast_node_stepping_and_active_span() {
    let code = r#"
        #include <bits/stdc++.h>
        using namespace std;
        int main() {
            int a = 1;
            int b = a + 2;
            return 0;
        }
    "#;
    let mut lexer = Lexer::new(code);
    let tokens = lexer.tokenize().expect("词法解析失败");
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().expect("语法解析失败");
    let mut vm = VirtualMachine::new(program, None);
    vm.initialize().expect("初始化失败");

    // 单步 AST 微步
    let res = vm.run_slice(1);
    assert!(!matches!(res, StepResult::Error(_)));
    assert!(vm.active_span.start_line > 0);
}

#[test]
fn test_trace_session_pauses_on_scanf_and_resumes() {
    use suanxincpp_core::vm::trace::{CoreTraceSession, EofPolicy, TraceLimits, TraceStepResult};

    let code = r#"
        #include <cstdio>
        using namespace std;
        int main() {
            int a = 0;
            double b = 0.0;
            scanf("%d %lf", &a, &b);
            printf("read:%d %.2f\n", a, b);
            return 0;
        }
    "#;
    let mut session = CoreTraceSession::new(Some(1000), Some("auto".to_string()));
    let limits = TraceLimits {
        eof_policy: Some(EofPolicy::Pause),
        ..TraceLimits::default()
    };
    let init_res = session.init(code, Some(""), None, None, Some(limits));
    assert!(matches!(init_res, suanxincpp_core::vm::trace::TraceInitResult::Ready { .. }));

    let mut paused = false;
    let mut final_stdout = String::new();
    for _ in 0..30 {
        match session.next() {
            TraceStepResult::NeedsInput { .. } => {
                paused = true;
                session.feed_input("42 3.14\n");
            }
            TraceStepResult::Finished { stdout, .. } => {
                final_stdout = stdout;
                break;
            }
            TraceStepResult::Step { .. } => {}
            other => panic!("unexpected trace result: {:?}", other),
        }
    }
    assert!(paused, "scanf should pause with NeedsInput under EofPolicy::Pause");
    assert!(final_stdout.contains("read:42 3.14"), "got stdout: {}", final_stdout);
}
