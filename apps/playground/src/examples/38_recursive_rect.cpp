// 递归矩形 (Recursive Rect) - 矩形分形图案生成
void f(double l) {
    if (l <= 34) {
        t.rgb(222, 222, 222).alp(0.5);
        t.rr(l, l).r(l, l, 15);
        return;
    }
    double ll = l / 3.0;
    t.bk(ll).rt(90).bk(ll).lt(90);

    for (int i = 0; i < 3; i++) {
        for (int j = 0; j < 3; j++) {
            f(ll);
            t.fd(ll);
        }
        t.bk(l).rt(90).fd(ll).lt(90);
    }
    t.rt(90).bk(ll * 2.0).lt(90).fd(ll).alp(1)
        .rr(ll, ll, 0).r(l, l, 0);
}

int main() {
    t.up().speed(9).size(1).hide();
    int len = 90;
    f(len);
    return 0;
}
