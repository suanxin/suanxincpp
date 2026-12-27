// 键盘字符集与排版显示测试
// 对应例程: 键盘测试.cpp

int main() {
    t.speed(10).hide();
    t.up();
    
    // 标题展示
    t.moveTo(0, 70);
    t.text("Keyboard Charset & Font Test", 1, 20);
    
    // 字母表序列测试
    t.moveTo(0, 20);
    t.text("abcdefghijklmnopqrstuvwxyz", 3, 16);
    
    // 数字与符号混合序列
    t.moveTo(0, -30);
    t.text("meta0105200312364987", 4, 16);
    
    // C++ 关键字词组排版
    t.moveTo(0, -80);
    t.text("return up down main cin cout vector", 2, 16);
    
    cout << "键盘测试例程排版渲染完成！" << endl;
    return 0;
}
