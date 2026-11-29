// release 构建防弹出控制台窗口（Windows），勿删
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    app_lib::run();
}
