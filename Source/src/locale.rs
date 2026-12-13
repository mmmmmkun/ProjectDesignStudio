//! 桌面程序每个进程只有一个会话，文件对话框和校验提示共用本机界面语言。
use serde_json::Value;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    OnceLock,
};

static ENGLISH: AtomicBool = AtomicBool::new(false);
static CHINESE_TEXT: OnceLock<Value> = OnceLock::new();
static ENGLISH_TEXT: OnceLock<Value> = OnceLock::new();

/// 在首次读取项目之前以及偏好变化时更新。缺失和未知语言回退到简体中文。
pub fn select(code: &Value) {
    ENGLISH.store(code == "en-US", Ordering::Relaxed);
}
/// 从编译进程序的语言表中取得界面文本，键仅由工坊内部传入。
pub fn tr(key: &'static str) -> &'static str {
    let chinese = || {
        CHINESE_TEXT.get_or_init(|| {
            serde_json::from_str(include_str!("../Locales/zh-CN.json")).expect("zh-CN")
        })[key]
            .as_str()
    };
    if ENGLISH.load(Ordering::Relaxed) {
        let dict = ENGLISH_TEXT.get_or_init(|| {
            serde_json::from_str(include_str!("../Locales/en-US.json")).expect("en-US")
        });
        if let Some(value) = dict[key].as_str() {
            return value;
        }
    }
    chinese().unwrap_or(key)
}

#[cfg(test)]
mod tests {
    use super::*;
    /// 验证首次运行、英文提示以及异常偏好下的恢复行为。
    #[test]
    fn native_language() {
        select(&Value::Null);
        assert_eq!(tr("openProject"), "打开项目");
        select(&Value::from("en-US"));
        assert_eq!(tr("openProject"), "Open project");
        assert_eq!(tr("imageFormat"), "Only PNG and JPEG images are supported.");
        select(&Value::from("unknown"));
        assert_eq!(tr("openProject"), "打开项目");
    }
}
