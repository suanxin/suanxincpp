// C++ STL 常用功能与算法演示
// 默认包含常用函数与 std 命名空间，无需显式 #include

bool cmpDesc(int a, int b) {
    return a > b; // 降序比较器
}

int main() {
    printf("=== 1. std::string 字符串基础与操作 ===\n");
    string s = "Hello";
    printf("初始字符串: %s, 长度: %d\n", s, s.length());

    // 字符追加与字符级修改
    s.append(" WebCPP");
    s.push_back('!');
    printf("追加后: %s\n", s);
    s[0] = 'h'; // 下标就地修改
    printf("下标修改首字母后: %s\n", s);

    // 查找与截取
    int pos = s.find("WebCPP");
    printf("查找 'WebCPP' 起始位置: %d\n", pos);
    string sub = s.substr(pos, 6);
    printf("截取子串: %s\n", sub);

    // 替换
    s.replace(pos, 6, "Universe");
    printf("替换后: %s\n\n", s);

    printf("=== 2. rand() 随机数生成与数组打乱 ===\n");
    srand(2026); // 设置随机数种子
    int a[8];
    printf("随机生成 8 个数字: ");
    for (int i = 0; i < 8; ++i) {
        a[i] = rand() % 100;
        printf("%d ", a[i]);
    }
    printf("\nRAND_MAX 常量: %d\n\n", RAND_MAX);

    printf("=== 3. std::sort 排序算法 ===\n");
    // 默认升序
    sort(a, a + 8);
    printf("升序排序后: ");
    for (int i = 0; i < 8; ++i) {
        printf("%d ", a[i]);
    }
    printf("\n");

    // 自定义比较器降序
    sort(a, a + 8, cmpDesc);
    printf("自定义比较器降序后: ");
    for (int i = 0; i < 8; ++i) {
        printf("%d ", a[i]);
    }
    printf("\n");

    return 0;
}
