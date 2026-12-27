// 圆周率彩点与弧线轨迹 (Pi Circular Dots & Arcs) - 围绕 10 进制色彩端点的圆周率数字轨迹
int x[10], y[10];

int main() {
    t.size(4).up().fd(100).rt(90).fd(0).down();
    t.speed(8);
    string s = "31415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679";

    // 绘制 0..9 环形分布基准节点
    for (int i = 0; i < 10; i++) {
        t.c(i).up().fd(5).down().fd(100).up().fd(5).down().rt(360.0 / 10);
        x[i] = getX();
        y[i] = getY();
    }

    t.size(1);
    t.moveTo(x[3], y[3]);
    t.speed(8);
    int num = 0, last = 0;

    t.lt(90);
    int limit = strlen(s);
    if (limit > 15) limit = 15;
    for (int i = 1; i < limit; i++) {
        num = s[i] - 48;
        last = s[i - 1] - 48;
        int yy = y[last] - y[num];
        int xx = x[num] - x[last];
        if (yy < 0) yy = -yy;
        if (xx < 0) xx = -xx;
        int r = pow(xx * xx + yy * yy, 0.5) * sin(45 * 3.1415926 / 180.0);
        if (r < 1) r = 1;

        if (num < last) {
            t.fd(30).bk(30);
            t.a(r, 90, num % 16);
            t.moveTo(x[num], y[num]);
        } else {
            t.moveTo(x[num], y[num]);
            t.fd(30).bk(30);
            t.a(r, 90, num % 16);
        }
    }
    t.hide();
    return 0;
}
