//! Windows-only normal window placement, based on SERVERBOX fitWindow.
//! Work areas use physical desktop coordinates; dimensions are stored in DIPs
//! to avoid growing/shrinking the window when moving between different DPI monitors.
use serde::{Deserialize, Serialize};
use std::{fs, path::{Path, PathBuf}, sync::Mutex};
use tauri::{App, Manager, PhysicalPosition, PhysicalSize, WebviewWindow, WindowEvent};

const DEFAULT_WIDTH: f64 = 1200.0;
const DEFAULT_HEIGHT: f64 = 760.0;
const MIN_WIDTH: f64 = 375.0; // Preserve MONEYBOX's existing narrow-window layout.
const MIN_HEIGHT: f64 = 520.0;
const MAX_WIDTH: f64 = 1600.0;
const MAX_HEIGHT: f64 = 1100.0;
const MARGIN: f64 = 24.0;

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
struct Saved {
    x: i32,
    y: i32,
    width: f64,
    height: f64,
    scale: f64,
}

impl Saved {
    fn valid(self) -> bool {
        self.width.is_finite() && self.height.is_finite() && self.scale.is_finite()
            && self.width > 0.0 && self.height > 0.0 && (0.5..=8.0).contains(&self.scale)
    }
    fn center(self) -> (f64, f64) {
        (self.x as f64 + self.width * self.scale / 2.0,
         self.y as f64 + self.height * self.scale / 2.0)
    }
}

#[derive(Clone, Copy)]
struct Area { x: i32, y: i32, width: u32, height: u32, scale: f64 }
impl Area {
    fn contains(self, x: f64, y: f64) -> bool {
        x >= self.x as f64 && x < self.x as f64 + self.width as f64
            && y >= self.y as f64 && y < self.y as f64 + self.height as f64
    }
}

#[derive(Debug, PartialEq)]
struct Bounds { x: i32, y: i32, width: u32, height: u32 }

fn fit(area: Area, saved: Option<Saved>) -> Bounds {
    let saved = saved.filter(|s| s.valid());
    let scale = area.scale.max(0.5);
    let max_w = (area.width as f64 - MARGIN * scale).max(1.0);
    let max_h = (area.height as f64 - MARGIN * scale).max(1.0);
    let width = (saved.map_or(DEFAULT_WIDTH, |s| s.width.clamp(MIN_WIDTH, MAX_WIDTH)) * scale)
        .min(max_w).round().max(1.0) as u32;
    let height = (saved.map_or(DEFAULT_HEIGHT, |s| s.height.clamp(MIN_HEIGHT, MAX_HEIGHT)) * scale)
        .min(max_h).round().max(1.0) as u32;
    let left = area.x as f64;
    let top = area.y as f64;
    let spare_w = area.width.saturating_sub(width) as f64;
    let spare_h = area.height.saturating_sub(height) as f64;
    let x = saved.map_or(left + spare_w / 2.0, |s| s.x as f64)
        .clamp(left, left + spare_w).round() as i32;
    let y = saved.map_or(top + spare_h / 2.0, |s| s.y as f64)
        .clamp(top, top + spare_h).round() as i32;
    Bounds { x, y, width, height }
}

fn monitor_area(m: &tauri::window::Monitor) -> Area {
    let work = m.work_area();
    Area { x: work.position.x, y: work.position.y, width: work.size.width,
        height: work.size.height, scale: m.scale_factor() }
}

fn load(path: &Path) -> Option<Saved> {
    let bytes = fs::read(path).ok()?;
    let saved: Saved = serde_json::from_slice(&bytes).ok()?;
    saved.valid().then_some(saved)
}

fn save(path: &Path, saved: Saved) {
    if let Some(parent) = path.parent() {
        if fs::create_dir_all(parent).is_err() { return; }
    }
    if let Ok(bytes) = serde_json::to_vec(&saved) {
        // This file contains only window geometry; a damaged file is ignored.
        let _ = fs::write(path, bytes);
    }
}

fn snapshot(window: &WebviewWindow) -> Option<Saved> {
    if window.is_maximized().ok()? || window.is_minimized().ok()? || window.is_fullscreen().ok()? {
        return None;
    }
    let pos = window.outer_position().ok()?;
    let size = window.outer_size().ok()?;
    let scale = window.scale_factor().ok()?;
    let saved = Saved { x: pos.x, y: pos.y, width: size.width as f64 / scale,
        height: size.height as f64 / scale, scale };
    saved.valid().then_some(saved)
}

fn apply(window: &WebviewWindow, area: Area, saved: Option<Saved>) -> tauri::Result<()> {
    let bounds = fit(area, saved);
    // Tauri setters size the client area, while fit() limits the complete frame.
    // Account for the initial native title bar; custom chrome is enabled by the UI.
    let outer = window.outer_size()?;
    let inner = window.inner_size()?;
    let ratio = area.scale / window.scale_factor()?.max(0.5);
    let frame_w = (outer.width.saturating_sub(inner.width) as f64 * ratio).ceil() as u32;
    let frame_h = (outer.height.saturating_sub(inner.height) as f64 * ratio).ceil() as u32;
    let w = bounds.width.saturating_sub(frame_w).max(1);
    let h = bounds.height.saturating_sub(frame_h).max(1);
    let min_w = ((MIN_WIDTH * area.scale).round() as u32).min(w);
    let min_h = ((MIN_HEIGHT * area.scale).round() as u32).min(h);
    window.set_min_size(Some(PhysicalSize::new(min_w, min_h)))?;
    window.set_position(PhysicalPosition::new(bounds.x, bounds.y))?;
    window.set_size(PhysicalSize::new(w, h))?;
    Ok(())
}

pub(crate) fn restore_and_track(app: &App, window: &WebviewWindow) {
    let path: Option<PathBuf> = app.path().app_local_data_dir().ok()
        .map(|p| p.join("window-geometry-v1.json"));
    let saved = path.as_deref().and_then(load);
    let area = saved.and_then(|s| {
        let (x, y) = s.center();
        window.available_monitors().ok()?.iter().map(monitor_area).find(|a| a.contains(x, y))
    }).or_else(|| window.primary_monitor().ok().flatten().as_ref().map(monitor_area))
      .or_else(|| window.current_monitor().ok().flatten().as_ref().map(monitor_area));
    if let Some(area) = area {
        if let Err(e) = apply(window, area, saved) {
            eprintln!("Window placement unavailable: {e}");
        }
    }
    // Never block application startup if monitor information or preferences fail.
    if let Some(path) = path {
        let host = window.clone();
        let last = Mutex::new(snapshot(window).or(saved));
        window.on_window_event(move |event| {
            match event {
                WindowEvent::Moved(_) | WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. } => {
                    if let Some(normal) = snapshot(&host) {
                        if let Ok(mut last) = last.lock() { *last = Some(normal); }
                    }
                }
                WindowEvent::CloseRequested { .. } => {
                    // Preserve the last normal bounds if closed while maximized/minimized.
                    let normal = snapshot(&host).or_else(|| last.lock().ok().and_then(|s| *s));
                    if let Some(normal) = normal { save(&path, normal); }
                }
                _ => {}
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn first_launch_fits_above_taskbar() {
        let area = Area { x: 0, y: 0, width: 1366, height: 728, scale: 1.0 };
        assert_eq!(fit(area, None), Bounds { x: 83, y: 12, width: 1200, height: 704 });
    }
    #[test]
    fn roomy_monitor_uses_serverbox_default() {
        let area = Area { x: 0, y: 0, width: 1920, height: 1040, scale: 1.0 };
        assert_eq!(fit(area, None), Bounds { x: 360, y: 140, width: 1200, height: 760 });
    }
    #[test]
    fn dpi_and_removed_monitor_do_not_push_window_offscreen() {
        let area = Area { x: -1280, y: 40, width: 1280, height: 680, scale: 1.25 };
        let old = Saved { x: 2500, y: -500, width: 1600.0, height: 1100.0, scale: 1.0 };
        let b = fit(area, Some(old));
        assert!(b.x >= area.x && b.y >= area.y);
        assert!(b.x as i64 + b.width as i64 <= area.x as i64 + area.width as i64);
        assert!(b.y as i64 + b.height as i64 <= area.y as i64 + area.height as i64);
        assert_eq!(b.height, 650);
    }
    #[test]
    fn remembers_normal_size_and_position() {
        let area = Area { x: 0, y: 0, width: 1920, height: 1040, scale: 1.0 };
        let old = Saved { x: 100, y: 50, width: 900.0, height: 580.0, scale: 1.0 };
        assert_eq!(fit(area, Some(old)), Bounds { x: 100, y: 50, width: 900, height: 580 });
    }
    #[test]
    fn tiny_work_area_overrides_minimum() {
        let area = Area { x: 10, y: 20, width: 320, height: 400, scale: 1.0 };
        let b = fit(area, None);
        assert_eq!((b.width,b.height), (296,376));
    }
}
