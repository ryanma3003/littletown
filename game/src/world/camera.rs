//! Smooth follow camera clamped to the scene (plus the town backdrop band above row 0).

use crate::core::math::Vec2;

#[derive(Debug, Default)]
pub struct Camera {
    /// Centre of the view in world units.
    pub center: Vec2,
    pub prev: Vec2,
    /// View size in world units (from JS: canvas size / zoom).
    pub view: Vec2,
}

/// Follow stiffness (1/s). Higher = snappier.
const FOLLOW: f32 = 5.0;

impl Camera {
    fn clamp(&self, c: Vec2, bounds: Vec2, top_margin: f32) -> Vec2 {
        let half = self.view * 0.5;
        let axis = |v: f32, lo: f32, hi: f32, half: f32| {
            if hi - lo <= half * 2.0 {
                (lo + hi) * 0.5
            } else {
                v.clamp(lo + half, hi - half)
            }
        };
        Vec2::new(axis(c.x, 0.0, bounds.x, half.x), axis(c.y, -top_margin, bounds.y, half.y))
    }

    pub fn snap(&mut self, target: Vec2, bounds: Vec2, top_margin: f32) {
        self.center = self.clamp(target, bounds, top_margin);
        self.prev = self.center;
    }

    pub fn update(&mut self, target: Vec2, bounds: Vec2, top_margin: f32, dt: f32) {
        self.prev = self.center;
        let goal = self.clamp(target, bounds, top_margin);
        let k = 1.0 - (-FOLLOW * dt).exp();
        self.center = self.center.lerp(goal, k);
    }

    /// Interpolated top-left corner for rendering.
    pub fn top_left(&self, alpha: f32) -> Vec2 {
        self.prev.lerp(self.center, alpha) - self.view * 0.5
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn small_scenes_are_centred_and_large_ones_clamped() {
        let mut c = Camera { view: Vec2::new(800.0, 600.0), ..Default::default() };
        c.snap(Vec2::new(0.0, 0.0), Vec2::new(400.0, 300.0), 0.0);
        assert_eq!(c.center, Vec2::new(200.0, 150.0));
        c.snap(Vec2::new(0.0, 0.0), Vec2::new(2000.0, 2000.0), 100.0);
        assert_eq!(c.center, Vec2::new(400.0, 200.0));
    }

    #[test]
    fn follow_converges_smoothly() {
        let mut c = Camera { view: Vec2::new(100.0, 100.0), ..Default::default() };
        c.snap(Vec2::new(500.0, 500.0), Vec2::new(2000.0, 2000.0), 0.0);
        let target = Vec2::new(900.0, 500.0);
        let mut last = c.center.x;
        for _ in 0..240 {
            c.update(target, Vec2::new(2000.0, 2000.0), 0.0, 1.0 / 60.0);
            assert!(c.center.x >= last);
            last = c.center.x;
        }
        assert!((c.center.x - 900.0).abs() < 2.0);
    }
}
