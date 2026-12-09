//! Player/parent settings with validation and safe defaults. Stored inside the save.

use crate::education::difficulty::Level;
use std::fmt::Write;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Movement {
    /// Tap where to go (default: easiest for 3-year-olds).
    Tap,
    /// On-screen joystick shown as well as tap-to-move.
    Joystick,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Quality {
    Auto,
    High,
    Low,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Weather {
    #[default]
    Auto,
    Clear,
    Rain,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Settings {
    /// BCP-47 primary language code (`en`, `id`, …).
    pub lang: String,
    pub master: u8,
    pub music: u8,
    pub sfx: u8,
    pub voice: u8,
    pub ambient: u8,
    pub npc_voice: u8,
    pub narrator: u8,
    pub animals: u8,
    pub steps: u8,
    pub interaction: u8,
    pub ui: u8,
    pub muted: bool,
    pub movement: Movement,
    pub quality: Quality,
    pub reduce_motion: bool,
    /// Spoken instructions (speech synthesis / voice clips).
    pub narration: bool,
    pub large_text: bool,
    pub difficulty: Level,
    pub day_minutes: u8,
    pub weather: Weather,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            lang: "en".into(),
            master: 80,
            music: 50,
            sfx: 80,
            voice: 90,
            ambient: 80,
            npc_voice: 100,
            narrator: 100,
            animals: 100,
            steps: 100,
            interaction: 100,
            ui: 100,
            muted: false,
            movement: Movement::Tap,
            quality: Quality::Auto,
            reduce_motion: false,
            narration: true,
            large_text: false,
            difficulty: Level::Little,
            day_minutes: 30,
            weather: Weather::Auto,
        }
    }
}

fn parse_bool(v: &str) -> Option<bool> {
    match v {
        "1" | "true" | "on" => Some(true),
        "0" | "false" | "off" => Some(false),
        _ => None,
    }
}

fn parse_volume(v: &str) -> Option<u8> {
    v.parse::<i32>().ok().map(|x| x.clamp(0, 100) as u8)
}

fn valid_lang(v: &str) -> bool {
    let n = v.len();
    (2..=3).contains(&n) && v.bytes().all(|b| b.is_ascii_lowercase())
}

impl Settings {
    /// Apply one `key value` pair. Invalid input leaves the setting unchanged.
    pub fn set(&mut self, key: &str, value: &str) -> bool {
        match key {
            "lang" if valid_lang(value) => self.lang = value.to_string(),
            "master" => self.master = match parse_volume(value) { Some(v) => v, None => return false },
            "music" => self.music = match parse_volume(value) { Some(v) => v, None => return false },
            "sfx" => self.sfx = match parse_volume(value) { Some(v) => v, None => return false },
            "voice" => self.voice = match parse_volume(value) { Some(v) => v, None => return false },
            "ambient" => self.ambient = match parse_volume(value) { Some(v) => v, None => return false },
            "npc_voice" => self.npc_voice = match parse_volume(value) { Some(v) => v, None => return false },
            "narrator" => self.narrator = match parse_volume(value) { Some(v) => v, None => return false },
            "animals" => self.animals = match parse_volume(value) { Some(v) => v, None => return false },
            "steps" => self.steps = match parse_volume(value) { Some(v) => v, None => return false },
            "interaction" => self.interaction = match parse_volume(value) { Some(v) => v, None => return false },
            "ui" => self.ui = match parse_volume(value) { Some(v) => v, None => return false },
            "muted" => self.muted = match parse_bool(value) { Some(v) => v, None => return false },
            "reduce_motion" => self.reduce_motion = match parse_bool(value) { Some(v) => v, None => return false },
            "narration" => self.narration = match parse_bool(value) { Some(v) => v, None => return false },
            "large_text" => self.large_text = match parse_bool(value) { Some(v) => v, None => return false },
            "movement" => {
                self.movement = match value {
                    "tap" => Movement::Tap,
                    "joystick" => Movement::Joystick,
                    _ => return false,
                }
            }
            "quality" => {
                self.quality = match value {
                    "auto" => Quality::Auto,
                    "high" => Quality::High,
                    "low" => Quality::Low,
                    _ => return false,
                }
            }
            "weather" => {
                self.weather = match value {
                    "auto" => Weather::Auto,
                    "clear" => Weather::Clear,
                    "rain" => Weather::Rain,
                    _ => return false,
                };
            }
            "day_minutes" => match value.parse::<u8>() {
                Ok(minutes @ 1..=120) => self.day_minutes = minutes,
                _ => return false,
            },
            "difficulty" => {
                self.difficulty = match value.parse::<u8>().ok().and_then(Level::from_u8) {
                    Some(l) => l,
                    None => return false,
                }
            }
            _ => return false,
        }
        true
    }

    pub fn describe(&self, out: &mut String) {
        let _ = writeln!(out, "day_minutes {}", self.day_minutes);
        let weather = match self.weather {
            Weather::Auto => "auto",
            Weather::Clear => "clear",
            Weather::Rain => "rain",
        };
        let _ = writeln!(out, "weather {weather}");
        let b = |v: bool| if v { 1 } else { 0 };
        let _ = writeln!(out, "lang {}", self.lang);
        let _ = writeln!(out, "master {}", self.master);
        let _ = writeln!(out, "music {}", self.music);
        let _ = writeln!(out, "sfx {}", self.sfx);
        let _ = writeln!(out, "voice {}", self.voice);
        let _ = writeln!(out, "ambient {}", self.ambient);
        let _ = writeln!(out, "npc_voice {}", self.npc_voice);
        let _ = writeln!(out, "narrator {}", self.narrator);
        let _ = writeln!(out, "animals {}", self.animals);
        let _ = writeln!(out, "steps {}", self.steps);
        let _ = writeln!(out, "interaction {}", self.interaction);
        let _ = writeln!(out, "ui {}", self.ui);
        let _ = writeln!(out, "muted {}", b(self.muted));
        let _ = writeln!(
            out,
            "movement {}",
            match self.movement {
                Movement::Tap => "tap",
                Movement::Joystick => "joystick",
            }
        );
        let _ = writeln!(
            out,
            "quality {}",
            match self.quality {
                Quality::Auto => "auto",
                Quality::High => "high",
                Quality::Low => "low",
            }
        );
        let _ = writeln!(out, "reduce_motion {}", b(self.reduce_motion));
        let _ = writeln!(out, "narration {}", b(self.narration));
        let _ = writeln!(out, "large_text {}", b(self.large_text));
        let _ = writeln!(out, "difficulty {}", self.difficulty as u8);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_and_clamps() {
        let mut s = Settings::default();
        assert!(s.set("music", "150"));
        assert_eq!(s.music, 100);
        assert!(!s.set("music", "loud"));
        assert!(!s.set("lang", "EN"));
        assert!(!s.set("lang", "../../x"));
        assert!(s.set("lang", "id"));
        assert!(!s.set("difficulty", "9"));
        assert!(s.set("difficulty", "3"));
        assert!(!s.set("unknown", "1"));
    }

    #[test]
    fn describe_round_trips() {
        let mut s = Settings::default();
        s.set("lang", "id");
        s.set("movement", "joystick");
        s.set("muted", "1");
        let mut text = String::new();
        s.describe(&mut text);
        let mut t = Settings::default();
        for l in text.lines() {
            let (k, v) = l.split_once(' ').unwrap();
            assert!(t.set(k, v), "{l}");
        }
        assert_eq!(s, t);
    }
}
