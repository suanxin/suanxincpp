// ========================================================
// 144 棋盘网格绘制 (原 GoC 例程: 144棋盘.cpp)
// 算法思想：通过行进与交替转向绘制 n * n 棋盘网格
// ========================================================

int main() {
    createCanvas(600, 480);
    pencolor("white");
    pensize(2);
    speed(8);

    int n = 8;
    int m = 30;

    // 将画笔居中对齐棋盘起始角
    up();
    moveTo(-n * m / 2.0, -n * m / 2.0);
    setheading(90); // 朝上
    down();

    int l = n;
    // 纵向网格交替折线绘制
    for (int i = 0; i < n; i++) {
        if (i % 2 == 0) {
            fd(m * l);
            rt(90);
            fd(m);
            rt(90);
        } else {
            fd(m * l);
            lt(90);
            fd(m);
            lt(90);
        }
    }
    fd(m * l);
    rt(90);

    // 横向网格交替折线绘制
    for (int i = 0; i < n; i++) {
        if (i % 2 == 0) {
            fd(m * n);
            rt(90);
            fd(m);
            rt(90);
        } else {
            fd(m * n);
            lt(90);
            fd(m);
            lt(90);
        }
    }
    fd(m * l);

    printf("棋盘绘制完成：%d x %d 规格，格宽 %d\n", n, n, m);
    return 0;
}
