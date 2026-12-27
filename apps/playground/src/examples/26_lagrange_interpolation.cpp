// 拉格朗日插值法 (Lagrange Interpolation) - 离散数据点多项式插值曲线
int main() {
    t.size(1).hide();
    double x1 = 1, y1 = 1;
    double x2 = 2, y2 = 2;
    double x3 = 3, y3 = 4;
    double x4 = 4, y4 = 7;
    double x5 = 5, y5 = 11;

    // 使用预设数据点进行拉格朗日多项式拟合演示

    double y = 0;
    t.moveTo(-100, 0);
    for (int n = 1; n < 12; n++) {
        y = y1 * (n - x2) * (n - x3) * (n - x4) * (n - x5)
            / ((x1 - x2) * (x1 - x3) * (x1 - x4) * (x1 - x5))
          + y2 * (n - x1) * (n - x3) * (n - x4) * (n - x5)
            / ((x2 - x1) * (x2 - x3) * (x2 - x4) * (x2 - x5))
          + y3 * (n - x1) * (n - x2) * (n - x4) * (n - x5)
            / ((x3 - x1) * (x3 - x2) * (x3 - x4) * (x3 - x5))
          + y4 * (n - x1) * (n - x2) * (n - x3) * (n - x5)
            / ((x4 - x1) * (x4 - x2) * (x4 - x3) * (x4 - x5))
          + y5 * (n - x2) * (n - x3) * (n - x4) * (n - x1)
            / ((x5 - x2) * (x5 - x3) * (x5 - x4) * (x5 - x1));

        t.text(y, 1).fd(20 * n).rt(90);
    }

    return 0;
}
