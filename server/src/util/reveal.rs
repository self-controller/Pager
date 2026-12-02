//! Show a file or folder in the system file manager (Finder, Explorer, or whatever `xdg-open` picks).

use std::path::Path;
use std::process::{Command, Stdio};

/// A folder opens in its own window; a file opens its folder with the file selected (where the
/// platform can select one). The command is detached, so the server never waits on it.
pub fn reveal(path: &Path) -> std::io::Result<()> {
    let is_dir = path.is_dir();
    let mut cmd = if cfg!(target_os = "macos") {
        let mut c = Command::new("open");
        if !is_dir {
            c.arg("-R");
        }
        c.arg(path);
        c
    } else if cfg!(windows) {
        let mut c = Command::new("explorer");
        if is_dir {
            c.arg(path);
        } else {
            let mut arg = std::ffi::OsString::from("/select,");
            arg.push(path);
            c.arg(arg);
        }
        c
    } else {
        let mut c = Command::new("xdg-open");
        c.arg(if is_dir { path } else { path.parent().unwrap_or(path) });
        c
    };
    cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
    }
    cmd.spawn().map(|_| ())
}
