// ========================================================
// 传统文化图形：阴阳太极双鱼 (原 GoC 例程: 太极鱼.cpp)
// 几何原理：通过底层黑圆 + aa(180度纯白半圆) + 内嵌黑白鱼头与鱼眼构造
// ========================================================

void drawTaiji(double rotAngle) {
    clear();
    t.up().moveTo(0, 0);
    t.setheading(rotAngle);

    int r_big = 120;
    int r_mid = 60;
    int r_eye = 20;

    int c_white = 15;
    int c_black = 0;

    // 1. 绘制底层大圆（纯黑底圆与外轮廓）
    t.oo(r_big, c_black).o(r_big, c_black);

    // 2. 核心关键：绘制 180 度纯白半圆扇形 (精准形成阴阳半区分割)
    t.aa(r_big, 180, 50, c_white);

    // 3. 前方鱼身与鱼眼 (黑鱼头嵌入白鱼半区，中心带白眼)
    t.fd(r_mid).oo(r_mid, c_black).oo(r_eye, c_white);

    // 4. 后方鱼身与鱼眼 (白鱼头嵌入黑鱼半区，中心带黑眼)
    t.bk(r_mid * 2).oo(r_mid, c_white).oo(r_eye, c_black);

    // 5. 画笔归中并绘制外轮廓黑线
    t.fd(r_mid);
    t.pensize(2).c(0).o(r_big, 0);
}

int main() {
    createCanvas(600, 480);
    background(245, 245, 247);
    t.speed(10).hide();

    printf("太极阴阳双鱼旋转渲染启动...\n");
    // 动态旋转 360 度演示
    for (int deg = 0; deg <= 360; deg += 15) {
        drawTaiji(deg);
        delay(30);
    }

    // 最终静态完整呈现一幅正向太极图
    drawTaiji(0);

    printf("太极图旋转绘制完毕！\n");
    return 0;
}
