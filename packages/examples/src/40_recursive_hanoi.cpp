// 递归汉诺塔 (Recursive Hanoi) - 经典分治与递归步骤输出
int sum = 0;

void move(string a, string b) {
    cout << a << "-->" << b << endl;
    sum++;
}

void f(int n, string a, string b, string c) {
    if (n == 1) {
        move(a, c);
        return;
    }
    f(n - 1, a, c, b);
    move(a, c);
    f(n - 1, b, a, c);
}

int main() {
    int n = 3;

    f(n, "A", "B", "C");
    cout << "Total moves: " << sum << endl;
    return 0;
}
