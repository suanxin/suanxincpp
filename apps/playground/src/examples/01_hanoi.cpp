// 汉诺塔递归可视化演示
// 无需显式 #include，默认包含常用头文件与 std 命名空间
#define MAX_RECURSION_DEPTH 1000

int diskCount = 3;
int towerA[10], towerB[10], towerC[10];
int topA = 0, topB = 0, topC = 0;
int stepCount = 0;

void drawScene() {
    background(15, 23, 42); // 深色背景
    
    // 顶部标题与说明
    fill(255, 255, 255);
    text("经典汉诺塔递归动画演示 (CSP-J / NOIP 核心考点)", 30, 35);
    fill(148, 163, 184);
    text("盘子标示: 1号(黄)  2号(蓝)  3号(红)", 30, 65);

    // 绘制基座与三根立柱
    stroke(100, 116, 139);
    strokeWeight(4);
    line(60, 320, 540, 320);
    line(160, 130, 160, 320);
    line(300, 130, 300, 320);
    line(440, 130, 440, 320);
    
    // 绘制柱名标牌
    fill(226, 232, 240);
    text("A 柱 (起始)", 135, 345);
    text("B 柱 (辅助)", 275, 345);
    text("C 柱 (目标)", 415, 345);

    // 绘制 A 柱圆盘
    for (int i = 0; i < topA; ++i) {
        int d = towerA[i];
        int w = d * 36 + 24;
        if (d == 1) fill(251, 191, 36);      // 琥珀黄 (小盘)
        else if (d == 2) fill(56, 189, 248); // 天蓝 (中盘)
        else fill(244, 63, 94);              // 玫瑰红 (大盘)
        rect(160 - w / 2, 300 - i * 24, w, 20);
    }

    // 绘制 B 柱圆盘
    for (int i = 0; i < topB; ++i) {
        int d = towerB[i];
        int w = d * 36 + 24;
        if (d == 1) fill(251, 191, 36);
        else if (d == 2) fill(56, 189, 248);
        else fill(244, 63, 94);
        rect(300 - w / 2, 300 - i * 24, w, 20);
    }

    // 绘制 C 柱圆盘
    for (int i = 0; i < topC; ++i) {
        int d = towerC[i];
        int w = d * 36 + 24;
        if (d == 1) fill(251, 191, 36);
        else if (d == 2) fill(56, 189, 248);
        else fill(244, 63, 94);
        rect(440 - w / 2, 300 - i * 24, w, 20);
    }
}

void moveDisk(char from, char to) {
    int disk = 0;
    if (from == 'A') { disk = towerA[--topA]; }
    else if (from == 'B') { disk = towerB[--topB]; }
    else if (from == 'C') { disk = towerC[--topC]; }

    if (to == 'A') { towerA[topA++] = disk; }
    else if (to == 'B') { towerB[topB++] = disk; }
    else if (to == 'C') { towerC[topC++] = disk; }

    stepCount = stepCount + 1;
    printf("第 %d 步: 移动圆盘 %d 从 %c 柱 -> %c 柱\n", stepCount, disk, from, to);
    drawScene();
    delay(400); // 毫秒级动画延时
}

void hanoi(int n, char from, char aux, char to) {
    if (n == 1) {
        moveDisk(from, to);
        return;
    }
    hanoi(n - 1, from, to, aux);
    moveDisk(from, to);
    hanoi(n - 1, aux, from, to);
}

int main() {
    createCanvas(600, 380);
    coordMode(SCREEN);
    
    // 初始化 A 柱上的圆盘 (大圆盘在底，编号从大到小)
    topA = diskCount;
    for (int i = 0; i < diskCount; ++i) {
        towerA[i] = diskCount - i;
    }

    printf("=== 汉诺塔 (%d 个圆盘) 开始搬运 ===\n", diskCount);
    drawScene();
    delay(500);

    hanoi(diskCount, 'A', 'B', 'C');

    printf("=== 全部搬运完成！===\n");
    return 0;
}
