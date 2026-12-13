//! 文章窗口只处理编辑，不直接写项目。由主窗口按表格、行和列编号提交修改。
use crate::*;
/// 桌面窗口之间只转发序列化数据，不执行文章里的 HTML 或脚本。
pub fn dispatch(win: &Window, state: &Shared, op: &str, arg: V) -> Res<V> {
    let main = win.get_webview_window("main").ok_or(tr("notOpen"))?;
    if win.label() == "article" {
        match op {
            "appearance" => win.set_zoom(arg["zoom"].as_f64().unwrap_or(1.).clamp(0.8, 1.45))?,
            "articleSend" => main.eval(format!(
                "window.__articleEvent?.({})",
                serde_json::to_string(&arg)?
            ))?,
            "articleReady" => {
                let hidden = state.lock().map_err(|_| tr("locked"))?.isolated;
                if !hidden {
                    win.show()?;
                    win.set_focus()?;
                }
            }
            _ => return Err(tr("unknown").into()),
        }
        return Ok(V::Null);
    }
    if let Some(editor) = win.get_webview_window("article") {
        match op {
            "articleFocus" => {
                if editor.is_visible()? {
                    editor.unminimize()?;
                    editor.set_focus()?;
                }
            }
            "articleReply" => editor.eval(format!(
                "window.__articleReply?.({})",
                serde_json::to_string(&arg)?
            ))?,
            "articleDestroy" => editor.destroy()?,
            _ => return Err(tr("editorBusy").into()),
        }
        return Ok(V::Null);
    }
    if op != "articleOpen" {
        return Err(tr("noEditor").into());
    }
    let (home, isolated) = {
        let s = state.lock().map_err(|_| tr("locked"))?;
        (s.home.clone(), s.isolated)
    };
    let mut builder = WebviewWindowBuilder::new(
        win.app_handle(),
        "article",
        WebviewUrl::App("index.html".into()),
    )
    .title(tr("articleEditor"))
    .visible(false)
    .focused(false)
    .inner_size(890., 820.)
    .min_inner_size(650., 520.)
    .center()
    .data_directory(home.join("WebView2"))
    .initialization_script(format!(
        "window.__articleSeed={};",
        serde_json::to_string(&arg)?
    ))
    .on_navigation(|url| {
        url.host_str() == Some("tauri.localhost")
            && matches!(url.scheme(), "http" | "https")
            && matches!(url.path(), "/" | "/index.html")
    });
    if !isolated {
        builder = builder.prevent_overflow()
    }
    let editor = builder.build()?;
    let handle = editor.clone();
    editor.on_window_event(move |event| match event {
        tauri::WindowEvent::CloseRequested { api, .. } => {
            if handle.eval("window.__closeArticle?.()").is_ok() {
                api.prevent_close();
            }
        }
        tauri::WindowEvent::Destroyed => {
            let _ = main.eval("window.__articleClosed?.()");
        }
        _ => {}
    });
    Ok(json!(true))
}
