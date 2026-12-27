// 投币博弈模拟 (Coin Game Simulation) - 双人博弈转移矩阵数值仿真
int main() {
    int a = 10, b = 10;
    cout << "初始金币：A=" << a << ", B=" << b << endl;
    int n = 3;

    for (int i = 0; i < n; i++) {
        int a1 = (i % 2 == 0) ? 1 : 0;
        int b1 = (i % 2 == 1) ? 1 : 0;
        cout << "第 " << i + 1 << " 轮决策：投币 A->" << a1 << ", B->" << b1 << endl;
        if (a1 == 1) {
            a--;
            b += 3;
        }
        if (b1 == 1) {
            b--;
            a += 3;
        }
        cout << "本轮结算后：A=" << a << ", B=" << b << endl;
    }

    if (a == b) {
        cout << "博弈结果：双赢平局 (Win-Win)！" << endl;
    } else {
        cout << "博弈结果：" << (a > b ? "A 获胜！" : "B 获胜！") << endl;
    }

    return 0;
}
