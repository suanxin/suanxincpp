use suanxincpp_core::lexer::Lexer;
use suanxincpp_core::parser::Parser;
use suanxincpp_core::vm::{VirtualMachine, StepResult};

fn run_test_code(source: &str, stdin_input: &str) -> (String, i32) {
    let mut lexer = Lexer::new(source);
    let tokens = lexer.tokenize().expect("词法解析失败");
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().expect("语法解析失败");
    let mut vm = VirtualMachine::new_with_mode(program, None, suanxincpp_core::engine_mode::EngineMode::Csp);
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
    (stdout, exit_code)
}

#[test]
fn test_exact_user_code_complement_arithmetic() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;

int compToDec(string s)
{
    int val = 0;
    if (s[0] == '0')
    {
        // 正数
        for (int i = 0; i < 8; i++)
        {
            val = val * 2 + (s[i] - '0');
        }
        return val;
    }
    else
    {
        // 负数：补码转原码再计算
        // 也可以直接按权处理（符号位按负数权）
        // 简便：先转为无符号数，若>=128则减去256
        unsigned int u = 0;
        for (int i = 0; i < 8; i++)
        {
            u = u * 2 + (s[i] - '0');
        }
        if (u >= 128)
        {
            return (int)(u - 256);
        }
        else
        {
            return (int)u;
        }
    }
}

string decToComp8(int n)
{
    if (n < -128 || n > 127) return "";
    if (n >= 0)
    {
        string s = "";
        for (int i = 0; i < 8; i++)
        {
            s = char('0' + (n & 1)) + s;
            n >>= 1;
        }
        return s;
    }
    else
    {
        if (n == -128) return "10000000";
        int pos = -n;
        string s = "";
        for (int i = 0; i < 7; i++)
        {
            s = char('0' + (pos & 1)) + s;
            pos >>= 1;
        }
        string orig = "1" + s;
        string inv = orig;
        for (int i = 1; i < 8; i++)
        {
            inv[i] = (orig[i] == '0') ? '1' : '0';
        }
        string comp = inv;
        int carry = 1;
        for (int i = 7; i >= 0 && carry > 0; i--)
        {
            if (comp[i] == '0')
            {
                comp[i] = '1';
                carry = 0;
            }
            else
            {
                comp[i] = '0';
                carry = 1;
            }
        }
        return comp;
    }
}

int main()
{
    string a, b;
    cin >> a >> b;
    int va = compToDec(a);
    int vb = compToDec(b);
    int sum = va + vb;
    // 截断到8位范围，但decToComp8内部会处理
    string ans = decToComp8(sum);
    cout << ans << endl;
    return 0;
}
"#;

    // Test positive addition: 5 (00000101) + 3 (00000011) = 8 (00001000)
    let (out1, code1) = run_test_code(code, "00000101 00000011\n");
    assert_eq!(code1, 0);
    assert_eq!(out1.trim(), "00001000");

    // Test negative addition: -5 (11111011) + 3 (00000011) = -2 (11111110)
    let (out2, code2) = run_test_code(code, "11111011 00000011\n");
    assert_eq!(code2, 0);
    assert_eq!(out2.trim(), "11111110");
}

#[test]
fn test_unsigned_types_and_casts() {
    let code = r#"
#include <iostream>
using namespace std;

int main() {
    unsigned int a = 300;
    unsigned b = 200;
    unsigned long long c = 10000000000ULL;
    int x = (int)(a - 400); // 300 - 400 = -100
    unsigned int u = (unsigned int)x;
    int y = (int)u;
    cout << a << " " << b << " " << x << " " << y << endl;
    return 0;
}
"#;

    let (out, code) = run_test_code(code, "");
    assert_eq!(code, 0);
    assert_eq!(out.trim(), "300 200 -100 -100");
}

#[test]
fn test_functional_casts() {
    let code = r#"
#include <iostream>
#include <string>
using namespace std;

int main() {
    char c = char('0' + 7);
    int n = int(3.14);
    double d = double(42);
    bool b = bool(1);
    string s = string("hello");
    cout << c << " " << n << " " << d << " " << b << " " << s << endl;
    return 0;
}
"#;

    let (out, code) = run_test_code(code, "");
    assert_eq!(code, 0);
    assert_eq!(out.trim(), "7 3 42 1 hello");
}

#[test]
fn test_compound_bitwise_assignments() {
    let code = r#"
#include <iostream>
using namespace std;

int main() {
    int x = 16;
    x >>= 2; // 4
    x <<= 3; // 32
    x &= 48; // 32 & 48 = 32
    x |= 3;  // 32 | 3 = 35
    x ^= 1;  // 35 ^ 1 = 34
    cout << x << endl;
    return 0;
}
"#;

    let (out, code) = run_test_code(code, "");
    assert_eq!(code, 0);
    assert_eq!(out.trim(), "34");
}

#[test]
fn test_fixed_and_setprecision_exact_user_line() {
    let code = r#"
#include <iostream>
#include <iomanip>
using namespace std;

int main() {
    double avg_wait = 3.14159;
    cout << fixed << setprecision(2) << avg_wait << endl;
    double zero = 0.0;
    double half = 3.5;
    cout << fixed << setprecision(2) << half << " " << zero << endl;
    return 0;
}
"#;

    let (out, code) = run_test_code(code, "");
    assert_eq!(code, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(lines[0], "3.14");
    assert_eq!(lines[1], "3.50 0.00");
}

#[test]
fn test_stream_manipulators_and_formatting() {
    let code = r#"
#include <iostream>
#include <iomanip>
using namespace std;

int main() {
    // setw and setfill
    cout << setfill('*') << setw(6) << 42 << endl;

    // hex and boolalpha
    cout << hex << 255 << " " << boolalpha << true << " " << noboolalpha << true << endl;

    // method precision
    cout.precision(3);
    cout << fixed << 1.2 << endl;

    // variable shadowing: ensure left/right variable names don't conflict with manipulators
    int left = 10, right = 20;
    cout << dec << left << " " << right << endl;

    return 0;
}
"#;

    let (out, code) = run_test_code(code, "");
    assert_eq!(code, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(lines[0], "****42");
    assert_eq!(lines[1], "ff true 1");
    assert_eq!(lines[2], "1.200");
    assert_eq!(lines[3], "10 20");
}

#[test]
fn test_priority_queue_max_heap() {
    let code = r#"
#include <iostream>
#include <queue>
using namespace std;

int main() {
    priority_queue<int> pq;
    pq.push(30);
    pq.push(10);
    pq.push(50);
    pq.push(20);

    cout << "size: " << pq.size() << endl;

    while (!pq.empty()) {
        cout << pq.top() << " ";
        pq.pop();
    }
    cout << endl;
    return 0;
}
"#;

    let (out, code) = run_test_code(code, "");
    assert_eq!(code, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(lines[0], "size: 4");
    assert_eq!(lines[1], "50 30 20 10");
}

#[test]
fn test_priority_queue_min_heap_and_types() {
    let code = r#"
#include <iostream>
#include <queue>
#include <vector>
#include <string>
using namespace std;

int main() {
    // Min-heap (greater<int>>) testing >> angle bracket resolution
    priority_queue<int, vector<int>, greater<int>> min_pq;
    min_pq.push(30);
    min_pq.push(10);
    min_pq.push(50);
    min_pq.push(20);

    while (!min_pq.empty()) {
        cout << min_pq.top() << " ";
        min_pq.pop();
    }
    cout << endl;

    // String priority queue (max-heap)
    priority_queue<string> str_pq;
    str_pq.push("apple");
    str_pq.push("pear");
    str_pq.push("banana");

    while (!str_pq.empty()) {
        cout << str_pq.top() << " ";
        str_pq.pop();
    }
    cout << endl;

    return 0;
}
"#;

    let (out, code) = run_test_code(code, "");
    assert_eq!(code, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(lines[0], "10 20 30 50");
    assert_eq!(lines[1], "pear banana apple");
}

#[test]
fn test_struct_stream_io_and_types() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;
struct student{
  string n;
  int ag;
  double s;
};student a;
int main() {
    cin>>a.n>>a.ag>>a.s;
    cout<<a.n<<endl<<a.ag<<endl;
    printf("%.2f\n",a.s);
    return 0;
}
"#;
    let (out, code) = run_test_code(code, "Alice 12 95.5");
    assert_eq!(code, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(lines[0], "Alice");
    assert_eq!(lines[1], "12");
    assert_eq!(lines[2], "95.50");

    // Also test local struct declaration
    let local_code = r#"
#include <bits/stdc++.h>
using namespace std;
struct student{
  string n;
  int ag;
  double s;
};
int main() {
    student b;
    cin>>b.n>>b.ag>>b.s;
    cout<<b.n<<" "<<b.ag<<" ";
    printf("%.2f",b.s);
    return 0;
}
"#;
    let (out_local, code_local) = run_test_code(local_code, "Bob 18 88.25");
    assert_eq!(code_local, 0);
    assert_eq!(out_local.trim(), "Bob 18 88.25");
}

#[test]
fn test_scientific_notation_const_array_size() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;
const int MAXN = 2e5;
const int M = 1e5 + 5;
int a[MAXN];
int b[M];
int main() {
    double eps = 1.5e-3;
    float f1 = 1.0f;
    double d1 = 2.5F;
    double d2 = 2e5f;
    cout << MAXN << " " << M << " " << sizeof(a) / sizeof(a[0]) << " " << (eps < 0.002) << " " << (f1 == 1.0) << " " << (d1 == 2.5) << " " << (d2 == 200000.0) << endl;
    return 0;
}
"#;
    let (out, code) = run_test_code(code, "");
    assert_eq!(code, 0);
    assert_eq!(out.trim(), "200000 100005 200000 1 1 1 1");
}

#[test]
fn test_comma_operator_in_while_and_for() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;

int main() {
    int a, b = 0;
    while (cin >> a, a != 0) {
        b += a;
    }
    int sum = 0;
    for (int i = 0, j = 10; i < j; i++, j--) {
        sum += (i, j);
    }
    cout << b << " " << sum;
    return 0;
}
"#;
    let (out, code) = run_test_code(code, "3 5 2 0");
    assert_eq!(code, 0);
    assert_eq!(out.trim(), "10 40");
}

#[test]
fn test_struct_array_sort_with_custom_comparator() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;

const int MAXN = 105;

struct Student
{
    string name;
    int score;
};

bool cmp(const Student &a, const Student &b)
{
    if (a.score != b.score) return a.score > b.score;
    return a.name < b.name;
}

int main()
{
    int n;
    Student students[MAXN];
    cin >> n;
    for (int i = 0; i < n; i++)
    {
        cin >> students[i].name >> students[i].score;
    }
    sort(students, students + n, cmp);
    for (int i = 0; i < n; i++)
    {
        cout << students[i].name << " " << students[i].score << endl;
    }
    return 0;
}
"#;
    let input = "3\nAlice 90\nBob 95\nCharlie 90\n";
    let (out, code) = run_test_code(code, input);
    assert_eq!(code, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(lines, vec!["Bob 95", "Alice 90", "Charlie 90"]);
}

#[test]
fn test_fast_io_sync_with_stdio_and_tie() {
    let code = r#"
#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    ios_base::sync_with_stdio(false);
    std::ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int x;
    cin >> x;
    cout << x + 1 << endl;
    return 0;
}
"#;
    let (out, code) = run_test_code(code, "41\n");
    assert_eq!(code, 0);
    assert_eq!(out.trim(), "42");
}

#[test]
fn test_struct_operator_overload_sort_and_compare() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;

struct Edge {
    int u, v, w;
    bool operator<(const Edge& rhs) const { return w < rhs.w; }
    bool operator>(const Edge& rhs) const { return w > rhs.w; }
    bool operator==(const Edge& rhs) const { return u == rhs.u && v == rhs.v && w == rhs.w; }
    bool operator!=(const Edge& rhs) const { return !(*this == rhs); }
};

int main() {
    int m;
    cin >> m;
    Edge e[20];
    for (int i = 0; i < m; i++) {
        cin >> e[i].u >> e[i].v >> e[i].w;
    }
    cout << (e[0] < e[1]) << " " << (e[0] > e[1]) << " " << (e[0] == e[2]) << endl;
    sort(e, e + m);
    for (int i = 0; i < m; i++) {
        cout << e[i].u << " " << e[i].v << " " << e[i].w << endl;
    }
    return 0;
}
"#;
    let input = "4\n1 2 10\n2 3 5\n1 2 10\n3 4 7\n";
    let (out, code) = run_test_code(code, input);
    assert_eq!(code, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(
        lines,
        vec!["0 1 1", "2 3 5", "3 4 7", "1 2 10", "1 2 10"]
    );
}

#[test]
fn test_struct_priority_queue_operators() {
    let code_max = r#"
#include <bits/stdc++.h>
using namespace std;

struct Edge {
    int u, v, w;
    bool operator<(const Edge& rhs) const { return w < rhs.w; }
};

int main() {
    priority_queue<Edge> pq;
    pq.push({1, 2, 5});
    pq.push({2, 3, 20});
    pq.push({3, 4, 12});
    cout << pq.top().w << endl;
    while (!pq.empty()) {
        Edge cur = pq.top();
        pq.pop();
        cout << cur.u << " " << cur.w << endl;
    }
    return 0;
}
"#;
    let (out_max, code_max_exit) = run_test_code(code_max, "");
    assert_eq!(code_max_exit, 0);
    let lines_max: Vec<&str> = out_max.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(lines_max, vec!["20", "2 20", "3 12", "1 5"]);

    let code_min_trick = r#"
#include <bits/stdc++.h>
using namespace std;

struct Edge {
    int u, v, w;
    bool operator<(const Edge& rhs) const { return w > rhs.w; }
};

int main() {
    priority_queue<Edge> pq;
    pq.push({1, 2, 15});
    pq.push({2, 3, 4});
    pq.push({3, 4, 9});
    cout << pq.top().w << endl;
    while (!pq.empty()) {
        cout << pq.top().w << " ";
        pq.pop();
    }
    return 0;
}
"#;
    let (out_min_trick, code_min_trick_exit) = run_test_code(code_min_trick, "");
    assert_eq!(code_min_trick_exit, 0);
    let lines_min_trick: Vec<&str> = out_min_trick.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(lines_min_trick, vec!["4", "4 9 15"]);

    let code_greater = r#"
#include <bits/stdc++.h>
using namespace std;

struct Edge {
    int u, v, w;
    bool operator>(const Edge& rhs) const { return w > rhs.w; }
};

int main() {
    priority_queue<Edge, vector<Edge>, greater<Edge>> pq;
    pq.push({1, 2, 30});
    pq.push({2, 3, 8});
    pq.push({3, 4, 14});
    while (!pq.empty()) {
        Edge cur = pq.top();
        pq.pop();
        cout << cur.w << " ";
    }
    return 0;
}
"#;
    let (out_greater, code_greater_exit) = run_test_code(code_greater, "");
    assert_eq!(code_greater_exit, 0);
    assert_eq!(out_greater.trim(), "8 14 30");
}

#[test]
fn test_struct_member_functions_and_this() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;

struct Edge {
    int u, v, w;
    int helper() const {
        return u + v;
    }
    int cost() const {
        return helper() + w;
    }
    void add(int d) {
        w += d;
    }
    void set_w(int w) {
        this->w = w;
    }
};

int main() {
    Edge e[3];
    e[0].u = 1; e[0].v = 2; e[0].w = 10;
    e[1].u = 3; e[1].v = 4; e[1].w = 20;

    e[0].add(5);
    e[1].set_w(99);
    Edge* p = &e[1];

    cout << e[0].cost() << " " << p->cost() << " " << e[1].w << endl;

    vector<Edge> vec;
    vec.push_back(e[0]);
    vec[0].add(2);
    cout << vec[0].w << " " << vec[0].cost() << endl;
    return 0;
}
"#;
    let (out, code) = run_test_code(code, "");
    assert_eq!(code, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(lines, vec!["18 106 99", "17 20"]);
}

#[test]
fn test_struct_review_edge_cases() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;

struct Edge {
    int u, v, w;
    bool operator<(const Edge& rhs) const { return w <= rhs.w; }
    bool operator==(const Edge& rhs) const { return u == rhs.u && v == rhs.v && w == rhs.w; }
    int cost(void) const { return u + v + w; }
    bool same(const Edge& u) const { return u == *this; }
    Edge clone(void) const { return *this; }
};

struct Node {
    Edge* p;
    int id;
};

int main() {
    Edge e[3];
    e[0].u = 7; e[0].v = 2; e[0].w = 5;
    e[1].u = 7; e[1].v = 2; e[1].w = 5;
    e[2].u = 1; e[2].v = 1; e[2].w = 3;

    // 1. 非严格比较器排序不死循环 + void 参数
    sort(e, e + 3);
    cout << e[0].w << " " << e[1].w << " " << e[2].cost() << endl;

    // 2. 字段 0 取地址解引用
    int* pf = &e[0].u;
    cout << *pf << endl;

    // 3. 结构体指针比较不误走 operator==
    Edge s1 = {7, 2, 5};
    Edge s2 = {7, 2, 5};
    Edge* sp1 = &s1;
    Edge* sp2 = &s2;
    Edge* ep0 = &e[0];
    Edge* ep1 = &e[1];
    cout << (sp1 == sp2) << " " << (ep0 == ep1) << " " << (ep0 == &e[0]) << endl;

    // 4. 字段 0 指针赋值不覆盖整个结构体
    Node n;
    n.id = 42;
    n.p = &s1;
    cout << n.id << " " << n.p->w << endl;

    // 5. 同名引用形参遮蔽字段 0 且别名 *this
    cout << s1.same(s1) << endl;

    // 6. 方法调用和容器比较不重复求值副作用
    vector<string> vs;
    vs.push_back("hi");
    int i = 0;
    int sz = vs[i++].size();
    cout << i << " " << sz << endl;

    // 7. 容器元素调用返回 *this 不悬空
    vector<Edge> vec;
    vec.push_back(s1);
    Edge c = vec[0].clone();
    cout << c.u << " " << c.v << " " << c.w << endl;
    return 0;
}
"#;
    let (out, code) = run_test_code(code, "");
    assert_eq!(code, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(
        lines,
        vec![
            "3 5 14",
            "1",
            "0 0 1",
            "42 5",
            "1",
            "1 2",
            "7 2 5",
        ]
    );
}

#[test]
fn test_kruskal_mst_vector_struct_begin_end_iota() {
    let kruskal_code = r#"
#include <bits/stdc++.h>
using namespace std;

struct Edge {
    int u, v;
    long long w;
    bool operator<(const Edge& rhs) const { return w < rhs.w; }
};

int findRoot(vector<int>& fa, int x) {
    return fa[x] == x ? x : fa[x] = findRoot(fa, fa[x]);
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n, m;
    if (!(cin >> n >> m)) return 0;
    vector<Edge> edges(m);
    for (int i = 0; i < m; ++i) cin >> edges[i].u >> edges[i].v >> edges[i].w;
    sort(edges.begin(), edges.end());

    vector<int> fa(n + 1);
    iota(fa.begin(), fa.end(), 0);
    long long ans = 0;
    int cnt = 0;
    for (int i = 0; i < m; ++i) {
        int ru = findRoot(fa, edges[i].u);
        int rv = findRoot(fa, edges[i].v);
        if (ru != rv) {
            fa[ru] = rv;
            ans += edges[i].w;
            if (++cnt == n - 1) break;
        }
    }
    if (cnt < n - 1) cout << "orz\n";
    else cout << ans << '\n';
    return 0;
}
"#;

    // 1. 连通图（含超过 32 位整型范围的 long long 边权，以及 5 条边以覆盖原越界场景）
    let input_mst = "4 5\n1 2 10000000000\n2 3 20000000000\n3 4 30000000000\n1 3 5000000000\n2 4 40000000000\n";
    let (out_mst, code_mst) = run_test_code(kruskal_code, input_mst);
    assert_eq!(code_mst, 0);
    assert_eq!(out_mst.trim(), "45000000000");

    // 2. 非连通图输出 orz
    let input_disc = "4 2\n1 2 5\n3 4 7\n";
    let (out_disc, code_disc) = run_test_code(kruskal_code, input_disc);
    assert_eq!(code_disc, 0);
    assert_eq!(out_disc.trim(), "orz");

    // 3. 空输入直接安全退出
    let (out_eof, code_eof) = run_test_code(kruskal_code, "");
    assert_eq!(code_eof, 0);
    assert_eq!(out_eof.trim(), "");

    // 4. vector<Struct> 直接字段赋值、resize、pop_back、clear 与深拷贝互不干扰
    let vec_lifecycle_code = r#"
#include <bits/stdc++.h>
using namespace std;

struct Edge {
    int u, v;
    long long w;
};

int main() {
    vector<Edge> a(2);
    a[0].u = 1; a[0].v = 2; a[0].w = 100;
    a[1].u = 3; a[1].v = 4; a[1].w = 200;

    vector<Edge> b = a;
    b[0].w = 999;

    a.resize(3);
    a[2].w = 300;
    a.pop_back();

    cout << a[0].w << " " << b[0].w << " " << a.size() << endl;
    a.clear();
    cout << a.empty() << endl;

    // 5. vector<Struct> 整体赋值（含空 vector 赋值）、fill、iota 类型保留、按值传 vector、以及指针成员结构体赋值
    vector<Edge> empty_v;
    empty_v = b;
    empty_v[0].w = 777;
    cout << empty_v.size() << " " << empty_v[0].w << " " << b[0].w << endl;

    Edge tmpl = {5, 6, 42};
    fill(empty_v.begin(), empty_v.end(), tmpl);
    empty_v.clear();
    cout << tmpl.w << endl;

    vector<int> nums(3);
    iota(nums.begin(), nums.end(), 1.5);
    cout << nums[0] << " " << nums[1] << " " << nums[2] << endl;
    return 0;
}
"#;
    let (out_vec, code_vec) = run_test_code(vec_lifecycle_code, "");
    assert_eq!(code_vec, 0);
    let lines: Vec<&str> = out_vec.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(lines, vec!["100 999 2", "1", "2 777 999", "42", "1 2 3"]);

    // 6. 按值传递 vector 与含结构体指针首字段的结构体赋值
    let extra_code = r#"
#include <bits/stdc++.h>
using namespace std;

struct Edge { int u, v, w; };
struct Node { Edge* p; int id; };

void sort_copy(vector<int> v) {
    sort(v.begin(), v.end());
    cout << v[0] << " " << v[1] << " " << v[2] << endl;
}

int main() {
    vector<int> orig = {3, 1, 2};
    sort_copy(orig);
    cout << orig[0] << " " << orig[1] << " " << orig[2] << endl;

    Edge e = {1, 2, 99};
    Node n1 = {&e, 10}, n2;
    n2.p = &e;
    n2.id = 20;
    n1 = n2;
    cout << n1.id << " " << e.u << " " << e.w << endl;
    return 0;
}
"#;
    let (out_extra, code_extra) = run_test_code(extra_code, "");
    assert_eq!(code_extra, 0);
    let extra_lines: Vec<&str> = out_extra.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(extra_lines, vec!["1 2 3", "3 1 2", "20 1 99"]);
}

#[test]
fn test_prim_2d_vector_and_nested_vector_ops() {
    let prim_code = r#"
#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    if (!(cin >> n)) return 0;
    vector<vector<long long> > g(n + 1, vector<long long>(n + 1));
    for (int i = 1; i <= n; ++i) {
        for (int j = 1; j <= n; ++j) cin >> g[i][j];
    }

    const long long INF = (long long)4e18;
    vector<long long> dist(n + 1, INF);
    vector<bool> vis(n + 1, false);
    dist[1] = 0;

    long long total = 0, max_edge = 0;
    for (int iter = 1; iter <= n; ++iter) {
        int u = -1;
        for (int i = 1; i <= n; ++i) {
            if (!vis[i] && (u == -1 || dist[i] < dist[u])) u = i;
        }
        if (u == -1 || dist[u] == INF) {
            cout << "orz\n";
            return 0;
        }
        vis[u] = true;
        total += dist[u];
        if (dist[u] > max_edge) max_edge = dist[u];
        for (int v = 1; v <= n; ++v) {
            if (!vis[v] && g[u][v] < dist[v]) dist[v] = g[u][v];
        }
    }
    cout << total << ' ' << max_edge << '\n';
    return 0;
}
"#;

    // 1. 连通图 Prim（含 >32位 边权）：1-2 (5000000000), 2-3 (3000000000), 1-3 (10000000000) -> total=8000000000, max_edge=5000000000
    let inf = "4000000000000000000";
    let input_ok = format!(
        "3\n0 5000000000 10000000000\n5000000000 0 3000000000\n10000000000 3000000000 0\n"
    );
    let (out_ok, code_ok) = run_test_code(prim_code, &input_ok);
    assert_eq!(code_ok, 0);
    assert_eq!(out_ok.trim(), "8000000000 5000000000");

    // 2. 非连通图输出 orz
    let input_disc = format!(
        "3\n0 5 {inf}\n5 0 {inf}\n{inf} {inf} 0\n"
    );
    let (out_disc, code_disc) = run_test_code(prim_code, &input_disc);
    assert_eq!(code_disc, 0);
    assert_eq!(out_disc.trim(), "orz");

    // 3. 空输入安全退出
    let (out_eof, code_eof) = run_test_code(prim_code, "");
    assert_eq!(code_eof, 0);
    assert_eq!(out_eof.trim(), "");

    // 4. 无空格 >> 嵌套、邻接表 push_back/size/range-for/sort、行赋值、深拷贝隔离、3D vector
    let nested_code = r#"
#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<vector<long long>> g(3, vector<long long>(3, 1));
    g[1] = vector<long long>(3, 7);
    auto g2 = g;
    g2[1][2] = 99;
    cout << g[1][2] << " " << g2[1][2] << endl;

    vector<vector<int>> adj(4);
    adj[1].push_back(30);
    adj[1].push_back(10);
    adj[1].push_back(20);
    sort(adj[1].begin(), adj[1].end());
    cout << adj[1].size();
    for (auto v : adj[1]) cout << " " << v;
    cout << endl;

    vector<vector<vector<int>>> dp(2, vector<vector<int>>(2, vector<int>(2, 5)));
    dp[1][0][1] = 42;
    cout << dp[0][0][1] << " " << dp[1][0][1] << endl;
    return 0;
}
"#;
    let (out_nested, code_nested) = run_test_code(nested_code, "");
    assert_eq!(code_nested, 0);
    let lines: Vec<&str> = out_nested.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(lines, vec!["7 99", "3 10 20 30", "5 42"]);
}

#[test]
fn test_nested_vector_and_ref_review_fixes() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;

struct Node {
    int id;
    long long w;
};

vector<int> make_row(int a, int b) {
    vector<int> res;
    res.push_back(a);
    res.push_back(b);
    return res;
}

Node make_node(int id, long long w) {
    Node x;
    x.id = id;
    x.w = w;
    return x;
}

void add_edge(vector<int>& row, int v) {
    row.push_back(v);
}

int sum_nodes(vector<Node>& nodes) {
    int s = 0;
    for (auto& nd : nodes) s += nd.id;
    return s;
}

bool cmp_row(vector<int> a, vector<int> b) {
    return a[0] > b[0];
}

int main() {
    // 1. range-for ref vs value on 2D vector
    vector<vector<int>> adj(2);
    for (auto& row : adj) {
        row.push_back(1);
    }
    for (auto row : adj) {
        row.push_back(99);
    }
    cout << adj[0].size() << " " << adj[1].size() << endl;

    // 2. auto = vector<int>(n, val) & auto it = lower_bound(...)
    auto v = vector<int>(5, 1);
    v[3] = 4;
    v[4] = 8;
    auto it = lower_bound(v.begin(), v.end(), 4);
    cout << v.size() << " " << v[4] << " " << (it - v.begin()) << endl;

    // 3. auto x = g[1] on vector<Struct> survives pop_back
    vector<Node> g(2);
    g[0] = make_node(1, 10);
    g[1] = make_node(2, 20);
    auto x = g[1];
    g.pop_back();
    cout << x.id << " " << x.w << " " << sum_nodes(g) << endl;

    // 4. free function returning local vector<int> & vector<int>& param bound to adj[1]
    auto r = make_row(7, 8);
    vector<int> r2 = make_row(9, 10);
    add_edge(adj[1], 42);
    cout << r.size() << " " << r[1] << " " << r2[0] << " " << adj[1].size() << " " << adj[1][1] << endl;

    // 5. sort comparator taking vector<int> by value
    vector<vector<int>> rows;
    rows.push_back(make_row(3, 1));
    rows.push_back(make_row(9, 2));
    sort(rows.begin(), rows.end(), cmp_row);
    cout << rows[0][0] << " " << rows[1][0] << endl;
    return 0;
}
"#;
    let (out, code_exit) = run_test_code(code, "");
    assert_eq!(code_exit, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(
        lines,
        vec![
            "1 1",
            "5 8 3",
            "2 20 1",
            "2 8 9 2 42",
            "9 3",
        ]
    );

    // 6. adj[100].size() 越界必须直接报错而不是静默读取外层 vector 长度
    let oob_code = r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    vector<vector<int>> adj(2);
    cout << adj[100].size() << endl;
    return 0;
}
"#;
    let mut lexer = Lexer::new(oob_code);
    let tokens = lexer.tokenize().unwrap();
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().unwrap();
    let mut vm = VirtualMachine::new_with_mode(program, None, suanxincpp_core::engine_mode::EngineMode::Csp);
    vm.initialize().unwrap();
    let res = vm.run_slice(10_000);
    match res {
        StepResult::Error(diag) => {
            assert!(diag.message.contains("越界"), "预期越界报错，实际收到: {}", diag.message);
        }
        other => panic!("adj[100].size() 应当报错，实际结果: {:?}", other),
    }
}

fn parse_error_message(source: &str) -> String {
    let mut lexer = Lexer::new(source);
    let tokens = lexer.tokenize().expect("词法解析应当成功");
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let err = parser.parse_program().expect_err("语法解析应当返回错误");
    err.message
}

#[test]
fn test_size_t_for_loop_and_graph_traversal() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;

vector<int> gg[10];

int main() {
    vector<int> g[10];
    int u = 1;
    g[u].push_back(2);
    g[u].push_back(5);
    g[u].push_back(9);
    for (size_t i = 0; i < g[u].size(); i++) {
        cout << g[u][i] << " ";
    }
    cout << endl;

    gg[u].push_back(3);
    gg[u].push_back(7);
    for (size_t i = 0; i < gg[u].size(); i++) {
        cout << gg[u][i] << " ";
    }
    cout << endl;
    return 0;
}
"#;
    let (out, exit_code) = run_test_code(code, "");
    assert_eq!(exit_code, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(lines, vec!["2 5 9", "3 7"]);
}

#[test]
fn test_standard_integer_aliases_casts_and_ops() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;

int main() {
    std::size_t a = 3;
    a++;
    a += 4;
    a--;
    ssize_t b = -2;
    ptrdiff_t c = 5;
    int32_t d = -10;
    uint32_t e = 20;
    int64_t f = 1000000000000;
    uint64_t g = 42;
    long double ld = 1.5;

    cout << a << " " << b << " " << c << " " << d << " " << e << " " << f << " " << g << " " << ld << endl;
    cout << sizeof(size_t) << endl;

    int x = 7;
    size_t c1 = (size_t)x;
    size_t c2 = size_t(x);
    size_t c3 = (size_t(x) + 1);
    cout << c1 << " " << c2 << " " << c3 << endl;

    vector<size_t> v;
    v.push_back(10);
    v.push_back(20);
    size_t sum = 0;
    for (size_t val : v) {
        sum += val;
    }
    cout << sum << endl;
    return 0;
}
"#;
    let (out, exit_code) = run_test_code(code, "");
    assert_eq!(exit_code, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(
        lines,
        vec![
            "7 -2 5 -10 20 1000000000000 42 1.5",
            "8",
            "7 7 8",
            "30",
        ]
    );
}

#[test]
fn test_unsupported_types_and_decls_emit_fallback() {
    let cases = vec![
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    for (MyUnknownType i = 0; i < 3; i++) {}
    return 0;
}
"#,
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    MyUnknownType x = 1;
    return 0;
}
"#,
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    string s = "abc";
    for (string::size_type i = 0; i < s.size(); i++) {}
    return 0;
}
"#,
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    vector<int> v;
    for (const MyUnknownType x : v) {}
    return 0;
}
"#,
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    array<int, 3> a;
    return 0;
}
"#,
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    deque<vector<int>> dq;
    return 0;
}
"#,
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    static int cnt = 0;
    return 0;
}
"#,
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    using ll = long long;
    return 0;
}
"#,
    ];

    for (idx, code) in cases.iter().enumerate() {
        let msg = parse_error_message(code);
        assert!(
            msg.contains("[FALLBACK: UNSUPPORTED_SYNTAX]"),
            "用例 {} 预期触发云端降级，实际报错: {}",
            idx,
            msg
        );
        assert!(
            !msg.contains("缺少"),
            "用例 {} 不应误报为缺少标点，实际报错: {}",
            idx,
            msg
        );
    }
}

#[test]
fn test_genuine_missing_semicolon_preserved() {
    let msg1 = parse_error_message(
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    int i = 0;
    for (i = 0 i < 5; i++) {}
    return 0;
}
"#,
    );
    assert!(!msg1.contains("FALLBACK"), "不应误判降级: {}", msg1);
    assert!(msg1.contains("for 初始化后缺少 ';'"), "实际报错: {}", msg1);

    let msg2 = parse_error_message(
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    int a = 1;
    int b = 0;
    a
    b = 2;
    return 0;
}
"#,
    );
    assert!(!msg2.contains("FALLBACK"), "不应误判降级: {}", msg2);
    assert!(msg2.contains("表达式语句末尾缺少分号 ';'"), "实际报错: {}", msg2);

    let msg3 = parse_error_message(
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    cout << "hello"
    return 0;
}
"#,
    );
    assert!(!msg3.contains("FALLBACK"), "不应误判降级: {}", msg3);
    assert!(msg3.contains("表达式语句末尾缺少分号 ';'"), "实际报错: {}", msg3);
}

#[test]
fn test_do_while_basic_and_control_flow() {
    let code = r#"
#include <bits/stdc++.h>
using namespace std;

int find_first_over(int target) {
    int x = 1;
    do {
        if (x > target) return x;
        x *= 2;
    } while (x < 1000);
    return -1;
}

template <typename T>
T sum_down(T start) {
    T acc = 0;
    do {
        T cur = start;
        acc += cur;
        start = start - 1;
    } while (start > 0);
    return acc;
}

int main() {
    // 1. 常规 do-while：对折纸张直到超过 8848.0
    double h = 0.0001;
    int cnt = 0;
    do {
        h = h * 2.0;
        cnt = cnt + 1;
    } while (h <= 8848.0);
    cout << cnt << endl;

    // 2. 初始条件为假时循环体仍执行一次
    int once = 0;
    do {
        once += 42;
    } while (false);
    cout << once << endl;

    // 3. break 立即退出，不再求值 while 条件
    int break_runs = 0;
    int cond_evals = 0;
    do {
        break_runs++;
        if (break_runs == 2) break;
    } while (++cond_evals < 10);
    cout << break_runs << " " << cond_evals << endl;

    // 4. continue 跳过循环体剩余语句，但必须继续求值 while 条件（末轮 i=6 时不死循环）
    int i = 0, odd_sum = 0;
    do {
        i++;
        if (i % 2 == 0) continue;
        odd_sum += i;
    } while (i < 6);
    cout << i << " " << odd_sum << endl;

    // 5. return 正常向上返回
    cout << find_first_over(10) << endl;

    // 6. 无大括号单语句循环体
    int single = 0;
    do single++; while (single < 3);
    cout << single << endl;

    // 7. 嵌套 do-while
    int outer = 0, pairs = 0;
    do {
        int inner = 0;
        do {
            inner++;
            if (inner == 2) continue;
            pairs++;
        } while (inner < 3);
        outer++;
    } while (outer < 2);
    cout << pairs << endl;

    // 8. 模板函数内的 do-while 类型替换
    cout << sum_down(4) << endl;
    return 0;
}
"#;
    let (out, exit_code) = run_test_code(code, "");
    assert_eq!(exit_code, 0);
    let lines: Vec<&str> = out.trim().lines().map(|l| l.trim()).collect();
    assert_eq!(
        lines,
        vec![
            "27",
            "42",
            "2 1",
            "6 9",
            "16",
            "3",
            "4",
            "10",
        ]
    );
}

#[test]
fn test_do_while_syntax_errors_span_and_step_limit() {
    // 1. 缺少末尾分号
    let msg_semi = parse_error_message(
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    int x = 0;
    do {
        x++;
    } while (x < 3)
    return 0;
}
"#,
    );
    assert!(!msg_semi.contains("FALLBACK"), "不应误判降级: {}", msg_semi);
    assert!(msg_semi.contains("do-while 语句末尾缺少分号 ';'"), "实际报错: {}", msg_semi);

    // 2. 缺少 while
    let msg_while = parse_error_message(
        r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    do {
        int x = 1;
    } (true);
    return 0;
}
"#,
    );
    assert!(msg_while.contains("do 语句后缺少 'while'"), "实际报错: {}", msg_while);

    // 3. 多行写法下 span 应从 do 所在行开始到末尾 ';' 所在行结束
    let span_code = "#include <bits/stdc++.h>\nusing namespace std;\nint main() {\n    int x = 0;\n    do\n    {\n        x++;\n    } while (x < 1);\n    return 0;\n}\n";
    let mut lexer = Lexer::new(span_code);
    let tokens = lexer.tokenize().expect("词法解析失败");
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().expect("语法解析失败");
    let main_body = program.functions.iter().find(|f| f.name == "main").unwrap().body.as_ref().unwrap();
    let do_stmt = &main_body[1];
    assert_eq!(do_stmt.span().start_line, 5, "span 起始行应指向 do 关键字");
    assert_eq!(do_stmt.span().end_line, 8, "span 结束行应指向末尾分号");

    // 4. 死循环 do {} while (true); 触发步数上限保护
    let inf_code = r#"
#include <bits/stdc++.h>
using namespace std;
int main() {
    do {} while (true);
    return 0;
}
"#;
    let mut lexer = Lexer::new(inf_code);
    let tokens = lexer.tokenize().expect("词法解析失败");
    let header_info = lexer.header_info;
    let mut parser = Parser::new(tokens).with_header_info(header_info);
    let program = parser.parse_program().expect("语法解析失败");
    let mut vm = VirtualMachine::new_with_mode(program, None, suanxincpp_core::engine_mode::EngineMode::Csp);
    vm.step_limit = 200;
    vm.initialize().expect("全局初始化失败");
    let res = vm.run_slice(10_000);
    match res {
        StepResult::Error(diag) => {
            assert!(diag.message.contains("死循环"), "预期触发死循环保护报错，实际: {}", diag.message);
        }
        other => panic!("预期触发死循环保护报错，实际结果: {:?}", other),
    }
}
