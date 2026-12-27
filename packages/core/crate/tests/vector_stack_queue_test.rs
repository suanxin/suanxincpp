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
        StepResult::Error(err) => {
            eprintln!("VM 运行时错误: {:?}", err);
            -1
        }
        other => {
            eprintln!("VM 未正常完成: {:?}", other);
            -1
        }
    };
    let stdout = vm.builtins.flush_stdout();
    (stdout, exit_code)
}

#[test]
fn test_stack_char_exact_user_snippet() {
    let code = r#"
        #include <bits/stdc++.h>
        using namespace std;
        int main() {
            stack<char> st;
            printf("empty:%d\n", st.empty());
            st.push('x');
            st.push('y');
            printf("size:%d\n", st.size());
            printf("top:%c\n", st.top());
            st.pop();
            printf("top_after_pop:%c\n", st.top());
            st.top() = 'z';
            printf("top_after_assign:%c\n", st.top());
            st.pop();
            printf("empty_at_end:%d\n", st.empty());
            return 0;
        }
    "#;
    let (stdout, code) = run_code(code, "");
    assert_eq!(code, 0);
    assert!(stdout.contains("empty:1"));
    assert!(stdout.contains("size:2"));
    assert!(stdout.contains("top:y"));
    assert!(stdout.contains("top_after_pop:x"));
    assert!(stdout.contains("top_after_assign:z"));
    assert!(stdout.contains("empty_at_end:1"));
}

#[test]
fn test_queue_fifo_and_front_back() {
    let code = r#"
        #include <bits/stdc++.h>
        using namespace std;
        int main() {
            queue<int> q;
            printf("q_empty:%d\n", q.empty());
            q.push(10);
            q.push(20);
            q.push(30);
            printf("q_size:%d\n", q.size());
            printf("front:%d\n", q.front());
            printf("back:%d\n", q.back());
            
            // 测试左值赋值给 front()
            q.front() = 99;
            printf("front_mod:%d\n", q.front());

            // FIFO 出队测试
            q.pop(); // 弹出 99
            printf("next_front:%d\n", q.front()); // 应该为 20
            q.pop(); // 弹出 20
            printf("last_front:%d\n", q.front()); // 应该为 30
            q.pop();
            printf("q_empty_end:%d\n", q.empty());
            return 0;
        }
    "#;
    let (stdout, code) = run_code(code, "");
    assert_eq!(code, 0);
    assert!(stdout.contains("q_empty:1"));
    assert!(stdout.contains("q_size:3"));
    assert!(stdout.contains("front:10"));
    assert!(stdout.contains("back:30"));
    assert!(stdout.contains("front_mod:99"));
    assert!(stdout.contains("next_front:20"));
    assert!(stdout.contains("last_front:30"));
    assert!(stdout.contains("q_empty_end:1"));
}

#[test]
fn test_vector_enhanced_methods_and_initialization() {
    let code = r#"
        #include <bits/stdc++.h>
        using namespace std;
        int main() {
            // 1. 基本增删与首尾访问
            vector<int> v;
            v.push_back(100);
            v.push_back(200);
            v.push_back(300);
            printf("v_front:%d\n", v.front());
            printf("v_back:%d\n", v.back());
            
            v.front() = 111;
            v.back() = 333;
            printf("v_mod_front:%d\n", v.front());
            printf("v_mod_back:%d\n", v.back());

            v.pop_back();
            printf("v_size_after_pop:%d\n", v.size());
            printf("v_new_back:%d\n", v.back());

            // 2. resize 测试
            v.resize(5, 77);
            printf("v_resized_size:%d\n", v.size());
            printf("v_idx3:%d\n", v[3]);
            printf("v_idx4:%d\n", v[4]);

            // 3. 构造函数初始化 vector(count, val)
            vector<int> v2(3, 42);
            printf("v2_size:%d\n", v2.size());
            printf("v2_0:%d\n", v2[0]);
            printf("v2_2:%d\n", v2[2]);

            // 4. 列表初始化
            vector<int> v3 = {1, 2, 3};
            printf("v3_size:%d\n", v3.size());
            printf("v3_1:%d\n", v3[1]);

            // 5. 复制构造与赋值
            vector<int> v4 = v3;
            v4[1] = 999;
            printf("v3_1_orig:%d\n", v3[1]); // 应仍为 2
            printf("v4_1_copy:%d\n", v4[1]); // 应为 999

            v2 = v4;
            printf("v2_assigned_size:%d\n", v2.size());
            printf("v2_assigned_1:%d\n", v2[1]);

            return 0;
        }
    "#;
    let (stdout, code) = run_code(code, "");
    assert_eq!(code, 0);
    assert!(stdout.contains("v_front:100"));
    assert!(stdout.contains("v_back:300"));
    assert!(stdout.contains("v_mod_front:111"));
    assert!(stdout.contains("v_mod_back:333"));
    assert!(stdout.contains("v_size_after_pop:2"));
    assert!(stdout.contains("v_new_back:200"));
    assert!(stdout.contains("v_resized_size:5"));
    assert!(stdout.contains("v_idx3:77"));
    assert!(stdout.contains("v_idx4:77"));
    assert!(stdout.contains("v2_size:3"));
    assert!(stdout.contains("v2_0:42"));
    assert!(stdout.contains("v2_2:42"));
    assert!(stdout.contains("v3_size:3"));
    assert!(stdout.contains("v3_1:2"));
    assert!(stdout.contains("v3_1_orig:2"));
    assert!(stdout.contains("v4_1_copy:999"));
    assert!(stdout.contains("v2_assigned_size:3"));
    assert!(stdout.contains("v2_assigned_1:999"));
}

#[test]
fn test_user_queue_struct_code() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;
struct pri
{
  int idx, time, prio;
};
queue<pri> q;
int p[105],ans[105];
int main() {
  int n;
  cin >> n;
  int maxp = -1;
  for (int i = 1; i <= n; i++)
  {
    int x;
    cin >> x;
    q.push({i, 0, x});
    p[x]++;
    if (x > maxp)
    {
      maxp = x;
    }
  }
  int time = 0;
  while (!q.empty())
  {
      pri pi=q.front();q.pop();
      if(pi.prio==maxp)
      {
        time++;
        ans[pi.idx]=time;
        p[maxp]--;
        while(maxp>0&&p[maxp]==0)
            maxp--;
      }
      else 
      {
        q.push(pi);
      }
  }
  for(int i=1;i<=n;i++)
  {
      cout<<ans[i]<<" ";
  }
  cout<<endl;
  return 0;
}
    "#;
    let (stdout, code) = run_code(code, "3\n1 3 2\n");
    println!("User test stdout: [{}], code: {}", stdout, code);
    assert_eq!(code, 0);
    assert_eq!(stdout.trim(), "3 1 2");
}

