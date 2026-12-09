//! Versioned, checksummed save format.
//!
//! ```text
//! LTSAVE <version>
//! sum <fnv1a-32 of the body, hex>
//! <body: one record per line>
//! ```
//! Records reference content by string id (`unlock clothing crown_flower`), never by index,
//! so data files can grow between releases without breaking old saves. Unknown records are
//! ignored, invalid values are dropped and the game falls back to safe defaults.
//! JS keeps the previous good save as a backup and tries it if the primary fails.

use crate::activities::farming::{Adventure, Farm, Plot};
use crate::education::progression::{Progress, RewardKind};
use crate::persistence::settings::Settings;
use std::collections::BTreeMap;
use std::fmt::Write;

pub const MAGIC: &str = "LTSAVE";
pub const VERSION: u32 = 2;
/// Saves are a few KB; anything huge is certainly not ours.
pub const MAX_LEN: usize = 256 * 1024;

#[derive(Debug, PartialEq)]
pub enum SaveError {
    Empty,
    TooLarge,
    BadMagic,
    UnsupportedVersion(u32),
    Checksum,
}

impl SaveError {
    pub fn name(&self) -> &'static str {
        match self {
            SaveError::Empty => "empty",
            SaveError::TooLarge => "too_large",
            SaveError::BadMagic => "bad_magic",
            SaveError::UnsupportedVersion(_) => "unsupported_version",
            SaveError::Checksum => "checksum",
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct SaveData {
    /// (slot, item id)
    pub outfit: Vec<(String, String)>,
    pub progress: Progress,
    pub settings: Settings,
    pub day_millionths: u32,
    pub weather_tick: u32,
    pub farm: Farm,
    pub loose_held: Option<&'static str>,
    pub farm_held: Option<bool>,
    pub farm_surfaces: BTreeMap<String, bool>,
}

pub fn fnv1a(bytes: &[u8]) -> u32 {
    let mut h: u32 = 0x811c_9dc5;
    for &b in bytes {
        h ^= b as u32;
        h = h.wrapping_mul(0x0100_0193);
    }
    h
}

pub fn write(data: &SaveData, out: &mut String) {
    let mut body = String::with_capacity(1024);
    let _ = writeln!(body, "day_clock {}", data.day_millionths);
    let _ = writeln!(body, "weather_tick {}", data.weather_tick);
    for (slot, id) in &data.outfit {
        let _ = writeln!(body, "outfit {slot} {id}");
    }
    for (name, v) in &data.progress.counters {
        let _ = writeln!(body, "counter {name} {v}");
    }
    for kind in RewardKind::ALL {
        for id in &data.progress.unlocked[kind as usize] {
            let _ = writeln!(body, "unlock {} {}", kind.name(), id);
        }
    }
    for id in &data.progress.found {
        let _ = writeln!(body, "found {id}");
    }
    for id in &data.progress.met {
        let _ = writeln!(body, "met {id}");
    }
    for (id, plot) in &data.farm.plots {
        let _ = writeln!(body, "farm_plot {id} {}", plot.name());
    }
    let _ = writeln!(body, "farm_basket {}", data.farm.basket);
    let _ = writeln!(body, "farm_adventure {}", data.farm.adventure.name());
    if let Some(crop) = data.loose_held { let _ = writeln!(body, "produce_hand {crop}"); }
    if let Some(basketed) = data.farm_held {
        let _ = writeln!(body, "farm_hand {}", u8::from(basketed));
    }
    for (id, basketed) in &data.farm_surfaces {
        let _ = writeln!(body, "farm_surface {id} {}", u8::from(*basketed));
    }
    let mut s = String::new();
    data.settings.describe(&mut s);
    for l in s.lines() {
        let _ = writeln!(body, "setting {l}");
    }
    out.clear();
    let _ = writeln!(out, "{MAGIC} {VERSION}");
    let _ = writeln!(out, "sum {:08x}", fnv1a(body.as_bytes()));
    out.push_str(&body);
}

/// Ids are plain tokens; anything else is dropped as corrupt.
fn token_ok(s: &str) -> bool {
    !s.is_empty() && s.len() <= 48 && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

pub fn read(text: &str) -> Result<SaveData, SaveError> {
    if text.trim().is_empty() {
        return Err(SaveError::Empty);
    }
    if text.len() > MAX_LEN {
        return Err(SaveError::TooLarge);
    }
    let mut parts = text.splitn(3, '\n');
    let header = parts.next().unwrap_or("");
    let sum_line = parts.next().unwrap_or("");
    let body = parts.next().unwrap_or("");
    let version = match header.trim().split_once(' ') {
        Some((MAGIC, v)) => v.trim().parse::<u32>().map_err(|_| SaveError::BadMagic)?,
        _ => return Err(SaveError::BadMagic),
    };
    if version == 0 || version > VERSION {
        return Err(SaveError::UnsupportedVersion(version));
    }
    let sum = sum_line.trim().strip_prefix("sum ").and_then(|h| u32::from_str_radix(h.trim(), 16).ok());
    if sum != Some(fnv1a(body.as_bytes())) {
        return Err(SaveError::Checksum);
    }
    let body = migrate(version, body);

    let mut d = SaveData::default();
    let mut has_ambient = false;
    for line in body.lines() {
        let mut t = line.split_whitespace();
        let (Some(verb), Some(a)) = (t.next(), t.next()) else { continue };
        let b = t.next();
        match (verb, b) {
            ("weather_tick", None) => {
                if let Ok(tick) = a.parse::<u32>() {
                    if tick < crate::core::time_manager::WEATHER_TICKS { d.weather_tick = tick; }
                }
            }
            ("day_clock", None) => {
                if let Ok(phase @ 0..=999_999) = a.parse::<u32>() { d.day_millionths = phase; }
            }
            ("outfit", Some(id)) if token_ok(a) && token_ok(id) => d.outfit.push((a.into(), id.into())),
            ("counter", Some(v)) if token_ok(a) => {
                if let Ok(v) = v.parse::<u16>() {
                    d.progress.set_value(a, v);
                }
            }
            ("unlock", Some(id)) if token_ok(id) => {
                if let Some(k) = RewardKind::parse(a) {
                    if !d.progress.has(k, id) {
                        d.progress.unlocked[k as usize].push(id.into());
                    }
                }
            }
            ("found", None) if token_ok(a) && !d.progress.found.iter().any(|f| f == a) => d.progress.found.push(a.into()),
            ("met", None) if token_ok(a) && !d.progress.met.iter().any(|f| f == a) => d.progress.met.push(a.into()),
            ("farm_plot", Some(stage)) if version >= 2 && token_ok(a) => {
                if let Some(plot) = Plot::parse(stage) { d.farm.plots.insert(a.into(), plot); }
            }
            ("farm_basket", None) if version >= 2 => {
                if let Ok(count) = a.parse() { d.farm.basket = count; }
            }
            ("farm_adventure", None) if version >= 2 => {
                d.farm.adventure = match a {
                    "active" => Adventure::Active,
                    "complete" => Adventure::Complete,
                    _ => Adventure::Optional,
                };
            }
            ("produce_hand", None) if version >= 2 => {
                d.loose_held = crate::activities::interactions::BASKET_CROPS.iter().find(|(crop, _)| *crop == a).map(|entry| entry.0);
            }
            ("farm_hand", None) if version >= 2 => d.farm_held = farm_flag(a),
            ("farm_surface", Some(flag)) if version >= 2 && token_ok(a) => {
                if let Some(basketed) = farm_flag(flag) { d.farm_surfaces.insert(a.into(), basketed); }
            }
            ("setting", Some(v)) => {
                if d.settings.set(a, v) && a == "ambient" {
                    has_ambient = true;
                }
            }
            _ => {}
        }
    }
    // Ambience used the effects volume in older saves. Preserve that balance.
    if !has_ambient {
        d.settings.ambient = d.settings.sfx;
    }
    Ok(d)
}

fn farm_flag(value: &str) -> Option<bool> {
    match value { "0" => Some(false), "1" => Some(true), _ => None }
}

/// Version 2 adds optional farm records. Version 1 progress and settings
/// already use the current syntax, so existing saves get an empty farm.
fn migrate(version: u32, body: &str) -> std::borrow::Cow<'_, str> {
    debug_assert!(version <= VERSION);
    std::borrow::Cow::Borrowed(body)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::event_system::EventQueue;

    fn sample() -> SaveData {
        let mut d = SaveData::default();
        d.outfit.push(("hat".into(), "cap_red".into()));
        d.progress.set_value("meals", 3);
        let mut ev = EventQueue::default();
        d.progress.grant(RewardKind::Sticker, "cupcake", &[], &mut ev);
        d.progress.found.push("shell".into());
        d.progress.met.push("benny".into());
        d.settings.set("lang", "id");
        d
    }

    #[test]
    fn missing_or_invalid_weather_defaults_to_an_automatic_clear_start() {
        for weather in ["", "weather_tick -1\n", "weather_tick 23400\n", "setting weather fog\n"] {
            let body = format!("counter meals 3\n{weather}");
            let text = format!("{MAGIC} {VERSION}\nsum {:08x}\n{body}", fnv1a(body.as_bytes()));
            let save = read(&text).unwrap();
            assert_eq!(save.weather_tick, 0);
            assert_eq!(save.settings.weather, crate::persistence::settings::Weather::Auto);
            assert_eq!(save.progress.value("meals"), 3);
        }
    }

    #[test]
    fn missing_or_invalid_clock_starts_in_the_morning() {
        for clock in ["", "day_clock -1\n", "day_clock 1000000\n", "day_clock nan\n"] {
            let body = format!("counter meals 3\n{clock}setting day_minutes 0\n");
            let text = format!("{MAGIC} {VERSION}\nsum {:08x}\n{body}", fnv1a(body.as_bytes()));
            let save = read(&text).unwrap();
            assert_eq!(save.day_millionths, 0);
            assert_eq!(save.settings.day_minutes, 30);
            assert_eq!(save.progress.counters, vec![("meals".into(), 3)]);
        }
    }

    #[test]
    fn legacy_saves_keep_their_ambience_level() {
        for (records, ambient) in [
            ("setting sfx 25\n", 25),
            ("setting ambient 0\nsetting sfx 25\n", 0),
            ("setting sfx 25\nsetting ambient 45\n", 45),
            ("setting sfx 25\nsetting ambient loud\n", 25),
        ] {
            let text = format!("{MAGIC} {VERSION}\nsum {:08x}\n{records}", fnv1a(records.as_bytes()));
            let save = read(&text).unwrap();
            assert_eq!(save.settings.sfx, 25);
            assert_eq!(save.settings.ambient, ambient);
            assert_eq!(save.settings.animals, 100);
        }
    }

    #[test]
    fn round_trip() {
        let d = sample();
        let mut text = String::new();
        write(&d, &mut text);
        assert_eq!(read(&text).unwrap(), d);
    }

    #[test]
    fn detects_corruption() {
        let mut text = String::new();
        write(&sample(), &mut text);
        let tampered = text.replace("meals 3", "meals 9");
        assert_eq!(read(&tampered), Err(SaveError::Checksum));
        assert_eq!(read(""), Err(SaveError::Empty));
        assert_eq!(read("hello\nworld"), Err(SaveError::BadMagic));
        assert_eq!(read(&text[..text.len() / 2]), Err(SaveError::Checksum));
        let future = text.replacen(&format!("LTSAVE {VERSION}"), "LTSAVE 99", 1);
        assert_eq!(read(&future), Err(SaveError::UnsupportedVersion(99)));
    }

    #[test]
    fn version_one_restores_legacy_crops_and_progress_into_an_empty_farm() {
        let body = "counter basket_carrot 4\ncounter help_mimi 1\nunlock recipe veggie_soup\nsetting lang id\n";
        let text = format!("LTSAVE 1\nsum {:08x}\n{body}", fnv1a(body.as_bytes()));
        let data = read(&text).unwrap();
        assert_eq!(data.farm, Farm::default());
        assert_eq!(data.farm_held, None);
        assert_eq!(data.progress.value("basket_carrot"), 4);
        assert_eq!(data.progress.value("help_mimi"), 1);
        assert!(data.progress.has(RewardKind::Recipe, "veggie_soup"));
        assert_eq!(data.settings.lang, "id");
    }

    #[test]
    fn garbage_records_are_dropped_not_fatal() {
        let body = "counter meals notanumber\nunlock sticker <script>\nunlock weird x\nfound shell\nsetting music 900\nzzz\n";
        let text = format!("{MAGIC} {VERSION}\nsum {:08x}\n{body}", fnv1a(body.as_bytes()));
        let d = read(&text).unwrap();
        assert_eq!(d.progress.value("meals"), 0);
        assert!(d.progress.unlocked.iter().all(|v| v.is_empty()));
        assert_eq!(d.progress.found, vec!["shell".to_string()]);
        assert_eq!(d.settings.music, 100);
    }
}
