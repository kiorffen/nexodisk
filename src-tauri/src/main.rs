// 在 Windows release 构建下隐藏额外控制台窗口
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    nexodisk_lib::run()
}
