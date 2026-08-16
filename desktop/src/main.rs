//! GrandFun as a macOS window.
//!
//! This is a *thin wrapper around the live deployment*, not a packaged copy of the game. It
//! embeds no HTML, no JavaScript and no bake: it opens one window on a URL and gets out of the
//! way, so the desktop app is whatever the server is serving right now and can never fall
//! behind a deploy. The only code here is the part a `<a href>` cannot do — pick the URL at
//! runtime, keep the window on it, and make the page feel like a game window rather than a tab.

use std::{env, fs, path::PathBuf};

use tauri::{utils::config::FrontendDist, Url, WebviewUrl, WebviewWindowBuilder};

/// A single optional file of `KEY=value` lines, read once at startup.
///
/// A double-clicked `.app` inherits none of a login shell's environment, so an env var alone
/// would only ever work when the app is launched from a terminal — which is the one case that
/// does not need a desktop app. The dotfile is what makes "set it once and forget it" true.
const SETTINGS_FILE: &str = ".grandfun.env";

/// Name of the cookie `server/src/gate.ts` accepts in place of HTTP Basic credentials.
const GATE_COOKIE: &str = "grandfun_gate";

fn settings_file() -> String {
    env::var("HOME")
        .ok()
        .map(|home| PathBuf::from(home).join(SETTINGS_FILE))
        .and_then(|path| fs::read_to_string(path).ok())
        .unwrap_or_default()
}

/// The environment wins over the file, so a one-off `GRANDFUN_URL=… open …` can point the app at
/// a staging deploy without editing anything.
fn setting(file: &str, name: &str) -> Option<String> {
    if let Ok(value) = env::var(name) {
        let value = value.trim();
        if !value.is_empty() {
            return Some(value.to_string());
        }
    }
    for line in file.lines() {
        let line = line.trim();
        if line.starts_with('#') {
            continue;
        }
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        if key.trim() != name {
            continue;
        }
        let value = value.trim().trim_matches('"');
        if !value.is_empty() {
            return Some(value.to_string());
        }
    }
    None
}

/// The script every page in this window gets, before its own scripts run.
///
/// Two jobs, both of them "make a browser behave like a game window", and neither of them a
/// reason for the page to know it is inside Tauri — nothing here touches IPC.
fn initialization_script(password: Option<&str>) -> String {
    let mut script = String::from(
        r#"(function () {
  document.addEventListener('contextmenu', function (event) { event.preventDefault(); });
  var style = document.createElement('style');
  style.textContent =
    ':root{-webkit-user-select:none;user-select:none;}' +
    'input,textarea,[contenteditable]{-webkit-user-select:text;user-select:text;}';
  (document.head || document.documentElement).appendChild(style);
"#,
    );

    // Why a cookie rather than the webview's own auth prompt: WKWebView has no navigation
    // delegate here, so a 401 renders as a "This build is not public yet." page and never asks
    // for anything. `server/src/gate.ts` accepts a cookie *or* Basic, precisely because the
    // relay's WebSocket upgrade at `/ws` cannot be given an Authorization header from a page.
    // Setting the cookie satisfies both the page load and the socket in one move.
    //
    // This runs at most twice: the guard is the cookie itself, so a wrong password reloads once
    // and then stops on the rejection page rather than looping.
    if let Some(password) = password {
        let cookie = GATE_COOKIE;
        let literal = serde_json::to_string(password).expect("a string always serialises");
        script.push_str(&format!(
            r#"  var gated = document.cookie.split('; ').some(function (c) {{
    return c.indexOf('{cookie}=') === 0;
  }});
  if (!gated) {{
    document.cookie = '{cookie}=' + encodeURIComponent({literal}) +
      '; path=/; max-age=2592000; samesite=lax';
    location.reload();
  }}
"#
        ));
    }

    script.push_str("})();\n");
    script
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let file = settings_file();

            // The default lives in `tauri.conf.json`'s `build.frontendDist`, so there is exactly
            // one URL written down in this repository and it is not in a Rust constant.
            let url: Url = match setting(&file, "GRANDFUN_URL") {
                Some(configured) => configured.parse()?,
                None => match &app.config().build.frontend_dist {
                    Some(FrontendDist::Url(url)) => url.clone(),
                    _ => return Err("tauri.conf.json build.frontendDist must be a URL".into()),
                },
            };

            let mut window = app
                .config()
                .app
                .windows
                .first()
                .cloned()
                .ok_or("tauri.conf.json app.windows must define the main window")?;
            window.url = WebviewUrl::External(url.clone());

            // Confine the window to the origin it launched on. A wrapper that will follow any
            // link the remote page hands it is a browser without an address bar, which is worse
            // than a browser: there is nothing on screen to tell the player where they are.
            let origin = url.host_str().unwrap_or_default().to_string();

            WebviewWindowBuilder::from_config(app, &window)?
                .initialization_script(initialization_script(
                    setting(&file, "GRANDFUN_PASSWORD").as_deref(),
                ))
                .on_navigation(move |target| target.host_str() == Some(origin.as_str()))
                .build()?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("GrandFun failed to start");
}
