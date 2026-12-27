// 华为风扇花瓣/圆周弦图 (Huawei Fan Logo / Pi Chord Diagram)
// 对应 goc作品/huwei_logo.cpp (与 PIv3.cpp 结构同源)
int x[10][100], y[10][100], f[10][10];
int b[10];
int m0 = 120, m = 140, m1 = 160;

void cc(int i) {
    if (i == 0) t.rgb(153, 204, 204);
    else if (i == 1) t.rgb(51, 102, 204);
    else if (i == 2) t.rgb(204, 204, 153);
    else if (i == 3) t.rgb(51, 153, 51);
    else if (i == 4) t.rgb(255, 153, 153);
    else if (i == 5) t.rgb(204, 51, 51);
    else if (i == 6) t.rgb(255, 204, 102);
    else if (i == 7) t.rgb(255, 153, 53);
    else if (i == 8) t.rgb(204, 204, 204);
    else if (i == 9) t.rgb(102, 51, 153);
    t.c(16);
}

int main() {
    t.hide();
    t.speed(10);
    string s = "31415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679";

    t.lt(360.0 / 10 / 2);
    t.cav(1);
    t.size(m1 - m0 - 10).alp(0.2).o(m, 8).alp(1);

    int n = 20;
    double pr = 360.0 / 10 / (n + 10);
    for (int i = 0; i < 10; i++) {
        t.up();
        t.rt(pr * 5);
        for (int j = 0; j < n; j++) {
            t.fd(m0);
            x[i][j] = getX();
            y[i][j] = getY();
            t.bk(m0).rt(pr);
        }
        t.rt(pr * 5);
        t.down();
    }

    for (int i = 0; i < 10; i++) {
        cc(i);
        t.up();
        t.rt(360.0 / 10 / (n + 10) * 5);
        for (int j = 0; j < n; j++) {
            t.fd(m).rr(4, 4);
            t.bk(m).rt(pr);
        }
        t.rt(pr * 5);
        t.down();
    }

    t.speed(10);
    t.size(1).cav(0);
    int limit = strlen(s) - 1;
    if (limit > 30) limit = 30; // 演示前 30 组弦
    for (int i = 1; i < limit; i += 2) {
        int from = s[i] - 48;
        int to = s[i + 1] - 48;
        int yy0 = y[from][i % n];
        int xx0 = x[from][i % n];
        int yy = y[to][(i + 1) % n];
        int xx = x[to][(i + 1) % n];

        cc(from);
        t.moveTo(xx0, yy0);
        t.lineTo(xx, yy);
    }
    t.hide();
    return 0;
}
