use suanxincpp_core::builtins::DrawCommand;
use suanxincpp_core::engine_mode::EngineMode;
use suanxincpp_core::vm::trace::{
    record_trace_source, CoreTraceSession, EofPolicy, TraceInitResult, TraceLimits,
    TraceStepResult, TraceValue,
};
use suanxincpp_core::vm::VmExtension;
use suanxincpp_creative::CreativeExtension;

fn creative_factory() -> Box<dyn VmExtension> {
    Box::new(CreativeExtension::new())
}

fn record_creative(
    source: &str,
    stdin: Option<&str>,
    watch_vars: Option<Vec<String>>,
    limits: Option<TraceLimits>,
) -> suanxincpp_core::vm::trace::TraceResult {
    record_trace_source(
        source,
        stdin,
        Some(64),
        EngineMode::Creative,
        Some("creative"),
        watch_vars,
        limits,
        Some(creative_factory),
    )
}

fn as_int(v: Option<&TraceValue>) -> i32 {
    match v {
        Some(TraceValue::Int(i)) => *i,
        Some(TraceValue::Float(f)) => *f as i32,
        other => panic!("expected int, got {:?}", other),
    }
}

#[test]
fn t1_basic_for_loop_vars_and_cond() {
    let code = r#"int main() {
  int total = 0;
  for (int k = 0; k < 4; k++) {
    total = total + k;
  }
  cout << total;
  return 0;
}"#;
    let res = record_creative(code, None, None, None);
    assert_eq!(res.status, "finished");
    assert_eq!(res.stdout, "6");

    let body_steps: Vec<_> = res
        .steps
        .iter()
        .filter(|s| s.line == 4 && s.step_kind == "stmt")
        .collect();
    assert_eq!(body_steps.len(), 4);

    let ks: Vec<i32> = body_steps.iter().map(|s| as_int(s.vars.get("k"))).collect();
    let totals_before: Vec<i32> = body_steps
        .iter()
        .map(|s| as_int(s.vars.get("total")))
        .collect();
    let totals_after: Vec<i32> = body_steps
        .iter()
        .map(|s| as_int(s.vars_after.get("total")))
        .collect();

    assert_eq!(ks, vec![0, 1, 2, 3]);
    assert_eq!(totals_before, vec![0, 0, 1, 3]);
    assert_eq!(totals_after, vec![0, 1, 3, 6]);

    let cond_steps: Vec<_> = res
        .steps
        .iter()
        .filter(|s| s.step_kind == "cond")
        .collect();
    assert_eq!(cond_steps.len(), 5);
    assert_eq!(
        cond_steps.iter().map(|s| s.cond_result).collect::<Vec<_>>(),
        vec![Some(true), Some(true), Some(true), Some(true), Some(false)]
    );
    assert_eq!(as_int(cond_steps[4].vars.get("k")), 4);
}

#[test]
fn t2_turtle_square_draws_delta() {
    let code = r#"int main() {
  for (int i = 0; i < 4; i++) {
    fd(50);
    lt(90);
  }
  return 0;
}"#;
    let res = record_creative(code, None, None, None);
    assert_eq!(res.status, "finished");

    let fd_steps: Vec<_> = res
        .steps
        .iter()
        .filter(|s| s.line == 3 && s.step_kind == "stmt")
        .collect();
    assert_eq!(fd_steps.len(), 4);

    let expected = [
        [300.0, 190.0, 350.0, 190.0],
        [350.0, 190.0, 350.0, 140.0],
        [350.0, 140.0, 300.0, 140.0],
        [300.0, 140.0, 300.0, 190.0],
    ];

    for (idx, step) in fd_steps.iter().enumerate() {
        assert_eq!(as_int(step.vars.get("i")), idx as i32);
        let lines: Vec<&Vec<f64>> = step
            .draws_after
            .iter()
            .filter_map(|cmd| match cmd {
                DrawCommand::HostSyscall { action, params, .. } if action == "line" => Some(params),
                _ => None,
            })
            .collect();
        assert_eq!(lines.len(), 1);
        for k in 0..4 {
            assert!(
                (lines[0][k] - expected[idx][k]).abs() < 1e-6,
                "edge {} coord {}: actual {} expected {}",
                idx,
                k,
                lines[0][k],
                expected[idx][k]
            );
        }
    }
}

#[test]
fn t3_cout_alignment() {
    let code = r#"int main() {
  for (int i = 1; i <= 3; i++) {
    cout << i << " ";
  }
  cout << "END";
  return 0;
}"#;
    let res = record_creative(code, None, None, None);
    assert_eq!(res.status, "finished");
    assert_eq!(res.stdout, "1 2 3 END");

    let joined: String = res.steps.iter().map(|s| s.stdout_after.as_str()).collect();
    assert_eq!(joined, "1 2 3 END");

    let first_out = res
        .steps
        .iter()
        .find(|s| s.stdout_after == "1 ")
        .expect("step producing '1 '");
    assert_eq!(first_out.line, 3);
    assert_eq!(as_int(first_out.vars.get("i")), 1);
    assert_eq!(as_int(first_out.vars_after.get("i")), 1);
}

#[test]
fn t4_t5_cin_sufficient_and_needs_input() {
    let code = r#"int main() {
  int a, b;
  cin >> a;
  cin >> b;
  cout << a + b;
  return 0;
}"#;
    let ok = record_creative(code, Some("7 8\n"), None, None);
    assert_eq!(ok.status, "finished");
    assert_eq!(ok.stdout, "15");
    let cin_a = ok
        .steps
        .iter()
        .find(|s| s.line == 3 && s.step_kind == "stmt")
        .unwrap();
    assert_eq!(as_int(cin_a.vars_after.get("a")), 7);

    let pause = record_creative(code, Some("7\n"), None, None);
    assert_eq!(pause.status, "needs_input");
    assert_eq!(pause.input_line, Some(4));
    assert_eq!(pause.stdout, "");
    assert!(!pause.steps.iter().any(|s| s.line == 5));
}

#[test]
fn t6_t7_t8_while_nested_if() {
    let while_code = r#"int main() {
  int n = 0;
  cin >> n;
  int i = 1;
  int s = 0;
  while (i <= n) {
    s = s + i;
    i = i + 1;
  }
  cout << s;
  return 0;
}"#;
    let r0 = record_creative(while_code, Some("0\n"), None, None);
    assert_eq!(r0.status, "finished");
    assert_eq!(r0.stdout, "0");
    assert_eq!(r0.steps.iter().filter(|s| s.line == 7).count(), 0);

    let r4 = record_creative(while_code, Some("4\n"), None, None);
    assert_eq!(r4.status, "finished");
    assert_eq!(r4.stdout, "10");
    let body_is: Vec<i32> = r4
        .steps
        .iter()
        .filter(|s| s.line == 7)
        .map(|s| as_int(s.vars.get("i")))
        .collect();
    assert_eq!(body_is, vec![1, 2, 3, 4]);

    let nested_code = r#"int main() {
  for (int r = 0; r < 3; r++) {
    for (int c = 0; c < 2; c++) {
      cout << r * 10 + c << " ";
    }
  }
  return 0;
}"#;
    let rn = record_creative(nested_code, None, None, None);
    assert_eq!(rn.status, "finished");
    assert_eq!(rn.stdout, "0 1 10 11 20 21 ");
    let inner: Vec<(i32, i32, String)> = rn
        .steps
        .iter()
        .filter(|s| s.line == 4)
        .map(|s| {
            (
                as_int(s.vars.get("r")),
                as_int(s.vars.get("c")),
                s.stdout_after.clone(),
            )
        })
        .collect();
    assert_eq!(
        inner,
        vec![
            (0, 0, "0 ".to_string()),
            (0, 1, "1 ".to_string()),
            (1, 0, "10 ".to_string()),
            (1, 1, "11 ".to_string()),
            (2, 0, "20 ".to_string()),
            (2, 1, "21 ".to_string()),
        ]
    );

    let if_code = r#"int main() {
  int x = 9;
  if (x % 15 == 0) {
    cout << "A";
  } else if (x % 3 == 0) {
    cout << "B";
  } else {
    cout << "C";
  }
  return 0;
}"#;
    let rif = record_creative(if_code, None, None, None);
    assert_eq!(rif.status, "finished");
    assert_eq!(rif.stdout, "B");
    let conds: Vec<Option<bool>> = rif
        .steps
        .iter()
        .filter(|s| s.step_kind == "cond")
        .map(|s| s.cond_result)
        .collect();
    assert_eq!(conds, vec![Some(false), Some(true)]);
    assert!(!rif.steps.iter().any(|s| s.line == 4 || s.line == 8));
}

#[test]
fn t9_t10_t13_limits_sameline_and_speed_delay() {
    let inf = r#"int main() {
  int i = 0;
  while (i < 10000000) {
    i = i + 1;
  }
  return 0;
}"#;
    let lim = record_creative(
        inf,
        None,
        None,
        Some(TraceLimits {
            max_steps: Some(500),
            ..Default::default()
        }),
    );
    assert_eq!(lim.status, "limit_exceeded");
    assert_eq!(lim.reason.as_deref(), Some("steps"));
    assert!(lim.steps.len() <= 500);

    let same_line = "int main() {\nfor (int i = 0; i < 3; i++) { fd(40); lt(60); }\nreturn 0;\n}";
    let rs = record_creative(same_line, None, None, None);
    assert_eq!(rs.status, "finished");
    let stmt_line2: Vec<_> = rs
        .steps
        .iter()
        .filter(|s| s.line == 2 && s.step_kind == "stmt")
        .collect();
    assert_eq!(stmt_line2.len(), 6);
    assert_ne!(stmt_line2[0].col, stmt_line2[1].col);
    assert_ne!(stmt_line2[0].stmt_id, stmt_line2[1].stmt_id);
    let total_lines: usize = stmt_line2
        .iter()
        .map(|s| {
            s.draws_after
                .iter()
                .filter(|c| matches!(c, DrawCommand::HostSyscall { action, .. } if action == "line"))
                .count()
        })
        .sum();
    assert_eq!(total_lines, 3);

    let speed_code = r#"int main() {
  speed(5);
  for (int i = 0; i < 3; i++) {
    fd(40);
    delay(100);
  }
  return 0;
}"#;
    let rspd = record_creative(speed_code, None, None, None);
    assert_eq!(rspd.status, "finished");
    let fds: Vec<_> = rspd
        .steps
        .iter()
        .filter(|s| s.line == 4 && s.step_kind == "stmt")
        .collect();
    assert_eq!(fds.len(), 3);
    for fd_step in &fds {
        let line_cnt = fd_step
            .draws_after
            .iter()
            .filter(|c| matches!(c, DrawCommand::HostSyscall { action, .. } if action == "line"))
            .count();
        assert_eq!(line_cnt, 1);
    }
    let delays: Vec<_> = rspd
        .steps
        .iter()
        .filter(|s| s.line == 5 && s.step_kind == "stmt")
        .collect();
    assert_eq!(delays.len(), 3);
    assert_eq!(delays[0].delay_ms, Some(100));
}

#[test]
fn t14_function_step_into_and_recursion() {
    let code = r#"int addOne(int x) {
  x = x + 1;
  return x;
}
int main() {
  int x = 99;
  int a = 10;
  int b = addOne(a);
  cout << b;
  return 0;
}"#;
    let res = record_creative(code, None, None, None);
    assert_eq!(res.status, "finished");
    assert_eq!(res.stdout, "11");

    let inner = res
        .steps
        .iter()
        .find(|s| s.line == 2 && s.step_kind == "stmt")
        .expect("step inside addOne");
    assert_eq!(inner.function_name.as_deref(), Some("addOne"));
    assert_eq!(inner.call_depth, Some(1));
    assert_eq!(as_int(inner.vars.get("x")), 10);
    assert_eq!(as_int(inner.vars_after.get("x")), 11);

    let assign_b = res
        .steps
        .iter()
        .find(|s| s.line == 8 && s.step_kind == "stmt")
        .expect("assign b in main");
    assert_eq!(assign_b.function_name.as_deref(), Some("main"));
    assert_eq!(assign_b.call_depth, Some(0));
    assert_eq!(as_int(assign_b.vars_after.get("b")), 11);
    assert_eq!(as_int(assign_b.vars_after.get("x")), 99);

    let rec_code = r#"int f(int n) {
  if (n <= 1) return 1;
  return n * f(n - 1);
}
int main() {
  int ans = f(4);
  cout << ans;
  return 0;
}"#;
    let rrec = record_creative(rec_code, None, None, None);
    assert_eq!(rrec.status, "finished");
    assert_eq!(rrec.stdout, "24");
    let max_depth = rrec
        .steps
        .iter()
        .filter_map(|s| s.call_depth)
        .max()
        .unwrap_or(0);
    assert_eq!(max_depth, 4);
}

#[test]
fn t15_while_cin_eof_and_chained_cin_rollback_and_watch_array() {
    let while_cin = r#"int main() {
  int x, sum = 0;
  while (cin >> x) {
    sum = sum + x;
  }
  cout << sum;
  return 0;
}"#;
    let r1 = record_creative(while_cin, Some("1 2 3\n"), None, None);
    assert_eq!(r1.status, "finished");
    assert_eq!(r1.stdout, "6");
    assert_eq!(r1.steps.iter().filter(|s| s.line == 4).count(), 3);

    let r0 = record_creative(while_cin, Some(""), None, None);
    assert_eq!(r0.status, "finished");
    assert_eq!(r0.stdout, "0");
    assert_eq!(r0.steps.iter().filter(|s| s.line == 4).count(), 0);

    // Chained cin atomic rollback with TraceSession
    let chained = r#"int main() {
  int a = -1, b = -1;
  cin >> a >> b;
  cout << a << "," << b;
  return 0;
}"#;
    let mut sess = CoreTraceSession::new(Some(64), Some("creative".to_string()))
        .with_extension_factory(creative_factory);
    let init = sess.init(
        chained,
        Some("7\n"),
        Some("creative"),
        None,
        Some(TraceLimits {
            eof_policy: Some(EofPolicy::Pause),
            ..Default::default()
        }),
    );
    assert!(matches!(init, TraceInitResult::Ready { next_line: 2, .. }));

    // Step 1: int a = -1, b = -1;
    assert!(matches!(sess.next(), TraceStepResult::Step { .. }));
    // Step 2: cin >> a >> b; -> needs_input on line 3
    match sess.next() {
        TraceStepResult::NeedsInput { input_line, .. } => assert_eq!(input_line, 3),
        other => panic!("expected NeedsInput, got {:?}", other),
    }

    // Feed remaining input and resume
    sess.feed_input("8\n");
    match sess.next() {
        TraceStepResult::Step { step } => {
            assert_eq!(step.line, 3);
            assert_eq!(as_int(step.vars_after.get("a")), 7);
            assert_eq!(as_int(step.vars_after.get("b")), 8);
        }
        other => panic!("expected Step after feedInput, got {:?}", other),
    }
    // cout << a << "," << b;
    match sess.next() {
        TraceStepResult::Step { step } => assert_eq!(step.stdout_after, "7,8"),
        other => panic!("expected cout Step, got {:?}", other),
    }
    // return 0; -> exit step, then finished
    assert!(matches!(sess.next(), TraceStepResult::Step { .. }));
    match sess.next() {
        TraceStepResult::Finished { stdout, .. } => assert_eq!(stdout, "7,8"),
        other => panic!("expected Finished, got {:?}", other),
    }

    // watchVars array indexing + do-while verification
    let arr_do = r#"int main() {
  int a[3] = {10, 20, 30};
  int i = 0;
  do {
    a[i] = a[i] + 1;
    i = i + 1;
  } while (i < 3);
  return 0;
}"#;
    let rarr = record_creative(
        arr_do,
        None,
        Some(vec!["a[0]".to_string(), "a[2]".to_string()]),
        None,
    );
    assert_eq!(rarr.status, "finished");
    let last = rarr.steps.last().unwrap();
    assert_eq!(as_int(last.vars_after.get("a[0]")), 11);
    assert_eq!(as_int(last.vars_after.get("a[2]")), 31);
}
