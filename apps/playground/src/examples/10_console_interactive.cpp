// Dev-C++ 原生控制台交互体验
// 程序执行到 cin / scanf 时，控制台光标闪烁等待
// 用户直接在终端打字输入，按 Enter 或粘贴多行即可读取！

int main() {
    int n;
    cout << "=== Dev-C++ 原生终端交互演示 ===" << endl;
    cout << "请输入数据项个数 N: ";
    cin >> n;

    cout << "请依次输入 " << n << " 个数值 (支持空格分隔、换行输入或直接粘贴多行):" << endl;
    double sum = 0;
    for (int i = 1; i <= n; i++) {
        double val;
        cin >> val;
        cout << "  [已读取第 " << i << " 个数]: " << val << endl;
        sum += val;
    }

    cout << "----------------------------------------" << endl;
    if (n > 0) {
        cout << "计算完成！总和: " << sum << "，平均值: " << (sum / n) << endl;
    } else {
        cout << "计算完成！总和: " << sum << "，平均值: 0" << endl;
    }
    return 0;
}
