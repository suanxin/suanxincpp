// 递归三角形 (Recursive Triangle) - 分形三角形边角递归
void f(double l) {
    if (l <= 8) {
        return;
    }
    for (int j = 0; j < 3; j++) {
        t.fd(l).rt(120);
        f(l * 0.5);
    }
}

int main() {
    t.speed(9).size(1).hide();
    int len = 120;
    t.moveTo(-60, -60);
    t.rt(30);
    f(len);

    return 0;
}
