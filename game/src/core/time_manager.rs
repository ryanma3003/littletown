//! Fixed-timestep accumulator. Simulation always advances in `STEP` increments,
//! independent of display refresh rate; rendering interpolates with `alpha()`.

pub const STEP: f32 = 1.0 / 60.0;
/// Longest frame we simulate in one go; longer gaps (tab switch, debugger) are dropped
/// so the world never "fast-forwards".
const MAX_FRAME: f32 = 0.25;

// Independent of the day length. A sleep transition only resets the day clock.
const CLEAR_TICKS: u32 = 4 * 60 * 60;
pub const WEATHER_TICKS: u32 = CLEAR_TICKS + 150 * 60;

#[derive(Debug, Default)]
pub struct TimeManager {
    acc: f32,
    /// Total simulated seconds.
    pub sim_time: f64,
    pub ticks: u64,
    /// Fraction of the current day, starting at morning.
    pub day_phase: f64,
    pub weather_tick: u32,
}

impl TimeManager {
    pub fn raining(&self, mode: crate::persistence::settings::Weather) -> bool {
        use crate::persistence::settings::Weather;
        match mode {
            Weather::Auto => self.weather_tick >= CLEAR_TICKS,
            Weather::Rain => true,
            Weather::Clear => false,
        }
    }

    /// Add real elapsed time; returns how many fixed steps to run now.
    pub fn advance(&mut self, dt_seconds: f32) -> u32 {
        let dt = if dt_seconds.is_finite() { dt_seconds.clamp(0.0, MAX_FRAME) } else { 0.0 };
        self.acc += dt;
        let mut n = 0;
        while self.acc >= STEP {
            self.acc -= STEP;
            n += 1;
        }
        n
    }

    pub fn on_step(&mut self) {
        self.sim_time += STEP as f64;
        self.ticks += 1;
    }

    /// Fraction of a step left in the accumulator, used to interpolate rendering.
    pub fn alpha(&self) -> f32 {
        (self.acc / STEP).clamp(0.0, 1.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fixed_steps_independent_of_frame_rate() {
        let mut a = TimeManager::default();
        let mut b = TimeManager::default();
        let mut sa = 0;
        let mut sb = 0;
        for _ in 0..60 {
            sa += a.advance(1.0 / 60.0);
        }
        for _ in 0..144 {
            sb += b.advance(1.0 / 144.0);
        }
        assert!((sa as i32 - 60).abs() <= 1);
        assert!((sb as i32 - 60).abs() <= 1);
    }

    #[test]
    fn huge_gaps_are_clamped() {
        let mut t = TimeManager::default();
        assert_eq!(t.advance(10.0), 15);
        assert_eq!(t.advance(f32::NAN), 0);
    }
}
