// 手机号码循环节中数字'3'的统计与图形化呈现
// 对应例程: 手机号码.cpp

int main() {
    int n = 1, s = 1, t_end = 100;
    int x = 0, y = 0, m = 0, q = 0;
    
    cout << "范围起点 s = " << s << ", 终点 t = " << t_end << endl; 
    m = t_end - s + 1;
    q = m / 11;
    
    // 手机号码模式串 (长11的循环节)
    string k = "13300303003";
    int start_i = s + q * 11 - 1;
    if (start_i < s) {
        start_i = s;
    }
    
    for (int i = start_i; i < t_end; i++) {
        if (k[i % 11] == '3') {
            y += 1;
        }
    }
    x = y + q * 5;
    cout << "余数部分 3 的个数 y = " << y << endl;
    cout << "总计 3 的个数 x = " << x << endl;

    // GoC 绘图展现：绘制统计特征圆
    t.speed(10).hide();
    t.c(1);
    t.oo(20 + x % 199, (x % 14) + 1);
    return 0;
}
