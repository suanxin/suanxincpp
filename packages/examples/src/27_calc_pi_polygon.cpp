// 计算圆周率 (Calculate Pi by Polygon) - 多边形割圆术逼近圆周率
int main() {
    double px = -300;
    double py = 0;
    t.moveTo(px, py);
    int n = 200; // 边数
    int len = 5;
    t.size(1).rt(90.00 / n);
    for (int a = 0; a < n; a++) {
        t.fd(len);
        t.rt(180.00 / n);
    }
    double zhijing = t.getX() - px;
    double zhouchang = n * len * 2.0;
    double pi_val = zhouchang / zhijing;
    cout << "计算得到的圆周率近似值: " << pi_val << endl;
    t.text(pi_val);
    return 0;
}
