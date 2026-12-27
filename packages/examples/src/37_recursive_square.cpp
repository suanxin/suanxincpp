// 递归正方形 (Recursive Square) - 九宫格分形地毯 (Sierpinski Carpet)
void f(double l) {
    if (l <= 34) {
        t.rgb(222, 222, 222).alp(0.5);
        for (int i = 0; i < 3; i++) {
            for (int j = 0; j < 3; j++) {
                t.rr(l, l).r(l, l, 15).fd(l);
            }
            t.bk(l * 3.0).rt(90).fd(l).lt(90);
        }
        t.lt(90).fd(l * 2).rt(90);
        t.fd(l).alp(1).rr(l, l, 0).r(3.0 * l, 3.0 * l, 0);
        return;
    }

    for (int i = 0; i < 3; i++) {
        for (int j = 0; j < 3; j++) {
            t.bk(l / 3.0).rt(90).bk(l / 3.0).lt(90);
            f(l / 3.0);
            t.fd(l);
        }
        t.bk(l * 3.0).rt(90).fd(l).lt(90);
    }
    t.rt(90).bk(l * 2).lt(90).fd(l).rr(l, l, 0).r(3.0 * l, 3.0 * l, 0);
}

int main() {
    t.up().speed(9).size(1).hide();
    int len = 90;
    t.moveTo(-len / 2, -len / 2);
    f(len);
    return 0;
}
