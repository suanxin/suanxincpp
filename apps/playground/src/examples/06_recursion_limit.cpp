// 递归深度限定测试
// 可以尝试修改限制数值为 50 或 500
#define MAX_RECURSION_DEPTH 50

void infiniteRecursion(int step) {
    printf("当前进入第 %d 层递归\n", step);
    // 缺少退出条件 (递归基)，将触发熔断保护
    infiniteRecursion(step + 1);
}

int main() {
    printf("开始执行递归函数 (上限为 50 层)...\n");
    infiniteRecursion(1);
    return 0;
}
