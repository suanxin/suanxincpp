// 计算青少年信息学奖学金等级与金额，并绘制奖学金徽章
// 对应例程: 计算奖学金.cpp

int calc_prize(int j_score, int j_lv, int s_score, int s_lv) {
    int prize = 0;
    // 初普及组评定
    if (j_score >= 170 || j_lv == 1) prize += 500;
    if (j_score >= 200) prize += 1000;
    if (j_score >= 350) prize += 1000;
    if (j_score == 400) prize += 1000;
    
    // 提高组评定
    if (s_score >= 100 || s_lv <= 2) prize += 500;
    if (s_score >= 150 || s_lv == 1) prize += 1000;
    if (s_score >= 200) prize += 1000;
    if (s_score >= 250) prize += 1000;
    
    return prize;
}

int main() {
    int j_score = 360, j_lv = 1;
    int s_score = 220, s_lv = 1;
    

    
    int prize = calc_prize(j_score, j_lv, s_score, s_lv);
    cout << "普及组成绩: " << j_score << ", 等级: " << j_lv << endl;
    cout << "提高组成绩: " << s_score << ", 等级: " << s_lv << endl;
    cout << "最终累计获得奖学金: " << prize << " 元" << endl;
    
    // 绘制奖学金表彰展示卡
    t.speed(10).hide();
    t.up().moveTo(0, 0);
    t.size(4).c(1);
    t.rr(320, 200, 14); // 浅色奖状背景
    t.r(320, 200, 1);   // 红色边框
    
    t.moveTo(0, 45);
    t.text("★ 优秀奖学金证书 ★", 1, 24);
    
    t.moveTo(0, -10);
    t.text("恭喜获得信息学特等奖学金", 0, 16);
    
    t.moveTo(0, -55);
    t.text("奖励金额: 5500 元", 3, 20);
    
    return 0;
}
