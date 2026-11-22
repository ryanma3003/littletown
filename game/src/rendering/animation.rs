//! Lightweight visual animation owned by the simulation: particle effects (hearts,
//! sparkles, notes) in a fixed-size pool, and frame selection for animated props.

use crate::core::math::Vec2;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum EffectKind {
    Heart = 0,
    Sparkle = 1,
    Note = 2,
    Star = 3,
    Crumb = 4,
    Bubble = 5,
}

#[derive(Clone, Copy, Debug)]
pub struct Effect {
    pub kind: EffectKind,
    pub pos: Vec2,
    pub vel: Vec2,
    pub age: f32,
    pub life: f32,
}

/// Fixed pool: when full, the oldest effect is replaced (never allocates during play).
pub const MAX_EFFECTS: usize = 48;

#[derive(Debug)]
pub struct Effects {
    pub list: Vec<Effect>,
    /// Halved when the low graphics mode is on.
    pub budget: usize,
}

impl Default for Effects {
    fn default() -> Self {
        Effects { list: Vec::with_capacity(MAX_EFFECTS), budget: MAX_EFFECTS }
    }
}

impl Effects {
    pub fn spawn(&mut self, kind: EffectKind, pos: Vec2, vel: Vec2, life: f32) {
        let e = Effect { kind, pos, vel, age: 0.0, life };
        if self.list.len() < self.budget.min(MAX_EFFECTS) {
            self.list.push(e);
        } else if let Some(oldest) = self
            .list
            .iter_mut()
            .max_by(|a, b| (a.age / a.life).partial_cmp(&(b.age / b.life)).unwrap_or(std::cmp::Ordering::Equal))
        {
            *oldest = e;
        }
    }

    /// A small celebratory burst of `n` particles above `pos`.
    pub fn burst(&mut self, kind: EffectKind, pos: Vec2, n: usize, rnd: &mut impl FnMut() -> f32) {
        for _ in 0..n {
            let vx = (rnd() - 0.5) * 60.0;
            let vy = -40.0 - rnd() * 50.0;
            self.spawn(kind, pos + Vec2::new((rnd() - 0.5) * 20.0, 0.0), Vec2::new(vx, vy), 1.0 + rnd() * 0.6);
        }
    }

    pub fn update(&mut self, dt: f32) {
        self.list.retain_mut(|e| {
            e.age += dt;
            e.pos = e.pos + e.vel * dt;
            e.vel = Vec2::new(e.vel.x * 0.96, e.vel.y * 0.97);
            e.age < e.life
        });
    }

    pub fn clear(&mut self) {
        self.list.clear();
    }
}

/// Animation frame for a prop given simulation time (fountain water, swinging seats …).
/// JS wraps it with `% frames` from the art table.
pub fn prop_frame(time: f64, fps: f64) -> f32 {
    ((time * fps) as u64 % 1024) as f32
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pool_never_grows_past_budget() {
        let mut fx = Effects::default();
        for i in 0..500 {
            fx.spawn(EffectKind::Heart, Vec2::new(i as f32, 0.0), Vec2::ZERO, 1.0);
            fx.update(0.001);
        }
        assert_eq!(fx.list.len(), MAX_EFFECTS);
        assert_eq!(fx.list.capacity(), MAX_EFFECTS);
    }

    #[test]
    fn effects_expire() {
        let mut fx = Effects::default();
        fx.spawn(EffectKind::Sparkle, Vec2::ZERO, Vec2::new(0.0, -10.0), 0.5);
        for _ in 0..40 {
            fx.update(1.0 / 60.0);
        }
        assert!(fx.list.is_empty());
    }
}
