// 界面、图标和内置模板变更后刷新嵌入资源。
fn main() {
    for path in [
        "dist",
        "icons",
        "Locales",
        "../Templates/游戏内容编制.gtemplate",
    ] {
        println!("cargo:rerun-if-changed={path}");
    }
    tauri_build::build()
}
