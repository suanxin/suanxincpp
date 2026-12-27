// 递归分形树 (Fractal Tree)
#define MAX_RECURSION_DEPTH 2000

void drawBranch(int x, int y, int len, int angle, int depth) {
    if (depth <= 0 || len < 4) {
        return;
    }

    // 近似计算下一端点 (使用度数比例)
    // angle: 90 代表垂直向上
    double rad = angle * 3.1415926 / 180.0;
    int nx = x + (int)(len * 0.75 * ((angle > 90) ? -1 : 1));
    int ny = y - (int)(len * 0.85);

    // 树干越靠近末梢越细、颜色由棕变绿
    if (depth > 3) {
        stroke(160, 82, 45); // 树干棕色
        strokeWeight(depth);
    } else {
        stroke(34, 197, 94); // 树叶嫩绿色
        strokeWeight(2);
    }

    line(x, y, nx, ny);
    delay(30); // 观察生长的过程

    // 递归分叉左右两支
    drawBranch(nx, ny, len * 3 / 4, angle - 25, depth - 1);
    drawBranch(nx, ny, len * 3 / 4, angle + 25, depth - 1);
}

int main() {
    createCanvas(600, 420);
    coordMode(SCREEN);
    background(10, 15, 30);

    fill(255, 255, 255);
    text("C++ 递归分形树生长动画", 20, 30);

    // 从底部中心开始向上生长
    drawBranch(300, 380, 80, 90, 8);

    printf("分形树递归生长完毕！\n");
    return 0;
}
