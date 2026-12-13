//! 只接受同一张表内的移动和不涉及图片引用的单格改动。复核稳定编号后提交。
use crate::{db::*, session::Session, *};

fn rearrange(rows: &mut Vec<V>, from: usize, to: usize, swap: bool) {
    if swap {
        rows.swap(from, to)
    } else {
        let row = rows.remove(from);
        rows.insert(to, row)
    }
}
fn sheet(doc: &mut V, g: usize, t: usize) -> &mut Vec<V> {
    doc["data"]["groups"][g]["sheets"][t]["rows"]
        .as_array_mut()
        .expect("validated row array")
}
impl Session {
    pub fn patch_table(&mut self, arg: &V) -> Res<V> {
        let book = self.active()?;
        book.guard()?;
        check(
            !book.staged() && arg["projectId"] == book.doc["projectId"],
            tr("switched"),
        )?;
        let groups = array(&book.doc["data"]["groups"])?;
        let g = groups
            .iter()
            .position(|x| x["id"] == arg["group"])
            .ok_or(tr("sheetRemoved"))?;
        let sheets = array(&groups[g]["sheets"])?;
        let t = sheets
            .iter()
            .position(|x| x["id"] == arg["sheet"])
            .ok_or(tr("sheetRemoved"))?;
        let rows = array(&sheets[t]["rows"])?;
        let from = arg["from"].as_u64().ok_or(tr("badField"))? as usize;
        if arg["kind"] == "cell" {
            let id = text(&arg["column"])?;
            let c = array(&sheets[t]["cols"])?
                .iter()
                .find(|c| c["id"] == id)
                .ok_or(tr("badColumn"))?;
            check(
                from < rows.len() && rows[from]["id"] == arg["id"] && valid_cell(c, &arg["value"])?,
                tr("mismatch"),
            )?;
            if !self.untitled {
                self.auto_backup()
            }
            let b = self.active.as_mut().ok_or(tr("notOpen"))?;
            let old = std::mem::replace(
                &mut sheet(&mut b.doc, g, t)[from]["data"][id],
                arg["value"].clone(),
            );
            if let Err(e) = persist(b) {
                sheet(&mut b.doc, g, t)[from]["data"][id] = old;
                return Err(e);
            }
            self.dirty = true;
            self.remember_draft()?;
            return Ok(json!({"warning":self.backup_warning,"staged":false}));
        }
        check(arg["kind"] == "order", tr("badField"))?;
        let to = arg["to"].as_u64().ok_or(tr("badField"))? as usize;
        let swap = arg["swap"].as_bool().ok_or(tr("badField"))?;
        check(
            from != to
                && from < rows.len()
                && to < rows.len()
                && rows[from]["id"] == arg["id"]
                && rows[to]["id"] == arg["other"],
            tr("changed"),
        )?;
        if !self.untitled {
            self.auto_backup()
        }
        let b = self.active.as_mut().ok_or(tr("notOpen"))?;
        rearrange(sheet(&mut b.doc, g, t), from, to, swap);
        if let Err(e) = persist(b) {
            rearrange(sheet(&mut b.doc, g, t), to, from, swap);
            return Err(e);
        }
        self.dirty = true;
        self.remember_draft()?;
        Ok(json!({"warning":self.backup_warning,"staged":false}))
    }
}
/// JSON 顺序变化时总长度不变。比较数据库原文，只写变化的字节区间，兼容非规范排版的旧文件。
fn persist(b: &mut Book) -> Res<()> {
    let body = serde_json::to_string(&b.doc)?;
    let tx =
        b.db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    check(stamp(&tx)? == b.stamp, tr("changedFile"))?;
    let mut cell = tx.blob_open("main", "drafts", "body", 1, false)?;
    if cell.len() == body.len() {
        let mut previous = vec![0u8; cell.len()];
        cell.read_at_exact(&mut previous, 0)?;
        let data = body.as_bytes();
        if let Some(lo) = previous.iter().zip(data).position(|(a, b)| a != b) {
            let hi = previous
                .iter()
                .zip(data)
                .rposition(|(a, b)| a != b)
                .unwrap_or(lo)
                + 1;
            cell.write_at(&data[lo..hi], lo)?;
        }
        cell.close()?;
    } else {
        cell.close()?;
        check(
            tx.execute("UPDATE drafts SET body=? WHERE id=1", [body])? == 1,
            tr("noUpdate"),
        )?;
    }
    tx.commit()?;
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn round_trip() {
        for swap in [false, true] {
            for from in 0..5 {
                for to in 0..5 {
                    let mut rows = vec![json!(0), json!(1), json!(2), json!(3), json!(4)];
                    let before = rows.clone();
                    rearrange(&mut rows, from, to, swap);
                    assert_eq!(rows[to], before[from]);
                    if swap {
                        assert_eq!(rows[from], before[to]);
                    }
                    rearrange(&mut rows, to, from, swap);
                    assert_eq!(rows, before);
                }
            }
        }
    }
}
