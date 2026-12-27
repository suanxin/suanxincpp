// 扩展模式自动判定测试：判定依据来自创意扩展提供的 lexer_hints，核心解释器不再内置创意关键字。
use suanxincpp_core::engine_mode::EngineMode;
use suanxincpp_core::lexer::Lexer;
use suanxincpp_core::parser::Parser;
use suanxincpp_core::vm::{VirtualMachine, VmExtension};
use suanxincpp_creative::CreativeExtension;

fn build_vm(source: &str, with_extension: bool) -> VirtualMachine {
    let hints = CreativeExtension::new().lexer_hints();
    let (mut lexer, types) = if with_extension {
        (Lexer::with_hints(source, hints), hints.type_names)
    } else {
        (Lexer::new(source), &[] as &'static [&'static str])
    };
    let tokens = lexer.tokenize().expect("词法解析失败");
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens)
        .with_header_info(header_info)
        .with_extension_types(types);
    let program = parser.parse_program().expect("语法解析失败");
    let vm = VirtualMachine::new(program, None);
    if with_extension {
        vm.with_extension(Box::new(CreativeExtension::new()))
    } else {
        vm
    }
}

#[test]
fn test_extension_header_triggers_creative_mode() {
    let code = "#include <turtle.h>\nint main() { return 0; }";
    assert_eq!(build_vm(code, true).effective_mode, EngineMode::Creative);
}

#[test]
fn test_extension_global_object_triggers_creative_mode() {
    let code = "int main() { t.fd(10); return 0; }";
    assert_eq!(build_vm(code, true).effective_mode, EngineMode::Creative);
}

#[test]
fn test_standard_cpp_header_stays_csp() {
    let code = "#include <bits/stdc++.h>\nusing namespace std;\nint main() { return 0; }";
    assert_eq!(build_vm(code, true).effective_mode, EngineMode::Csp);
}

#[test]
fn test_core_without_extension_ignores_creative_headers() {
    // 核心包没有挂载扩展时，即使写了 <turtle.h> 也不会进入创意模式：核心完全不认识创意语法
    let code = "#include <turtle.h>\nint main() { t.fd(10); return 0; }";
    assert_eq!(build_vm(code, false).effective_mode, EngineMode::Csp);
}
