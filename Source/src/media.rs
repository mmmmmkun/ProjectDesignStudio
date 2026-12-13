//! 读写原图、缩略图和链接。打包按字节摘要去重，解包始终新建文件。
use crate::{db::*, *};
use base64::{engine::general_purpose::STANDARD, Engine};
use image::{ImageFormat, ImageReader};
use std::collections::{HashMap, HashSet};
use std::io::Cursor;

pub fn dimensions(bytes: &[u8]) -> Res<(u32, u32, ImageFormat)> {
    check(!bytes.is_empty() && bytes.len() <= MAX_PIC, tr("bigImage"))?;
    let fmt = image::guess_format(bytes)?;
    check(
        matches!(fmt, ImageFormat::Png | ImageFormat::Jpeg),
        tr("imageFormat"),
    )?;
    let (w, h) = ImageReader::with_format(Cursor::new(bytes), fmt).into_dimensions()?;
    check(
        w > 0 && h > 0 && u64::from(w) * u64::from(h) <= 33554432,
        tr("pixels"),
    )?;
    Ok((w, h, fmt))
}
fn verify(bytes: &[u8]) -> Res<()> {
    let (_, _, fmt) = dimensions(bytes)?;
    image::load_from_memory_with_format(bytes, fmt)?;
    Ok(())
}
fn picture(file: &Path) -> Res<Vec<u8>> {
    check(local_pic(file), tr("localImage"))?;
    check(file.is_file(), tr("missingLink"))?;
    safe_read(file, MAX_PIC)
}
fn leaf(file: &Path) -> String {
    file.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned()
}
fn descriptor(name: &str, key: &str, packed: bool, len: usize) -> V {
    json!({"photo":true,"name":name,"key":key,"mode":if packed{"packed"}else{"linked"},"size":len})
}
pub fn attach(book: &Book, file: &Path, embed: bool) -> Res<V> {
    let buf = picture(file)?;
    if embed {
        return embed_bytes(book, &leaf(file), &buf);
    }
    verify(&buf)?;
    let key = uid();
    book.cache(&key, Some(file), None)?;
    Ok(descriptor(&leaf(file), &key, false, buf.len()))
}
pub fn embed_bytes(book: &Book, name: &str, buf: &[u8]) -> Res<V> {
    verify(buf)?;
    let key = digest(buf);
    book.cache(&key, None, Some(buf))?;
    Ok(descriptor(name, &key, true, buf.len()))
}
pub fn preview(book: &Book, key: &str, large: bool) -> Res<V> {
    let (source, data) = book.record(key)?;
    let result = || -> Res<V> {
        let buf = match data {
            Some(b) => b,
            None => picture(source.as_deref().ok_or(tr("noImage"))?)?,
        };
        let (w, h, fmt) = dimensions(&buf)?;
        let img = image::load_from_memory_with_format(&buf, fmt)?;
        let max = if large { 860 } else { 160 };
        let img = if w > max || h > max {
            img.thumbnail(max, max)
        } else {
            img
        };
        let mut out = Cursor::new(Vec::new());
        img.write_to(&mut out, ImageFormat::Png)?;
        Ok(
            json!({"src":format!("data:image/png;base64,{}",STANDARD.encode(out.into_inner())),"width":w,"height":h,"size":buf.len(),"path":source}),
        )
    };
    Ok(result().unwrap_or_else(|e| json!({"error":e.to_string(),"path":source})))
}
pub fn plan(book: &Book, only: &V) -> Res<V> {
    let all = refs(&book.doc, &V::Null);
    let subset = refs(&book.doc, only);
    let outside = if only.is_null() {
        Refs::new()
    } else {
        let mut copy = book.doc.clone();
        apply(
            &mut copy,
            only,
            &subset.keys().map(|k| (k.clone(), json!(""))).collect(),
        );
        refs(&copy, &V::Null)
    };
    let mut packed = 0;
    let mut embedded = 0;
    let mut removed = 0;
    let mut added = 0;
    let mut seen = HashSet::new();
    let mut missing = Vec::new();
    let mut hashes = Refs::new();
    for (k, v) in &subset {
        let (src, bytes) = book.record(k)?;
        if let Some(data) = bytes {
            packed += 1;
            embedded += data.len();
            if !outside.contains_key(k) {
                removed += data.len();
            }
        } else {
            let path = src.ok_or(tr("imageRecord"))?;
            match picture(&path).and_then(|b| {
                dimensions(&b)?;
                Ok(b)
            }) {
                Ok(b) => {
                    let hash = digest(&b);
                    if !all.contains_key(&hash) && seen.insert(hash.clone()) {
                        added += b.len();
                    }
                    hashes.insert(k.clone(), json!(hash));
                }
                Err(e) => missing.push(format!("{} · {}", text(&v["name"])?, e)),
            }
        }
    }
    let token = digest(&serde_json::to_vec(&(&book.doc, only, &hashes, &missing))?);
    Ok(
        json!({"linked":subset.len()-packed,"packed":packed,"embedded":embedded,"added":added,"removed":removed,"missing":missing,"token":token,"hashes":hashes}),
    )
}
fn apply(doc: &mut V, only: &V, values: &Refs) {
    if let Some(groups) = doc["data"]["groups"].as_array_mut() {
        for g in groups {
            if let Some(sheets) = g["sheets"].as_array_mut() {
                for s in sheets {
                    if !only.is_null() && s["id"] != only["sheet"] {
                        continue;
                    }
                    if let Some(rows) = s["rows"].as_array_mut() {
                        for r in rows {
                            if !only.is_null() && r["id"] != only["row"] {
                                continue;
                            }
                            if let Some(data) = r["data"].as_object_mut() {
                                for (k, value) in data {
                                    if !only.is_null() && only["col"] != *k {
                                        continue;
                                    }
                                    if let Some(new) =
                                        value["key"].as_str().and_then(|id| values.get(id))
                                    {
                                        *value = new.clone();
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
fn extract(dir: &Path, name: &str, bytes: &[u8]) -> Res<PathBuf> {
    let (_, _, fmt) = dimensions(bytes)?;
    let ext = if fmt == ImageFormat::Jpeg {
        "jpg"
    } else {
        "png"
    };
    let stem = safe_name(
        Path::new(name)
            .file_stem()
            .and_then(|n| n.to_str())
            .unwrap_or("image"),
    );
    for n in 1..=100000 {
        let file = dir.join(if n == 1 {
            format!("{stem}.{ext}")
        } else {
            format!("{stem} ({n}).{ext}")
        });
        if file.exists() {
            continue;
        }
        atomic(&file, bytes, false)?;
        return Ok(file);
    }
    Err(tr("tooMany").into())
}

// 只有全批成功才写入项目。如果外链变化则回滚本轮创建且内容不变的解包文件。
pub fn convert(session: &mut Session, arg: &V, d: &native::Dialogs<'_>) -> Res<V> {
    let only = &arg["only"];
    let unpack = arg["op"] == "unpack";
    check(unpack || arg["op"] == "pack", tr("unknown"))?;
    let folder = if unpack {
        let Some(dir) = d.folder(tr("unpackFolder")) else {
            return Ok(V::Null);
        };
        check(
            dir.is_dir() && local_pic(&dir.join("test.png")),
            tr("localFolder"),
        )?;
        Some(dir)
    } else {
        None
    };
    let summary = plan(session.active()?, only)?;
    check(summary["token"] == arg["token"], tr("refreshImages"))?;
    check(
        unpack || array(&summary["missing"])?.is_empty(),
        tr("repairLinks"),
    )?;
    let mut created = Vec::new();
    let mut run = || -> Res<V> {
        let book = session.active()?;
        let mut next = book.doc.clone();
        let mut changes = Refs::new();
        for (k, v) in refs(&book.doc, only) {
            if (v["mode"] == "packed") != unpack {
                continue;
            }
            let (src, data) = book.record(&k)?;
            let new = if let Some(ref dir) = folder {
                let bytes = data.ok_or(tr("noOriginal"))?;
                check(digest(&bytes) == k, tr("digest"))?;
                let file = extract(dir, text(&v["name"])?, &bytes)?;
                created.push((file.clone(), k.clone()));
                check(safe_read(&file, MAX_PIC)? == bytes, tr("badUnpack"))?;
                let id = uid();
                book.cache(&id, Some(&file), None)?;
                descriptor(&leaf(&file), &id, false, bytes.len())
            } else {
                let buf = picture(&src.ok_or(tr("noLink"))?)?;
                check(summary["hashes"][&k] == digest(&buf), tr("refreshImage"))?;
                embed_bytes(book, text(&v["name"])?, &buf)?
            };
            changes.insert(k, new);
        }
        check(!changes.is_empty(), tr("noWork"))?;
        apply(&mut next, only, &changes);
        session.save(next)?;
        Ok(json!({"count":changes.len(),"folder":folder}))
    };
    let result = run();
    if result.is_err() {
        for (file, id) in created {
            if safe_read(&file, MAX_PIC).is_ok_and(|b| digest(&b) == id) {
                let _ = fs::remove_file(file);
            }
        }
    }
    result
}
// 递归匹配失效链接，跳过目录联接、同名冲突和无法解码的文件。
pub fn relink(session: &mut Session, d: &native::Dialogs<'_>) -> Res<V> {
    use std::os::windows::fs::MetadataExt;
    let Some(root) = d.folder(tr("searchFolder")) else {
        return Ok(V::Null);
    };
    let mut folders = vec![root];
    let mut names = HashMap::new();
    while let Some(dir) = folders.pop() {
        for entry in fs::read_dir(dir)?.flatten() {
            let Ok(meta) = entry.metadata() else { continue };
            if meta.file_attributes() & 0x400 != 0 {
                continue;
            }
            let path = entry.path();
            if meta.is_dir() {
                folders.push(path);
            } else if meta.is_file() && local_pic(&path) {
                names
                    .entry(leaf(&path).to_lowercase())
                    .and_modify(|v| *v = None)
                    .or_insert(Some(path));
            }
        }
    }
    let book = session.active()?;
    let mut changes = Refs::new();
    let mut skipped = 0;
    for (k, v) in refs(&book.doc, &V::Null) {
        if v["mode"] != "linked" || book.record(&k)?.0.is_some_and(|p| p.is_file()) {
            continue;
        }
        if let Some(Some(path)) = names.get(&text(&v["name"])?.to_lowercase()) {
            if let Ok(link) = attach(book, path, false) {
                changes.insert(k, link);
                continue;
            }
        }
        skipped += 1;
    }
    if !changes.is_empty() {
        if !d.confirm(
            tr("relinkImages"),
            &tr("confirmRelink")
                .replace("{0}", &changes.len().to_string())
                .replace("{1}", &skipped.to_string()),
        ) {
            return Ok(V::Null);
        }
        let mut next = book.doc.clone();
        apply(&mut next, &V::Null, &changes);
        session.save(next)?;
    }
    Ok(json!({"count":changes.len(),"skipped":skipped}))
}
