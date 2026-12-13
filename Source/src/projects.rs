//! 程序目录存放可分发的模板。用户选择的保存位置和匿名草稿只在本机维护。
use crate::{
    db::*,
    session::{same, Session},
    *,
};
/// 只用独占新建的小文件检测可写性，不改动用户模板。
pub fn writable(dir: &Path) -> bool {
    if !dir.is_absolute() || !dir.is_dir() {
        return false;
    }
    let path = dir.join(format!(".studio-{}.tmp", uid()));
    if let Ok(handle) = fs::File::create_new(&path) {
        drop(handle);
        fs::remove_file(path).is_ok()
    } else {
        false
    }
}
impl Session {
    pub fn default_templates(&self) -> PathBuf {
        if self.isolated {
            return self.home.join("Portable").join("Templates");
        }
        std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|v| v.join("Templates")))
            .unwrap_or_else(|| self.home.join("Templates"))
    }
    pub fn templates_for(&self, prefs: &V) -> Res<PathBuf> {
        let custom = prefs["templateRoot"].as_str().unwrap_or("");
        let path = if custom.is_empty() {
            self.default_templates()
        } else {
            PathBuf::from(custom)
        };
        if custom.is_empty() {
            let _ = fs::create_dir_all(&path);
        }
        check(writable(&path), tr("templateDenied"))?;
        Ok(path)
    }
    pub fn setup_templates(&mut self) {
        match self.templates_for(&self.config["prefs"]) {
            Ok(dir) => self.templates = dir,
            Err(_) => {
                self.templates = self.home.join("Templates");
                self.template_warning = true;
            }
        }
    }
    /// 直接运行时创建不进入最近列表的工作副本。异常退出保留最后一次写盘的草稿。
    pub fn blank_start(&mut self, empty: V) -> Res<()> {
        let dir = self.home.join("Drafts");
        if let Some(id) = self.config["draftId"]
            .as_str()
            .filter(|s| uuid::Uuid::parse_str(s).is_ok())
        {
            let path = dir.join(format!("{id}.gdesign"));
            if path.exists() {
                let b = Book::open(&path, false)?;
                check(b.doc["projectId"] == id, tr("switched"))?;
                self.active = Some(b);
                self.untitled = true;
                self.recovered = true;
                self.notice = tr("draftRestored").to_owned();
                return Ok(());
            }
        }
        self.new_draft(empty)
    }
    /// 新模板和空白启动共用匿名文件。只有启动时才尝试恢复上次中断的草稿。
    pub fn new_draft(&mut self, doc: V) -> Res<()> {
        let dir = self.home.join("Drafts");
        fs::create_dir_all(&dir)?;
        let path = dir.join(format!("{}.gdesign", text(&doc["projectId"])?));
        create(&path, &doc, None)?;
        let book = Book::open(&path, false)?;
        self.activate(book, true);
        Ok(())
    }
    pub fn remember_draft(&mut self) -> Res<()> {
        if self.untitled && !self.recovered {
            self.config["draftId"] = self.active()?.doc["projectId"].clone();
            self.preferences()?;
            self.recovered = true
        }
        Ok(())
    }
    /// 仅在成功切换或明确退出后回收本次的匿名工作文件。遇到外部修改则保留。
    pub fn end_draft(&mut self) {
        if !self.untitled {
            return;
        }
        if let Some(b) = self.active.take() {
            let file = self.home.join("Drafts").join(format!(
                "{}.gdesign",
                b.doc["projectId"].as_str().unwrap_or_default()
            ));
            let allowed = same(&file, &b.path) && b.guard().is_ok();
            drop(b);
            if allowed {
                let _ = fs::remove_file(&file);
            }
        }
        self.untitled = false;
        self.recovered = false;
        self.config["draftId"] = V::Null;
        let _ = self.preferences();
    }
}
