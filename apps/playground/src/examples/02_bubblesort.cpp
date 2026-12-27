// 冒泡排序动画可视化
int n = 12;
int a[12] = { 45, 12, 85, 32, 89, 39, 69, 44, 42, 1, 98, 26 };

void drawBars(int active1, int active2) {
    background(15, 23, 42); // 深色背景
    
    fill(255, 255, 255);
    text("冒泡排序每步交换动画演示", 20, 30);

    int startX = 40;
    int barWidth = 35;
    int gap = 8;
    int baseLine = 330;

    for (int i = 0; i < n; ++i) {
        int x = startX + i * (barWidth + gap);
        int h = a[i] * 2 + 30;
        int y = baseLine - h;

        if (i == active1 || i == active2) {
            fill(239, 68, 68); // 正在比较的柱子标红
        } else {
            fill(59, 130, 246); // 其余柱子标蓝
        }

        stroke(255, 255, 255);
        strokeWeight(1);
        rect(x, y, barWidth, h);

        // 绘制数值标签
        fill(220, 220, 240);
        text(a[i], x + 6, baseLine + 20);
    }
}

void bubbleSort() {
    for (int i = 0; i < n - 1; ++i) {
        for (int j = 0; j < n - 1 - i; ++j) {
            drawBars(j, j + 1);
            delay(150); // 观察比较

            if (a[j] > a[j + 1]) {
                int temp = a[j];
                a[j] = a[j + 1];
                a[j + 1] = temp;

                drawBars(j, j + 1);
                delay(150); // 观察交换后
            }
        }
    }
}

int main() {
    createCanvas(600, 380);
    coordMode(SCREEN);
    printf("开始对 12 个随机数组元素进行冒泡排序...\n");
    
    drawBars(-1, -1);
    delay(500);

    bubbleSort();

    drawBars(-1, -1);
    printf("排序完成！最终升序结果排列完成。\n");
    return 0;
}
