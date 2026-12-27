// 轴承 (Bearing) - 机械轴承内外圈与 23 颗滚珠旋转动态仿真
int main()
{
    t.up().speed(10).hide();

    // 绘制外圈与内圈 (静止图层 1)
    t.cav(1);
    t.size(20).o(120, 0);
    t.o(180, 0);
    
    // 动态滚珠图层 (图层 0)
    t.cav(0);
    for (int frame = 0; frame < 180; frame++) {
        for (int i = 0; i < 23; i++) {
            t.fd(150).oo(20, 14).bk(150);
            t.rt(360.0 / 23);
        }
        wait(0.02);
        t.rt(1);
        t.clsRec();
    }
    return 0;
}
