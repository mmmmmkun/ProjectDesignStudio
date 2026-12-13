//! 工坊 v2 / v3 文档校验、项目数据库和撤销所用的临时资源。
use crate::*;
use rusqlite::{params, Connection, OpenFlags};
use std::collections::{BTreeMap, HashSet};

/// 与前端一致，仅接受四位年、两位月日的真实公历日期。
fn valid_date(day: &str) -> bool {
    let b = day.as_bytes();
    if b.len() != 10 || b[4] != b'-' || b[7] != b'-' || !day.is_ascii() {
        return false;
    }
    if !b
        .iter()
        .enumerate()
        .all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
    {
        return false;
    }
    let year = day[0..4].parse::<i32>().unwrap_or(0);
    let month = day[5..7].parse::<u8>().unwrap_or(0);
    let date = day[8..].parse::<u8>().unwrap_or(0);
    year > 0
        && time::Month::try_from(month)
            .is_ok_and(|m| time::Date::from_calendar_date(year, m, date).is_ok())
}
/// 旧列无配色时沿用自动色。手工色只能引用本列的标签和已有二十色。
fn valid_tag_colors(c: &V) -> bool {
    if c["tagColors"].is_null() {
        return true;
    }
    let (Some(options), Some(colors)) = (c["options"].as_array(), c["tagColors"].as_object())
    else {
        return false;
    };
    let names: HashSet<_> = options.iter().filter_map(V::as_str).collect();
    c["type"] == "tag"
        && colors.iter().all(|(name, tone)| {
            names.contains(name.as_str()) && tone.as_u64().is_some_and(|i| i < 20)
        })
}
/// 普通编辑与增量单格写入共用值校验。图片引用必须经过完整资源事务。
pub fn valid_cell(c: &V, v: &V) -> Res<bool> {
    Ok(match text(&c["type"])? {
        "text" => v.is_string(),
        "article" => v == "" || (v["title"].is_string() && v["body"].is_string()),
        "date" => v == "" || v.as_str().is_some_and(valid_date),
        "num" => v.is_number() || v == "",
        "bool" => v.is_boolean(),
        "tag" => {
            let values = array(v)?;
            let options = array(&c["options"])?;
            let mut used = HashSet::new();
            (c["multi"] == true || values.len() <= 1)
                && values.iter().all(|a| options.contains(a) && used.insert(a))
        }

        _ => false,
    })
}
pub const MAX_PIC: usize = 64 * 1024 * 1024;
pub type Refs = BTreeMap<String, V>;
pub struct Book {
    pub db: Connection,
    pub path: PathBuf,
    pub doc: V,
    // 延时或手动保存时保留磁盘基线，活动文档供备份、预览和导出读取。
    baseline: Option<V>,
    pub(crate) stamp: i64,
}
pub fn array(v: &V) -> Res<&Vec<V>> {
    Ok(v.as_array().ok_or(tr("missingList"))?)
}
pub fn text(v: &V) -> Res<&str> {
    Ok(v.as_str().ok_or(tr("badField"))?)
}
pub fn uid() -> String {
    uuid::Uuid::new_v4().to_string()
}
pub fn valid_id(v: &V) -> bool {
    v.as_str()
        .is_some_and(|s| s.len() == 36 && uuid::Uuid::parse_str(s).is_ok())
}
pub fn check(ok: bool, msg: &str) -> Res<()> {
    if !ok {
        return Err(msg.to_string().into());
    }
    Ok(())
}
pub fn digest(b: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    format!("{:x}", Sha256::digest(b))
}
pub fn safe_name(s: &str) -> String {
    let mut stem = s
        .chars()
        .take(96)
        .map(|x| {
            if x.is_control() || "<>:\"/\\|?*".contains(x) {
                '_'
            } else {
                x
            }
        })
        .collect::<String>()
        .trim_end_matches(['.', ' '])
        .to_owned();
    let head = stem.split('.').next().unwrap_or("").to_ascii_uppercase();
    if stem.is_empty()
        || ["AUX", "COM0", "LPT0", "CON", "PRN", "NUL"].contains(&head.as_str())
        || ((head.starts_with("LPT") || head.starts_with("COM")) && head.len() == 4)
    {
        stem.insert(0, '_');
    }
    stem
}
fn unique(id: &V, seen: &mut HashSet<String>) -> Res<()> {
    check(
        valid_id(id) && seen.insert(text(id)?.to_string()),
        tr("badId"),
    )
}
// 所有内容写入前检查完整结构，避免新界面保存不兼容的旧版数据。
pub fn validate(doc: &V) -> Res<Refs> {
    let data = &doc["data"];
    check(
        (doc["version"] == 2 || (doc["version"] == 3 && valid_id(&doc["projectId"])))
            && data["name"].is_string()
            && doc["route"]["last"].is_object()
            && doc["prefs"]["density"].as_u64().is_some_and(|x| x < 3),
        tr("unknownVersion"),
    )?;
    if !data["iconNotes"].is_null() {
        check(
            data["iconNotes"]
                .as_object()
                .is_some_and(|m| m.len() <= 36 && m.values().all(V::is_string)),
            tr("badIcon"),
        )?;
    }
    let notes = array(&data["notes"])?;
    check(
        notes.len() == 20 && notes.iter().all(V::is_string) && !array(&data["groups"])?.is_empty(),
        tr("invalidSettings"),
    )?;
    let mut ids = HashSet::new();
    for g in array(&data["groups"])? {
        unique(&g["id"], &mut ids)?;
        check(
            g["name"].is_string()
                && !array(&g["sheets"])?.is_empty()
                && matches!(
                    text(&g["icon"])?,
                    "Folder"
                        | "Map"
                        | "UsersRound"
                        | "Shield"
                        | "WandSparkles"
                        | "FlaskConical"
                        | "Activity"
                ),
            tr("badTop"),
        )?;
        for sheet in array(&g["sheets"])? {
            unique(&sheet["id"], &mut ids)?;
            let cols = array(&sheet["cols"])?;
            check(
                sheet["name"].is_string() && sheet["freeze"].as_u64().is_some() && !cols.is_empty(),
                tr("badSub"),
            )?;
            for c in cols {
                unique(&c["id"], &mut ids)?;
                check(
                    c["name"].is_string()
                        && c["width"].is_number()
                        && matches!(
                            text(&c["type"])?,
                            "text" | "bool" | "num" | "tag" | "image" | "article" | "date"
                        )
                        && (c["type"] != "date"
                            || c["defaultToday"].is_null()
                            || c["defaultToday"].is_boolean())
                        && array(&c["options"])?.iter().all(V::is_string)
                        && valid_tag_colors(c),
                    tr("badDefinition"),
                )?;
            }
            for r in array(&sheet["rows"])? {
                unique(&r["id"], &mut ids)?;
                check(
                    r["color"].as_i64().is_some_and(|n| (-1..20).contains(&n))
                        && (r["height"].is_null()
                            || r["height"]
                                .as_f64()
                                .is_some_and(|h| (32.0..=500.0).contains(&h))),
                    tr("badHeight"),
                )?;
                for c in cols {
                    let k = text(&c["id"])?;
                    let v = &r["data"][k];
                    let ok = match text(&c["type"])? {
                        "image" if v == "" => true,
                        "image" => {
                            let key = text(&v["key"])?;
                            v["photo"] == true
                                && v["name"].is_string()
                                && ((v["mode"] == "packed"
                                    && key.len() == 64
                                    && key.bytes().all(|b| b.is_ascii_hexdigit()))
                                    || (v["mode"] == "linked" && valid_id(&v["key"])))
                        }
                        _ => valid_cell(c, v)?,
                    };
                    check(ok, tr("mismatch"))?;
                    let mark = &r["marks"][k];
                    check(
                        mark.is_null()
                            || (mark["name"].is_string()
                                && mark["color"]
                                    .as_i64()
                                    .is_some_and(|n| (-1..20).contains(&n))),
                        tr("badIcon"),
                    )?;
                }
            }
        }
    }
    Ok(refs(doc, &V::Null))
}
// 按稳定编号定位单格，保证单张转换不会影响其他复用相同原图的条目。
pub fn selected(filter: &V, sheet: &V, row: &V, col: &str) -> bool {
    filter.is_null()
        || (filter["sheet"] == sheet["id"] && filter["row"] == row["id"] && filter["col"] == col)
}
pub fn refs(doc: &V, only: &V) -> Refs {
    let mut map = Refs::new();
    for g in doc["data"]["groups"].as_array().into_iter().flatten() {
        for s in s_iter(g) {
            for c in s["cols"]
                .as_array()
                .into_iter()
                .flatten()
                .filter(|c| c["type"] == "image")
            {
                let k = c["id"].as_str().unwrap_or_default();
                for r in s["rows"].as_array().into_iter().flatten() {
                    let v = &r["data"][k];
                    if let Some(key) = v["key"].as_str() {
                        if selected(only, s, r, k) {
                            map.insert(key.to_owned(), v.clone());
                        }
                    }
                }
            }
        }
    }
    map
}
fn s_iter(g: &V) -> impl Iterator<Item = &V> {
    g["sheets"].as_array().into_iter().flatten()
}
pub fn relative(dest: &Path, file: &Path) -> String {
    file.strip_prefix(dest.parent().unwrap_or(Path::new("")))
        .unwrap_or(file)
        .to_string_lossy()
        .into_owned()
}
pub fn local_pic(path: &Path) -> bool {
    let s = path.to_string_lossy();
    let p = s.as_bytes();
    p.len() > 3
        && p[0].is_ascii_alphabetic()
        && p[1] == b':'
        && matches!(p[2], b'\\' | b'/')
        && !s[2..].contains(':')
        && matches!(
            path.extension()
                .and_then(|e| e.to_str())
                .unwrap_or_default()
                .to_lowercase()
                .as_str(),
            "png" | "jpg" | "jpeg"
        )
}
pub fn safe_read(f: &Path, limit: usize) -> Res<Vec<u8>> {
    use std::io::Read;
    let input = fs::File::open(f)?;
    let meta = input.metadata()?;
    check(
        meta.is_file() && meta.len() <= limit as u64,
        tr("fileLimit"),
    )?;
    let mut buf = Vec::new();
    input.take(limit as u64 + 1).read_to_end(&mut buf)?;
    check(buf.len() <= limit, tr("tooBig"))?;
    Ok(buf)
}
pub(crate) fn stamp(db: &Connection) -> Res<i64> {
    Ok(db.query_row("PRAGMA data_version", [], |r| r.get(0))?)
}
impl Book {
    pub fn open(path: &Path, read_only: bool) -> Res<Self> {
        check(path.is_file(), tr("notFound"))?;
        let db = Connection::open_with_flags(
            path,
            if read_only {
                OpenFlags::SQLITE_OPEN_READ_ONLY
            } else {
                OpenFlags::SQLITE_OPEN_READ_WRITE
            },
        )?;
        db.busy_timeout(std::time::Duration::from_millis(1200))?;
        db.set_limit(
            rusqlite::limits::Limit::SQLITE_LIMIT_LENGTH,
            128 * 1024 * 1024,
        )?;
        db.execute_batch("PRAGMA trusted_schema=OFF; CREATE TEMP TABLE history(id TEXT PRIMARY KEY,source TEXT,bytes BLOB); CREATE TEMP TABLE wanted(id TEXT PRIMARY KEY);")?;
        let before = stamp(&db)?;
        let allowed:i64=db.query_row("SELECT count(*) FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND (type!='table' OR name NOT IN ('drafts','media'))",[],|r|r.get(0))?;
        check(allowed == 0, tr("badStructure"))?;
        let body: String = db.query_row("SELECT body FROM drafts WHERE id=1", [], |r| r.get(0))?;
        let doc: V = serde_json::from_str(&body)?;
        let images = validate(&doc)?;
        let book = Self {
            db,
            path: path.to_owned(),
            doc,
            baseline: None,
            stamp: before,
        };
        for (key, v) in images {
            let (source, bytes) = book.record(&key)?;
            check(
                source.is_some() == (v["mode"] == "linked"),
                tr("badReference"),
            )?;
            if let Some(b) = bytes {
                check(digest(&b) == key, tr("badPacked"))?;
                crate::media::dimensions(&b)?;
            }
        }
        book.guard()?;
        Ok(book)
    }
    pub fn guard(&self) -> Res<()> {
        check(
            self.path.is_file() && stamp(&self.db)? == self.stamp,
            tr("conflict"),
        )
    }
    pub fn record(&self, key: &str) -> Res<(Option<PathBuf>, Option<Vec<u8>>)> {
        let (source,bytes):(Option<String>,Option<Vec<u8>>)=self.db.query_row("SELECT source,bytes FROM media WHERE id=?1 AND (bytes IS NULL OR length(bytes)<=?2) UNION ALL SELECT source,bytes FROM history WHERE id=?1 LIMIT 1",params![key,MAX_PIC],|r|Ok((r.get(0)?,r.get(1)?)))?;
        check(source.is_some() != bytes.is_some(), tr("missingImage"))?;
        let path = source.map(|s| self.path.parent().unwrap_or(Path::new("")).join(s));
        if let Some(p) = &path {
            check(local_pic(p), tr("badImagePath"))?;
        }
        Ok((path, bytes))
    }
    pub fn cache(&self, key: &str, source: Option<&Path>, bytes: Option<&[u8]>) -> Res<()> {
        self.db.execute(
            "INSERT OR IGNORE INTO history VALUES(?,?,?)",
            params![key, source.map(|p| relative(&self.path, p)), bytes],
        )?;
        Ok(())
    }

    // 只把当前文档需要的资源留在主库，撤销所需的内容留在会话临时表。
    pub fn stage(&mut self, next: V) -> Res<()> {
        validate(&next)?;
        check(
            next["version"] == 3 && next["projectId"] == self.doc["projectId"],
            tr("switched"),
        )?;
        if next == self.doc {
            return Ok(());
        }
        let old = std::mem::replace(&mut self.doc, next);
        if self.baseline.is_none() {
            self.baseline = Some(old)
        }
        if self.baseline.as_ref() == Some(&self.doc) {
            self.baseline = None
        }
        Ok(())
    }
    /// 当前会话存在尚未写入主文件的内容。
    pub fn staged(&self) -> bool {
        self.baseline.is_some()
    }
    /// 将校验过的文档与资源一次提交，失败则保留草稿。
    pub fn commit(&mut self, next: V) -> Res<()> {
        let images = validate(&next)?;
        check(
            next["version"] == 3 && next["projectId"] == self.doc["projectId"],
            tr("switched"),
        )?;
        self.guard()?;
        if self.baseline.as_ref().unwrap_or(&self.doc) == &next {
            self.doc = next;
            self.baseline = None;
            return Ok(());
        }
        let tx = self
            .db
            .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        check(stamp(&tx)? == self.stamp, tr("changedFile"))?;
        tx.execute("DELETE FROM wanted", [])?;
        for key in images.keys() {
            tx.execute("INSERT INTO wanted VALUES(?)", [key])?;
        }
        tx.execute_batch("INSERT OR IGNORE INTO history SELECT * FROM media WHERE id NOT IN (SELECT id FROM wanted);
    DELETE FROM media WHERE id NOT IN (SELECT id FROM wanted);
    INSERT OR IGNORE INTO media SELECT * FROM history WHERE id IN (SELECT id FROM wanted);
    DELETE FROM history WHERE id IN (SELECT id FROM wanted);")?;
        let n: i64 = tx.query_row("SELECT count(*) FROM media", [], |r| r.get(0))?;
        check(n == images.len() as i64, tr("missingRef"))?;
        check(
            tx.execute(
                "UPDATE drafts SET body=? WHERE id=1",
                [serde_json::to_string(&next)?],
            )? == 1,
            tr("noUpdate"),
        )?;
        tx.commit()?;
        self.baseline = None;
        self.doc = next;
        Ok(())
    }
}
// 将已验证的内容写入同目录临时库，确认完整后发布到未占用的新路径。
pub fn create(file: &Path, doc: &V, source: Option<&Book>) -> Res<()> {
    let refs = validate(doc)?;
    check(!file.exists(), tr("fileExists"))?;
    let tmp = file.with_file_name(format!(".studio-{}.tmp", uid()));
    let run = || -> Res<()> {
        let mut db = Connection::open(&tmp)?;
        db.execute_batch("PRAGMA auto_vacuum=FULL; CREATE TABLE drafts(id INTEGER PRIMARY KEY,body TEXT NOT NULL); CREATE TABLE media(id TEXT PRIMARY KEY,source TEXT,bytes BLOB)")?;
        let tx = db.transaction()?;
        tx.execute(
            "INSERT INTO drafts VALUES(1,?)",
            [serde_json::to_string(doc)?],
        )?;
        for k in refs.keys() {
            let (src, bytes) = source.ok_or(tr("missingSource"))?.record(k)?;
            if let Some(b) = &bytes {
                check(digest(b) == *k, tr("badHash"))?;
            }
            tx.execute(
                "INSERT INTO media VALUES(?,?,?)",
                params![k, src.map(|s| relative(file, &s)), bytes],
            )?;
        }
        tx.commit()?;
        let status: String = db.query_row("PRAGMA quick_check", [], |r| r.get(0))?;
        check(status == "ok", tr("badSave"))?;
        drop(db);
        publish(&tmp, file, false)
    };
    let result = run();
    if tmp.exists() {
        let _ = fs::remove_file(tmp);
    }
    result
}
pub fn publish(tmp: &Path, file: &Path, overwrite: bool) -> Res<()> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::{
        MoveFileExW, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH,
    };
    let wide = |p: &Path| {
        p.as_os_str()
            .encode_wide()
            .chain(Some(0))
            .collect::<Vec<u16>>()
    };
    let from = wide(tmp);
    let to = wide(file);
    let flags = MOVEFILE_WRITE_THROUGH
        | if overwrite {
            MOVEFILE_REPLACE_EXISTING
        } else {
            0
        };
    // 两个缓冲区均为以零结尾的 UTF-16 本机路径，在调用完成前保持有效。
    if unsafe { MoveFileExW(from.as_ptr(), to.as_ptr(), flags) } == 0 {
        return Err(std::io::Error::last_os_error().into());
    }
    Ok(())
}
pub fn atomic(file: &Path, data: &[u8], overwrite: bool) -> Res<()> {
    use std::io::Write;
    let tmp = file.with_file_name(format!(".studio-{}.tmp", uid()));
    let run = || -> Res<()> {
        let mut f = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp)?;
        f.write_all(data)?;
        f.sync_all()?;
        drop(f);
        publish(&tmp, file, overwrite)
    };
    let res = run();
    if tmp.exists() {
        let _ = fs::remove_file(tmp);
    }
    res
}

#[cfg(test)]
mod column_tests {
    #[test]
    fn tag_colors() {
        use serde_json::json;
        let mut col = json!({"type":"tag","options":["低", "高", "__proto__"]});
        assert!(super::valid_tag_colors(&col));
        col["tagColors"] = json!({"低":0, "高":19, "__proto__": 7});
        assert!(super::valid_tag_colors(&col));
        for bad in [
            json!({"低":-1}),
            json!({"中":1}),
            json!({"高":20}),
            json!({"低":"1"}),
            json!([]),
        ] {
            col["tagColors"] = bad;
            assert!(!super::valid_tag_colors(&col));
        }
    }
    #[test]
    fn dates() {
        for day in [
            "",
            "2023-02-29",
            "2025-04-31",
            "0000-01-01",
            "2026-2-01",
            "2026-01-01T00:00",
            "2026-00-01",
            "2026-13-01",
        ] {
            assert!(!super::valid_date(day));
        }
        assert!(super::valid_date("2024-02-29"));
    }
}
