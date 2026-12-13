//! 系统文件对话框。只有专用验收构建可以从隔离会话目录读取测试选择结果。
use crate::*;
use rfd::{FileDialog, MessageButtons, MessageDialog, MessageDialogResult};

pub struct Dialogs<'a> {
    pub window: &'a tauri::WebviewWindow,
    #[cfg(feature = "acceptance")]
    pub test: Option<&'a Path>,
}
impl Dialogs<'_> {
    #[cfg(feature = "acceptance")]
    fn fixture(&self, key: &str) -> Option<Option<PathBuf>> {
        self.test.map(|root| {
            fs::read(root.join("dialog.json"))
                .ok()
                .and_then(|b| serde_json::from_slice::<V>(&b).ok())
                .and_then(|v| v[key].as_str().map(PathBuf::from))
        })
    }
    pub fn file(&self, ext: &str) -> Option<PathBuf> {
        #[cfg(feature = "acceptance")]
        if let Some(value) = self.fixture("open") {
            return value;
        }
        let dialog = FileDialog::new().set_parent(self.window);
        match ext {
            "gtemplate" => dialog
                .set_title(tr("templateFile"))
                .add_filter(tr("templateFilter"), &["gtemplate"]),
            "xlsx" => dialog
                .set_title(tr("importSheet"))
                .add_filter(tr("excelFilter"), &["xlsx"]),
            "image" => dialog
                .set_title(tr("pickImage"))
                .add_filter(tr("imageFilter"), &["png", "jpg", "jpeg"]),
            _ => dialog
                .set_title(tr("openProject"))
                .add_filter(tr("projectFilter"), &["gdesign"]),
        }
        .pick_file()
    }
    pub fn folder(&self, title: &str) -> Option<PathBuf> {
        #[cfg(feature = "acceptance")]
        if let Some(value) = self.fixture("open") {
            return value;
        }
        FileDialog::new()
            .set_parent(self.window)
            .set_title(title)
            .pick_folder()
    }
    pub fn save(&self, name: &str, ext: &str) -> Option<PathBuf> {
        #[cfg(feature = "acceptance")]
        if let Some(value) = self.fixture("save") {
            return value;
        }
        let excel = ext == "xlsx";
        FileDialog::new()
            .set_parent(self.window)
            .set_title(if excel {
                tr("exportSheet")
            } else {
                tr("chooseLocation")
            })
            .set_file_name(format!("{}.{}", db::safe_name(name), ext))
            .add_filter(
                if excel {
                    tr("excelFilter")
                } else {
                    tr("projectFilter")
                },
                &[ext],
            )
            .save_file()
    }
    pub fn confirm(&self, title: &str, detail: &str) -> bool {
        #[cfg(feature = "acceptance")]
        if self.test.is_some() {
            return true;
        }
        MessageDialog::new()
            .set_parent(self.window)
            .set_title(title)
            .set_description(detail)
            .set_buttons(MessageButtons::YesNo)
            .show()
            == MessageDialogResult::Yes
    }
}
