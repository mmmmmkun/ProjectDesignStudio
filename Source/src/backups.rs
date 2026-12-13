//! 基于本机偏好选择备份根目录。路径不进入项目、模板或 Excel。
use crate::{db::*, session::Session, *};
use std::time::{Duration, Instant};

/// 只匹配本工具生成的时间戳与八位随机后缀。
pub fn snapshot_name(file: &Path) -> bool {
    let n = file.file_stem().unwrap_or_default().to_string_lossy();
    n.len() == 33
        && n.is_ascii()
        && n.as_bytes()[10] == b'T'
        && &n[23..25] == "Z-"
        && n[25..].bytes().all(|b| b.is_ascii_hexdigit())
        && n[..23].bytes().enumerate().all(|(i, b)| match i {
            4 | 7 | 13 | 16 | 19 => b == b'-',
            10 => b == b'T',
            _ => b.is_ascii_digit(),
        })
        && file.extension().is_some_and(|x| x == "gdesign")
}
/// 禁止目录重定向导致清理到其他位置。
fn safe_folder(folder: &Path) -> bool {
    use std::os::windows::fs::MetadataExt;
    fs::symlink_metadata(folder).is_ok_and(|m| m.is_dir() && m.file_attributes() & 0x400 == 0)
}
/// 当前备份目录中的快照，新的在前。
fn snapshots(folder: &Path) -> Vec<PathBuf> {
    if !safe_folder(folder) {
        return vec![];
    }
    let mut paths: Vec<_> = fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.file_type().is_ok_and(|t| t.is_file()) && snapshot_name(&e.path()))
        .map(|e| e.path())
        .collect();
    paths.sort_by(|a, b| b.cmp(a));
    paths
}
impl Session {
    /// 项目文件同目录下的 Backups，文件移动后随之变化。
    pub fn default_root(&self) -> Res<PathBuf> {
        Ok(self
            .active()?
            .path
            .parent()
            .ok_or(tr("badPath"))?
            .join("Backups"))
    }
    /// 项目目录使用文件名和稳定编号，防止同名项目混用保留配额。
    pub fn backup_leaf(&self) -> Res<String> {
        let b = self.active()?;
        let stem = b.path.file_stem().unwrap_or_default().to_string_lossy();
        Ok(format!(
            "{}-{}",
            safe_name(&stem).chars().take(44).collect::<String>(),
            text(&b.doc["projectId"])?
        ))
    }
    pub fn custom_root(&self) -> Res<&str> {
        Ok(
            self.config["destinations"][text(&self.active()?.doc["projectId"])?]
                .as_str()
                .unwrap_or(""),
        )
    }
    pub fn backup_folder(&self) -> Res<PathBuf> {
        let custom = self.custom_root()?;
        let root = if custom.is_empty() {
            self.default_root()?
        } else {
            PathBuf::from(custom)
        };
        Ok(root.join(self.backup_leaf()?))
    }
    /// 断开的自定义目录不能自动重建，也不在其他位置偷偷创建备份。
    pub fn ensure_folder(&self) -> Res<PathBuf> {
        let folder = self.backup_folder()?;
        let root = folder.parent().ok_or(tr("badPath"))?;
        if self.custom_root()?.is_empty() && !root.exists() {
            fs::create_dir(root)?
        }
        check(
            root.is_absolute() && safe_folder(root),
            tr("backupUnavailable"),
        )?;
        if !folder.exists() {
            fs::create_dir(&folder)?
        }
        check(safe_folder(&folder), tr("backupUnavailable"))?;
        Ok(folder)
    }
    /// 列出当前及曾经使用的项目备份，兼容旧版用户目录，旧目录只读。
    pub fn backups(&self) -> Res<Vec<PathBuf>> {
        let id = text(&self.active()?.doc["projectId"])?;
        let mut folders = vec![self.backup_folder()?, self.home.join("Backups").join(id)];
        for item in self.config["previousFolders"][id]
            .as_array()
            .into_iter()
            .flatten()
        {
            if let Some(p) = item.as_str() {
                folders.push(PathBuf::from(p))
            }
        }
        folders.sort();
        folders.dedup();
        let mut list: Vec<_> = folders.into_iter().flat_map(|p| snapshots(&p)).collect();
        list.sort_by(|a, b| b.file_name().cmp(&a.file_name()));
        Ok(list)
    }
    /// 先创建并校验新副本，清理时只处理当前目录中属于该项目的历史备份。
    pub fn snapshot(&mut self) -> Res<PathBuf> {
        let b = self.active()?;
        b.guard()?;
        let folder = self.ensure_folder()?;
        let now = time::OffsetDateTime::now_utc().format(time::macros::format_description!(
            "[year]-[month]-[day]T[hour]-[minute]-[second]-[subsecond digits:3]Z"
        ))?;
        let file = folder.join(format!("{}-{}.gdesign", now, &uid()[..8]));
        create(&file, &b.doc, Some(b))?;
        let keep = self.config["prefs"]["backupLimit"]
            .as_u64()
            .unwrap_or(30)
            .clamp(1, 100) as usize;
        for old in snapshots(&folder)
            .into_iter()
            .filter(|p| p != &file)
            .skip(keep - 1)
        {
            if old != b.path
                && Book::open(&old, true).is_ok_and(|x| x.doc["projectId"] == b.doc["projectId"])
            {
                fs::remove_file(old)?;
            }
        }
        self.when = Some(Instant::now());
        self.dirty = false;
        self.backup_warning.clear();
        Ok(file)
    }
    /// 自动备份与自动保存独立。备份失败会提示，不能因此阻止主文件写入。
    pub fn auto_backup(&mut self) {
        let p = &self.config["prefs"];
        let gap = p["backupMinutes"].as_u64().unwrap_or(5).clamp(1, 30) * 60;
        if p["autoBackup"] != false
            && self
                .when
                .is_none_or(|t| t.elapsed() >= Duration::from_secs(gap))
        {
            if let Err(e) = self.snapshot() {
                self.when = Some(Instant::now());
                self.backup_warning =
                    format!("{}{} {}", tr("backupFail"), tr("backupUnavailable"), e);
            }
        }
    }
    /// 本机配置写入失败时回滚内存配置。自定义位置仅针对当前项目。
    pub fn save_prefs(&mut self, mut prefs: V) -> Res<()> {
        check(prefs.is_object(), tr("invalidSettings"))?;
        let id = text(&self.active()?.doc["projectId"])?.to_owned();
        let root = prefs
            .as_object_mut()
            .unwrap()
            .remove("backupRoot")
            .and_then(|v| v.as_str().map(str::to_owned))
            .unwrap_or_else(|| self.custom_root().unwrap_or("").to_owned());
        let changed = root != self.custom_root()?;
        let reset = changed || prefs["autoBackup"] != self.config["prefs"]["autoBackup"];
        let new_templates = if prefs["templateRoot"].as_str().unwrap_or("")
            != self.config["prefs"]["templateRoot"].as_str().unwrap_or("")
        {
            Some(self.templates_for(&prefs)?)
        } else {
            None
        };
        let old = self.config.clone();
        if changed {
            let path = Path::new(&root);
            check(
                root.is_empty() || (path.is_absolute() && safe_folder(path)),
                tr("backupUnavailable"),
            )?;
            let prev = self.backup_folder()?;
            let mut list = self.config["previousFolders"][&id]
                .as_array()
                .cloned()
                .unwrap_or_default();
            if !list.contains(&json!(prev)) {
                list.push(json!(prev))
            }
            self.config["previousFolders"][&id] = json!(list);
            self.config["destinations"][&id] = json!(root);
        }
        self.config["prefs"] = prefs;
        if let Err(e) = self.preferences() {
            self.config = old;
            return Err(e);
        }
        if let Some(dir) = new_templates {
            self.templates = dir;
            self.template_warning = false;
        }
        locale::select(&self.config["prefs"]["language"]);
        if reset {
            self.when = None;
            self.backup_warning.clear()
        }
        Ok(())
    }
}
