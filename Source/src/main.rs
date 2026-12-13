#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Rust + WebView2 离线桌面外壳。只对本地嵌入页面开放工坊命令。
mod locale;
use locale::tr;
mod article;
mod backups;
mod db;
mod media;
mod native;
mod order;
mod projects;
mod session;
use serde_json::{json, Value as V};
use session::Session;
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};
use tauri::{Manager, WebviewUrl, WebviewWindow as Window, WebviewWindowBuilder};
type Res<T> = Result<T, Box<dyn std::error::Error + Send + Sync>>;
type Shared = Arc<Mutex<Session>>;

fn dispatch(win: Window, state: Shared, op: String, arg: V) -> Res<V> {
    if win.label() == "article" || op.starts_with("article") {
        return article::dispatch(&win, &state, &op, arg);
    }
    // 窗口消息不得在持有 UI 线程锁期间等待数据库。
    match op.as_str() {
        "appearance" => {
            let scale = arg["zoom"].as_f64().unwrap_or(1.0).clamp(0.8, 1.45);
            win.set_zoom(scale)?;
            return Ok(V::Null);
        }
        "drag" => {
            win.start_dragging()?;
            return Ok(V::Null);
        }
        "min" => {
            win.minimize()?;
            return Ok(V::Null);
        }
        "max" => {
            if win.is_maximized()? {
                win.unmaximize()?
            } else {
                win.maximize()?
            }
            return Ok(V::Null);
        }
        "title" => {
            win.set_title(db::text(&arg)?)?;
            return Ok(V::Null);
        }
        _ => {}
    }
    let mut s = state.lock().map_err(|_| tr("locked"))?;
    #[cfg(feature = "acceptance")]
    let sandbox = s.isolated.then(|| s.home.clone());
    let d = native::Dialogs {
        window: &win,
        #[cfg(feature = "acceptance")]
        test: sandbox.as_deref(),
    };
    match op.as_str() {
        "ready" => {
            if !s.isolated {
                if s.config["bounds"]["max"] == true {
                    win.maximize()?
                }
                win.show()?;
                win.set_focus()?;
            }
            Ok(json!({"hidden":!win.is_visible()?}))
        }
        "finish" => {
            if s.failed && arg["discard"] != true && !d.confirm(tr("unsaved"), tr("discard")) {
                return Ok(json!(false));
            }
            if !s.isolated {
                let max = win.is_maximized()?;
                if !max && !win.is_minimized()? {
                    let size = win.inner_size()?.to_logical::<f64>(win.scale_factor()?);
                    let pos = win.outer_position()?;
                    s.config["bounds"] =
                        json!({"w":size.width,"h":size.height,"x":pos.x,"y":pos.y});
                }
                s.config["bounds"]["max"] = json!(max);
                let _ = s.preferences();
            }
            s.end_draft();
            drop(s);
            win.destroy()?;
            Ok(json!(true))
        }
        _ => s.handle(&d, &op, arg),
    }
}
#[tauri::command]
async fn studio(
    window: Window,
    state: tauri::State<'_, Shared>,
    op: String,
    arg: V,
) -> Result<V, String> {
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        dispatch(window, shared, op, arg).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
fn candidate(args: impl IntoIterator<Item = String>) -> Option<PathBuf> {
    args.into_iter().map(PathBuf::from).find(|path| {
        path.is_absolute()
            && path
                .extension()
                .is_some_and(|e| e.eq_ignore_ascii_case("gdesign"))
    })
}
fn external(win: &Window, file: &Path) {
    if let Ok(p) = serde_json::to_string(file) {
        let _ = win.eval(format!("window.__external?.({p})"));
    }
}
fn run() -> Res<()> {
    let isolated = std::env::args()
        .find_map(|s| s.strip_prefix("--studio-session=").map(str::to_string))
        .filter(|id| id.len() == 20 && id.bytes().all(|c| c.is_ascii_hexdigit()));
    let test = isolated.is_some();
    let home = if let Some(id) = isolated {
        std::env::temp_dir().join(format!("gds-lite-{id}"))
    } else {
        PathBuf::from(std::env::var_os("APPDATA").ok_or(tr("noHome"))?)
            .join("GameDesignStudio-Lite")
    };
    let session = Session::init(home.clone(), test, candidate(std::env::args().skip(1)))?;
    let bounds = session.config["bounds"].clone();
    let shared = Arc::new(Mutex::new(session));
    let mut app = tauri::Builder::default();
    if !test {
        app = app.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.unminimize();
                let _ = win.set_focus();
                if let Some(file) = candidate(argv) {
                    external(&win, &file)
                }
            }
        }));
    }
    app.manage(shared.clone()).invoke_handler(tauri::generate_handler![studio])
 .setup(move|app|{
   let w=bounds["w"].as_f64().unwrap_or(1440.0).clamp(920.,7680.);
   let h=bounds["h"].as_f64().unwrap_or(920.0).clamp(580.,4320.);
   let mut builder=WebviewWindowBuilder::new(app,"main",WebviewUrl::App("index.html".into()))
     .title(tr("app")).visible(false).focused(false).decorations(false).shadow(true)
     .inner_size(w,h).min_inner_size(920.,580.).center().data_directory(home.join("WebView2"))
     .on_navigation(|url|url.host_str()==Some("tauri.localhost")&&matches!(url.scheme(),"http"|"https")&&matches!(url.path(),"/"|"/index.html"));
   if !test{builder=builder.prevent_overflow();}
   let win=builder.build()?;
   if !test{
    if let (Some(x),Some(y))=(bounds["x"].as_i64(),bounds["y"].as_i64()){
     if win.available_monitors()?.iter().any(|m|{
      let a=m.work_area();
      x>=a.position.x as i64-10&&y>=a.position.y as i64-10&&x+500<(a.position.x as i64+a.size.width as i64)&&y+240<(a.position.y as i64+a.size.height as i64)
     }){let _=win.set_position(tauri::PhysicalPosition::new(x as i32,y as i32));}
    }
   }
   let handle=win.clone();
   win.on_window_event(move|event|match event{
    tauri::WindowEvent::CloseRequested{api,..}=>{
     if handle.eval("if(window.__finish){window.__finish()}else{window.__TAURI_INTERNALS__.invoke('studio',{op:'finish',arg:null})}").is_ok(){api.prevent_close();}
    }
    tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop{paths,position})=>{
     if let Some(path)=paths.first(){
      if path.extension().is_some_and(|e|e.eq_ignore_ascii_case("gdesign")){external(&handle,path);}
      else if let Ok(mut s)=shared.try_lock(){s.dropped=Some(path.clone());drop(s);let _=handle.eval(format!("window.__fileDrop?.({},{})",position.x,position.y));}
     }
    }
    _=>{}
   });
   Ok(())
 }).run(tauri::generate_context!())?;
    Ok(())
}
fn main() {
    if let Err(e) = run() {
        if std::env::args().any(|s| s.starts_with("--studio-session=")) {
            eprintln!("{e}");
        } else {
            rfd::MessageDialog::new()
                .set_title(tr("startError"))
                .set_description(e.to_string())
                .set_level(rfd::MessageLevel::Error)
                .show();
        }
        std::process::exit(1)
    }
}
