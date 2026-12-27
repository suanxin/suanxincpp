// 格式化输入输出与引用传参演示
void swap(int &x, int &y) {
    int t = x;
    x = y;
    y = t;
}

int main() {
    int id;
    double pi;

    printf("请输入学号与浮点数 (如: 1024 3.1415926):\n");
    scanf("%d %lf", &id, &pi);

    printf("--- 读取成功 ---\n");
    printf("学号 (4位补零): [%04d]\n", id);
    printf("浮点数 (保留2位小数): [%.2f]\n", pi);
    printf("浮点数 (保留4位小数): [%.4f]\n", pi);

    int a = 100, b = 200;
    printf("\n交换前: a = %d, b = %d\n", a, b);
    swap(a, b);
    printf("通过 swap(int &a, int &b) 交换后: a = %d, b = %d\n", a, b);

    return 0;
}
