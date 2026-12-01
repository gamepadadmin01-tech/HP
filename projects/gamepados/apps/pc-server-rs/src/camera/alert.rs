//! The motion alert (Pro, owner 2026-12-01): a Windows notification with its sound, from OSapp Server's own
//! notification-area icon. No servers, no email, nothing leaves the PC.
//!
//! Windows shows it like any app's notification (and keeps it in the notification centre). If the user has
//! "Do not disturb" on, Windows holds it back silently — that is the user's own choice and we leave it alone; the
//! window still shows the motion time.

use std::sync::Mutex;
use std::sync::atomic::{AtomicIsize, Ordering};

use windows::Win32::Foundation::HWND;
use windows::Win32::UI::Shell::{
    NIF_ICON, NIF_INFO, NIF_TIP, NIIF_USER, NIIF_WARNING, NIM_ADD, NIM_DELETE, NIM_MODIFY, NOTIFYICONDATAW, Shell_NotifyIconW,
};
use windows::Win32::UI::WindowsAndMessaging::{HICON, IDI_APPLICATION, LoadIconW};

#[link(name = "user32")]
unsafe extern "system" {
    /// Windows' "exclamation" sound (used when the notification can't be shown).
    fn MessageBeep(kind: u32) -> i32;
}
const MB_ICONEXCLAMATION: u32 = 0x30;
use windows::core::PCWSTR;

/// The server window (set by ui.rs once it exists): the notification icon belongs to it.
static HWND_VAL: AtomicIsize = AtomicIsize::new(0);
static ADDED: Mutex<bool> = Mutex::new(false);
const ICON_ID: u32 = 0xCA05;

pub fn set_window(hwnd: isize) {
    HWND_VAL.store(hwnd, Ordering::Relaxed);
}

fn copy(dst: &mut [u16], s: &str) {
    let w: Vec<u16> = s.encode_utf16().take(dst.len() - 1).collect();
    dst[..w.len()].copy_from_slice(&w);
    dst[w.len()] = 0;
}

fn app_icon() -> HICON {
    unsafe {
        let module = windows::Win32::System::LibraryLoader::GetModuleHandleW(None).ok();
        // The exe's own icon (build.rs embeds it as resource 1), else Windows' plain application icon.
        module.and_then(|m| LoadIconW(Some(m.into()), PCWSTR(std::ptr::without_provenance(1))).ok())
            .or_else(|| LoadIconW(None, IDI_APPLICATION).ok())
            .unwrap_or_default()
    }
}

fn data() -> Option<NOTIFYICONDATAW> {
    let h = HWND_VAL.load(Ordering::Relaxed);
    if h == 0 { return None; }
    let mut d = NOTIFYICONDATAW { cbSize: std::mem::size_of::<NOTIFYICONDATAW>() as u32, hWnd: HWND(h as *mut _), uID: ICON_ID, ..Default::default() };
    d.hIcon = app_icon();
    copy(&mut d.szTip, "OSapp Server · CamOS motion alerts");
    Some(d)
}

/// "Motion seen" notification + sound.
pub fn motion() {
    let device = super::stream::status().device;
    let who = if device.is_empty() { "your phone camera".to_string() } else { device };
    let Some(mut d) = data() else {
        unsafe { let _ = MessageBeep(MB_ICONEXCLAMATION); }
        return;
    };
    unsafe {
        let mut added = ADDED.lock().unwrap_or_else(|e| e.into_inner());
        if !*added {
            d.uFlags = NIF_ICON | NIF_TIP;
            *added = Shell_NotifyIconW(NIM_ADD, &d).as_bool();
        }
        d.uFlags = NIF_ICON | NIF_TIP | NIF_INFO;
        copy(&mut d.szInfoTitle, "Motion seen by CamOS");
        copy(&mut d.szInfo, &format!("Something moved in front of {who}. Open OSapp Server to look."));
        d.dwInfoFlags = NIIF_WARNING | NIIF_USER;
        if !*added || !Shell_NotifyIconW(NIM_MODIFY, &d).as_bool() {
            let _ = MessageBeep(MB_ICONEXCLAMATION);
        }
    }
}

/// Take the icon away (motion alerts off, or the server closing).
pub fn remove() {
    let mut added = ADDED.lock().unwrap_or_else(|e| e.into_inner());
    if !*added { return; }
    if let Some(d) = data() { unsafe { let _ = Shell_NotifyIconW(NIM_DELETE, &d); } }
    *added = false;
}
