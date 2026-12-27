// 谢尔宾斯基三角形 (Sierpinski Triangle) - 经典三向递归分形图形
void sierp(double len) {
    for (int n = 0; n < 3; n++) {
        t.fd(len).rt(120);
    }
    if (len > 10) {
        double len2 = len / 2.0;
        sierp(len2); // 左下三角形
        t.fd(len2);
        sierp(len2); // 左上三角形
        t.rt(120).fd(len2).lt(120);
        sierp(len2); // 右侧三角形
        t.lt(120).fd(len2).rt(120); // 回到原点
    }
}

int main() {
    t.speed(9).hide();
    t.moveTo(-100, -100);
    sierp(200);
    return 0;
}
