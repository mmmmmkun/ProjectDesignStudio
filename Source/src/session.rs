//! 活动项目、最近记录、模板和备份。文档与资源引用由同一会话串行提交。
use crate::{db::*, native::Dialogs, *};
use base64::{engine::general_purpose::STANDARD, Engine};
use std::time::Instant;
const EXCEL_MAX: usize = 32 * 1024 * 1024;
pub struct Pending {
    token: String,
    doc: V,
    file: PathBuf,
    hash: String,
    sheet: String,
}
pub struct Session {
    pub home: PathBuf,
    pub config: V,
    pub first: Option<PathBuf>,
    pub failed: bool,
    pub active: Option<Book>,
    pub isolated: bool,
    pub dropped: Option<PathBuf>,
    pub when: Option<Instant>,
    pub dirty: bool,
    pub untitled: bool,
    pub recovered: bool,
    pub templates: PathBuf,
    pub template_warning: bool,
    pub backup_warning: String,
    pending: Option<Pending>,
    pub(crate) notice: String,
    legacy: PathBuf,
}
pub fn same(a: &Path, b: &Path) -> bool {
    a.to_string_lossy().to_lowercase() == b.to_string_lossy().to_lowercase()
}
fn extension(file: &Path, ext: &str) -> bool {
    file.extension()
        .is_some_and(|x| x.eq_ignore_ascii_case(ext))
}
fn template(mut data: V, name: &str) -> Res<V> {
    data["name"] = json!(name);
    for group in data["groups"].as_array_mut().ok_or(tr("badTemplate"))? {
        check(group.is_object(), tr("badGroup"))?;
        group["id"] = json!(uid());
        for sheet in group["sheets"].as_array_mut().ok_or(tr("noSheets"))? {
            check(sheet.is_object(), tr("badSheet"))?;
            sheet["id"] = json!(uid());
            sheet["rows"] = json!([]);
            for col in sheet["cols"].as_array_mut().ok_or(tr("noColumns"))? {
                check(col.is_object(), tr("badColumn"))?;
                col["id"] = json!(uid());
            }
        }
    }
    wrap(data)
}
fn wrap(data: V) -> Res<V> {
    let groups = array(&data["groups"])?;
    let g = groups
        .iter()
        .find(|g| g["name"] == "技能")
        .or_else(|| groups.first())
        .ok_or(tr("noGroups"))?;
    let doc = json!({"version":3,"projectId":uid(),"data":data,"route":{"g":g["id"],"last":{}},"prefs":{"density":1}});
    validate(&doc)?;
    Ok(doc)
}
fn files(dir: &Path, ext: &str) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Ok(it) = fs::read_dir(dir) {
        for entry in it.flatten() {
            if entry.file_type().is_ok_and(|t| t.is_file()) && extension(&entry.path(), ext) {
                out.push(entry.path());
            }
        }
    }
    out.sort();
    out
}
impl Session {
    pub fn init(home: PathBuf, isolated: bool, first: Option<PathBuf>) -> Res<Self> {
        fs::create_dir_all(home.join("Backups"))?;
        fs::create_dir_all(home.join("Templates"))?;
        let mut config: V = fs::read(home.join("preferences.json"))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .filter(V::is_object)
            .unwrap_or(json!({}));
        if !config["recent"].is_array() {
            config["recent"] = json!([])
        }
        if !config["bounds"].is_object() {
            config["bounds"] = json!({});
        }
        if !config["prefs"].is_object() {
            config["prefs"] = json!({})
        }
        for key in ["destinations", "previousFolders"] {
            if !config[key].is_object() {
                config[key] = json!({});
            }
        }
        locale::select(&config["prefs"]["language"]);
        let legacy = if isolated {
            home.join("preview-v2.sqlite")
        } else {
            home.with_file_name("GameDesignStudio-Preview")
                .join("preview-v2.sqlite")
        };
        Ok(Self {
            home,
            isolated,
            config,
            first,
            legacy,
            active: None,
            failed: false,
            when: None,
            dirty: false,
            untitled: false,
            recovered: false,
            templates: PathBuf::new(),
            template_warning: false,
            backup_warning: String::new(),
            pending: None,
            dropped: None,
            notice: String::new(),
        })
    }
    pub fn active(&self) -> Res<&Book> {
        Ok(self.active.as_ref().ok_or(tr("noProject"))?)
    }
    pub fn preferences(&self) -> Res<()> {
        atomic(
            &self.home.join("preferences.json"),
            &serde_json::to_vec(&self.config)?,
            true,
        )
    }
    /// 由定时器触发，未修改的项目不产生重复备份。
    pub fn tick(&mut self) -> Res<()> {
        if self.dirty && !self.untitled {
            self.auto_backup()
        }
        Ok(())
    }
    /// 将资源转换、Excel 导入等操作也纳入当前保存模式。
    pub fn save(&mut self, doc: V) -> Res<()> {
        let p = &self.config["prefs"];
        let defer = p["autoSave"] == false || p["saveSeconds"].as_u64().unwrap_or(0) > 0;
        self.update(doc, defer)
    }
    /// 即时写入和手动草稿共用校验、备份与冲突检查。
    fn update(&mut self, doc: V, defer: bool) -> Res<()> {
        let b = self.active()?;
        b.guard()?;
        check(b.doc["projectId"] == doc["projectId"], tr("switched"))?;
        let changed = b.doc != doc;
        if changed && !self.untitled {
            self.auto_backup()
        }
        let b = self.active.as_mut().ok_or(tr("notOpen"))?;
        if defer {
            b.stage(doc)?
        } else {
            b.commit(doc)?
        }
        if changed && !defer {
            self.remember_draft()?
        }
        self.dirty |= changed;
        Ok(())
    }
    fn status(&self) -> Res<V> {
        let templates = files(&self.templates, "gtemplate")
            .into_iter()
            .map(|p| {
                p.file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into_owned()
            })
            .collect::<Vec<_>>();
        Ok(
            json!({"untitled":self.untitled,"recovered":self.recovered,"templatePath":self.templates,"templateFallback":self.template_warning,"templateDefault":self.default_templates(),"file":self.active()?.path,"recent":self.config["recent"],"templates":templates,"backups":self.backups()?,"legacy":self.legacy.is_file(),"notice":self.notice,"prefs":self.config["prefs"],"root":self.custom_root()?,"base":self.default_root()?,"leaf":self.backup_leaf()?,"backupWarning":self.backup_warning,"staged":self.active()?.staged()}),
        )
    }
    /// 成功读入新项目之后才释放原草稿。未命名项目不写入最近列表。
    pub(crate) fn activate(&mut self, book: Book, untitled: bool) {
        self.end_draft();
        self.active = Some(book);
        self.untitled = untitled;
        self.recovered = false;
        self.notice.clear();
        self.backup_warning.clear();
        self.when = None;
        self.dirty = false;
        self.pending = None;
        self.failed = false;
    }
    fn switch(&mut self, path: &Path) -> Res<V> {
        let b = Book::open(path, false)?;
        check(b.doc["version"] == 3, tr("migrateFirst"))?;
        let mut recent = vec![json!(path)];
        recent.extend(
            array(&self.config["recent"])?
                .iter()
                .filter(|v| v.as_str().is_some_and(|s| !same(Path::new(s), path)))
                .take(9)
                .cloned(),
        );
        self.activate(b, false);
        self.config["recent"] = json!(recent);
        if let Err(e) = self.preferences() {
            self.notice = format!("{}{e}", tr("recentFail"));
        }
        Ok(json!({"switched":true}))
    }
    fn choose(&self, d: &Dialogs, name: &str, ext: &str) -> Res<Option<PathBuf>> {
        let Some(p) = d.save(name, ext) else {
            return Ok(None);
        };
        check(extension(&p, ext) && p.is_absolute(), tr("badPath"))?;
        check(
            !p.to_string_lossy()
                .to_lowercase()
                .starts_with(&self.home.join("Backups").to_string_lossy().to_lowercase()),
            tr("outsideBackup"),
        )?;
        if ext == "gdesign" {
            check(!p.exists(), tr("projectExists"))?;
        }
        Ok(Some(p))
    }
    // 外来项目只读预检。旧草稿、恢复操作均要求新的目标文件。
    fn load(&mut self, d: &Dialogs, path: &Path, copy: bool, trust: bool) -> Res<V> {
        check(
            path.is_absolute() && (same(path, &self.legacy) || extension(path, "gdesign")),
            tr("chooseProject"),
        )?;
        if self.active.as_ref().is_some_and(|b| same(path, &b.path)) {
            return Ok(V::Null);
        }
        let prev = Book::open(path, true)?;
        let migrate = prev.doc["version"] == 2;
        let links = refs(&prev.doc, &V::Null)
            .values()
            .filter(|v| v["mode"] == "linked")
            .count();
        if !trust
            && (migrate || links > 0)
            && !d.confirm(
                if migrate {
                    tr("migrateAsk")
                } else {
                    tr("linksAsk")
                },
                &format!(
                    "{} {}",
                    tr("trustLinks").replace("{0}", &links.to_string()),
                    if migrate { tr("keepOld") } else { "" }
                ),
            )
        {
            return Ok(V::Null);
        }
        // 随附示例与普通项目一样原位打开。迁移与备份恢复仍创建独立副本。
        let target = if copy
            || migrate
            || path.starts_with(self.home.join("Backups"))
            || backups::snapshot_name(path)
        {
            let Some(dest) = self.choose(
                d,
                &format!("{}-{}", text(&prev.doc["data"]["name"])?, tr("copyName")),
                "gdesign",
            )?
            else {
                return Ok(V::Null);
            };
            let mut doc = prev.doc.clone();
            doc["version"] = json!(3);
            doc["projectId"] = json!(uid());
            create(&dest, &doc, Some(&prev))?;
            dest
        } else {
            path.to_owned()
        };
        drop(prev);
        self.switch(&target)
    }
    fn start(&mut self, d: &Dialogs, sample: &V) -> Res<()> {
        if self.active.is_some() {
            return Ok(());
        }
        let mut message = String::new();
        let trust = self.first.is_none();
        if let Some(prior) = self.first.take().or_else(|| {
            if self.config["prefs"]["openRecent"] == true {
                self.config["recent"][0].as_str().map(PathBuf::from)
            } else {
                None
            }
        }) {
            match self.load(d, &prior, false, trust) {
                Ok(v) if !v.is_null() => return Ok(()),
                Err(e) => message = format!("{}{e}", tr("lastFail")),
                _ => {}
            }
        }
        self.blank_start(wrap(sample.clone())?)?;
        if !message.is_empty() {
            self.notice = message
        }
        Ok(())
    }

    fn excel_commit(&mut self, arg: &V) -> Res<V> {
        let task = self.pending.take().ok_or(tr("checkAgain"))?;
        let b = self.active()?;
        check(
            task.token == arg["token"]
                && task.doc == b.doc
                && digest(&safe_read(&task.file, EXCEL_MAX)?) == task.hash,
            tr("excelChanged"),
        )?;
        let mut doc = b.doc.clone();
        let rows = arg["rows"].as_array().ok_or(tr("missingRows"))?;
        let target = doc["data"]["groups"]
            .as_array_mut()
            .ok_or(tr("invalidGroup"))?
            .iter_mut()
            .flat_map(|g| g["sheets"].as_array_mut().into_iter().flatten())
            .find(|s| s["id"] == task.sheet)
            .ok_or(tr("sheetRemoved"))?;
        let incoming = rows
            .iter()
            .filter_map(|r| r["id"].as_str().map(|id| (id, r)))
            .collect::<std::collections::HashMap<_, _>>();
        let original_ids = array(&target["rows"])?
            .iter()
            .filter_map(|r| r["id"].as_str())
            .collect::<std::collections::HashSet<_>>();
        for old in array(&target["rows"])? {
            let new = incoming.get(text(&old["id"])?).ok_or(tr("keepRows"))?;
            check(
                new["marks"] == old["marks"]
                    && new["color"] == old["color"]
                    && new["height"] == old["height"],
                tr("editableOnly"),
            )?;
            for c in array(&target["cols"])?
                .iter()
                .filter(|c| c["type"] == "image" || c["type"] == "article")
            {
                let k = text(&c["id"])?;
                check(
                    new["data"][k] == old["data"][k],
                    if c["type"] == "article" {
                        tr("xlArticle")
                    } else {
                        tr("readOnlyImage")
                    },
                )?;
            }
        }
        for row in rows {
            if !original_ids.contains(text(&row["id"])?) {
                for c in array(&target["cols"])?
                    .iter()
                    .filter(|c| c["type"] == "article" || c["type"] == "image")
                {
                    check(row["data"][text(&c["id"])?] == "", tr("editableOnly"))?;
                }
            }
        }
        target["rows"] = json!(rows);
        validate(&doc)?;
        let backup = self.snapshot()?;
        self.save(doc)?;
        Ok(json!(backup))
    }
    pub fn handle(&mut self, d: &Dialogs, op: &str, arg: V) -> Res<V> {
        if op == "language" {
            return Ok(self.config["prefs"]["language"].clone());
        }
        if op == "startup" {
            if self.active.is_none() {
                self.setup_templates()
            }
            self.start(d, &arg)?;
            return Ok(json!(true));
        }
        if self.failed
            && !matches!(
                op,
                "write"
                    | "read"
                    | "saveAs"
                    | "status"
                    | "prefs"
                    | "preview"
                    | "show"
                    | "tick"
                    | "selectBackup"
                    | "showBackup"
                    | "stage"
                    | "nameDraft"
            )
        {
            return Err(tr("unsavedError").into());
        }
        match op {
            "read" => Ok(
                json!({"ok":true,"meta":self.status()?,"body":serde_json::to_string(&self.active()?.doc)?}),
            ),
            "write" | "stage" => {
                let ans = serde_json::from_str::<V>(text(&arg)?)
                    .map_err(Into::into)
                    .and_then(|doc| self.update(doc, op == "stage"));
                self.failed = ans.is_err();
                ans?;
                Ok(json!({"staged":self.active()?.staged(),"warning":self.backup_warning}))
            }
            "selectTemplates" => Ok(json!(d.folder(tr("templateRoot")))),
            "nameDraft" => {
                check(self.untitled, tr("switched"))?;
                let old = self.active()?;
                let mut doc: V = serde_json::from_str(text(&arg)?)?;
                check(doc["projectId"] == old.doc["projectId"], tr("switched"))?;
                let Some(file) = self.choose(d, text(&doc["data"]["name"])?, "gdesign")? else {
                    return Ok(V::Null);
                };
                let auto_name = matches!(
                    text(&doc["data"]["name"])?,
                    "未命名项目" | "Untitled project"
                );
                if auto_name {
                    doc["data"]["name"] =
                        json!(file.file_stem().unwrap_or_default().to_string_lossy())
                }
                create(&file, &doc, Some(old))?;
                self.switch(&file)?;
                let mut meta = self.status()?;
                if auto_name {
                    meta["firstTitle"] = doc["data"]["name"].clone()
                }
                Ok(meta)
            }
            "patchTable" => {
                let ans = self.patch_table(&arg);
                self.failed = ans.is_err();
                ans
            }
            "prefs" => {
                self.save_prefs(arg)?;
                Ok(json!(true))
            }
            "tick" => {
                self.tick()?;
                Ok(json!(self.backup_warning))
            }
            "status" => self.status(),
            "selectBackup" => Ok(json!(d.folder(tr("chooseBackup")))),
            "showBackup" => {
                let dir = self.ensure_folder()?;
                if !self.isolated {
                    std::process::Command::new("explorer.exe")
                        .arg(&dir)
                        .spawn()?;
                }
                Ok(json!(dir))
            }
            "backup" => Ok(json!(self.snapshot()?)),
            "legacy" => self.load(d, &self.legacy.clone(), true, false),
            "open" => {
                let Some(p) = d.file("gdesign") else {
                    return Ok(V::Null);
                };
                self.load(d, &p, false, false)
            }
            "external" | "recent" | "restore" => {
                let path = Path::new(text(&arg)?);
                if op == "recent" {
                    check(
                        array(&self.config["recent"])?.contains(&arg),
                        tr("missingRecent"),
                    )?;
                }
                if op == "restore" {
                    check(
                        self.backups()?.contains(&path.to_owned()),
                        tr("movedBackup"),
                    )?;
                }
                self.load(d, path, op == "restore", op == "restore")
            }
            "show" | "templates" => {
                let mut explorer = std::process::Command::new("explorer.exe");
                if op == "show" {
                    explorer.arg("/select,").arg(&self.active()?.path);
                } else {
                    explorer.arg(&self.templates);
                }
                if !self.isolated {
                    explorer.spawn()?;
                }
                Ok(json!(true))
            }
            "new" => {
                let name = text(&arg["name"])?.trim();
                check(!name.is_empty(), tr("needProject"))?;
                let kind = text(&arg["kind"])?;
                let doc = match kind {
                    "blank" => wrap(arg["seed"].clone())?,
                    "builtin" => template(
                        serde_json::from_str(include_str!(
                            "../../Templates/游戏内容编制.gtemplate"
                        ))?,
                        name,
                    )?,
                    "copy" => {
                        let mut doc = self.active()?.doc.clone();
                        doc["projectId"] = json!(uid());
                        doc["data"]["name"] = json!(name);
                        doc
                    }
                    kind => {
                        let file = if kind == "browse" {
                            let Some(p) = d.file("gtemplate") else {
                                return Ok(V::Null);
                            };
                            p
                        } else {
                            check(
                                array(&self.status()?["templates"])?.contains(&json!(kind)),
                                tr("movedTemplate"),
                            )?;
                            self.templates.join(kind)
                        };
                        check(extension(&file, "gtemplate"), tr("chooseTemplate"))?;
                        let data: V = serde_json::from_slice(&safe_read(&file, 16 * 1024 * 1024)?)?;
                        check(data.is_object(), tr("unreadable"))?;
                        template(data, name)?
                    }
                };
                if !matches!(kind, "blank" | "copy") {
                    self.new_draft(doc)?;
                    return Ok(json!({"switched":true}));
                }
                let Some(p) = self.choose(d, name, "gdesign")? else {
                    return Ok(V::Null);
                };
                create(&p, &doc, self.active.as_ref())?;
                self.switch(&p)
            }
            "saveAs" => {
                let old = self.active()?;
                let mut doc = if let Some(s) = arg["pending"].as_str() {
                    serde_json::from_str(s)?
                } else {
                    old.doc.clone()
                };
                check(doc["projectId"] == old.doc["projectId"], tr("changed"))?;
                let Some(file) = self.choose(
                    d,
                    &format!("{}-{}", text(&doc["data"]["name"])?, tr("copyName")),
                    "gdesign",
                )?
                else {
                    return Ok(V::Null);
                };
                doc["projectId"] = json!(uid());
                create(&file, &doc, Some(old))?;
                self.switch(&file)
            }
            "template" => {
                let name = safe_name(text(&arg)?);
                let file = self.templates.join(format!("{name}.gtemplate"));
                check(!file.exists(), tr("existingTemplate"))?;
                let mut data = self.active()?.doc["data"].clone();
                for g in data["groups"].as_array_mut().into_iter().flatten() {
                    for s in g["sheets"].as_array_mut().into_iter().flatten() {
                        s["rows"] = json!([]);
                    }
                }
                atomic(&file, &serde_json::to_vec(&data)?, false)?;
                Ok(json!(file))
            }
            "pick" => {
                let Some(file) = d.file("image") else {
                    return Ok(V::Null);
                };
                media::attach(self.active()?, &file, arg["embed"] == true)
            }
            "dropped" => {
                let file = self.dropped.take().ok_or(tr("localOnly"))?;
                media::attach(self.active()?, &file, arg["embed"] == true)
            }
            "pasted" => {
                let bytes = STANDARD.decode(text(&arg["bytes"])?)?;
                media::embed_bytes(
                    self.active()?,
                    arg["name"].as_str().unwrap_or(tr("clipboardName")),
                    &bytes,
                )
            }
            "preview" => media::preview(self.active()?, text(&arg["key"])?, arg["large"] == true),
            "summary" => media::plan(self.active()?, &arg["only"]),
            "convert" => media::convert(self, &arg, d),
            "relink" => media::relink(self, d),
            "excelOut" => {
                let doc = &self.active()?.doc;
                let Some(file) = self.choose(
                    d,
                    &format!("{}_{}", text(&doc["data"]["name"])?, text(&arg["name"])?),
                    "xlsx",
                )?
                else {
                    return Ok(V::Null);
                };
                let bytes = STANDARD.decode(text(&arg["bytes"])?)?;
                check(
                    bytes.starts_with(b"PK") && bytes.len() <= EXCEL_MAX,
                    tr("excelOutput"),
                )?;
                atomic(&file, &bytes, true)?;
                Ok(json!(file))
            }
            "excelIn" => {
                self.pending = None;
                let Some(file) = d.file("xlsx") else {
                    return Ok(V::Null);
                };
                check(extension(&file, "xlsx"), tr("xlsxOnly"))?;
                let bytes = safe_read(&file, EXCEL_MAX)?;
                let token = uid();
                let doc = self.active()?.doc.clone();
                self.pending = Some(Pending {
                    token: token.clone(),
                    doc: doc.clone(),
                    file: file.clone(),
                    sheet: text(&arg["id"])?.to_string(),
                    hash: digest(&bytes),
                });
                Ok(json!({"token":token,"doc":doc,"file":file,"bytes":STANDARD.encode(bytes)}))
            }
            "excelCommit" => self.excel_commit(&arg),
            #[cfg(feature = "acceptance")]
            "advance" if self.isolated => {
                self.when = Some(Instant::now() - std::time::Duration::from_secs(1801));
                Ok(json!(true))
            }
            _ => Err(tr("unknown").into()),
        }
    }
}
