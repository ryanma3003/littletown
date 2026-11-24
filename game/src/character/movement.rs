//! Frame-rate independent movement shared by the player and NPCs:
//! direct (keyboard / joystick) driving and path following, both collision-aware.

use crate::core::math::Vec2;
use crate::world::collision::{move_and_slide, RADIUS};
use crate::world::map::Grid;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Dir {
    Down = 0,
    Up = 1,
    Right = 2,
    Left = 3,
}

impl Dir {
    pub fn is_side(self) -> bool {
        matches!(self, Dir::Right | Dir::Left)
    }
}

#[derive(Debug, PartialEq)]
pub enum Step {
    Idle,
    Moving,
    Arrived,
    /// Path abandoned because something blocked the way for too long.
    Stuck,
}

#[derive(Debug)]
pub struct Mover {
    pub pos: Vec2,
    /// Position at the previous simulation step (for render interpolation).
    pub prev: Vec2,
    pub dir: Dir,
    /// Speed in world units per second.
    pub speed: f32,
    pub path: Vec<Vec2>,
    pub path_i: usize,
    stuck_t: f32,
    path_speed: f32,
}

impl Mover {
    pub fn new(pos: Vec2, speed: f32) -> Mover {
        Mover { pos, prev: pos, dir: Dir::Down, speed, path: Vec::with_capacity(32), path_i: 0, stuck_t: 0.0, path_speed: 0.0 }
    }

    pub fn teleport(&mut self, p: Vec2) {
        self.pos = p;
        self.prev = p;
        self.clear_path();
    }

    pub fn face(&mut self, d: Vec2) {
        if d.x.abs() < 1e-3 && d.y.abs() < 1e-3 {
            return;
        }
        if d.x.abs() > d.y.abs() * 1.1 {
            self.dir = if d.x < 0.0 { Dir::Left } else { Dir::Right };
        } else if d.y > 0.0 {
            self.dir = Dir::Down;
        } else {
            self.dir = Dir::Up;
        }
    }

    pub fn face_point(&mut self, p: Vec2) {
        self.face(p - self.pos);
    }

    pub fn has_path(&self) -> bool {
        self.path_i < self.path.len()
    }

    pub fn clear_path(&mut self) {
        self.path.clear();
        self.path_i = 0;
        self.stuck_t = 0.0;
        self.path_speed = 0.0;
    }

    /// Final destination of the current path.
    pub fn destination(&self) -> Option<Vec2> {
        if self.has_path() {
            self.path.last().copied()
        } else {
            None
        }
    }

    /// Move with an analogue direction (length ≤ 1). Returns true if the character moved.
    pub fn drive(&mut self, g: &impl Grid, input: Vec2, dt: f32) -> bool {
        let l = input.len();
        if l < 0.15 {
            return false;
        }
        let dirv = if l > 1.0 { input * (1.0 / l) } else { input };
        self.face(dirv);
        let before = self.pos;
        self.pos = move_and_slide(g, self.pos, dirv * (self.speed * dt), RADIUS);
        self.pos.dist(before) > 0.01
    }

    /// Advance along the current path.
    pub fn follow(&mut self, g: &impl Grid, dt: f32) -> Step {
        if !self.has_path() {
            return Step::Idle;
        }
        let acceleration = self.speed * 10.0;
        self.path_speed = (self.path_speed + acceleration * dt).min(self.speed);
        if self.path_i + 1 == self.path.len() {
            let remaining = self.pos.dist(self.path[self.path_i]);
            self.path_speed = self.path_speed.min((2.0 * acceleration * remaining).sqrt());
        }
        let mut budget = (self.path_speed * dt).max(0.001);
        let start = self.pos;
        while budget > 0.0 && self.has_path() {
            let target = self.path[self.path_i];
            let to = target - self.pos;
            let d = to.len();
            if d <= budget {
                let moved = move_and_slide(g, self.pos, to, RADIUS);
                self.pos = moved;
                budget -= d;
                self.path_i += 1;
            } else {
                let step = to * (budget / d);
                self.face(to);
                self.pos = move_and_slide(g, self.pos, step, RADIUS);
                budget = 0.0;
            }
        }
        let moved = self.pos.dist(start);
        if moved < self.speed * dt * 0.2 {
            self.stuck_t += dt;
            if self.stuck_t > 0.6 {
                self.clear_path();
                return Step::Stuck;
            }
        } else {
            self.stuck_t = 0.0;
        }
        if self.has_path() {
            Step::Moving
        } else {
            self.clear_path();
            Step::Arrived
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::world::map::test_grid::AsciiGrid;

    #[test]
    fn movement_is_frame_rate_independent() {
        let g = AsciiGrid::new(&["..........", ".........."]);
        let mut a = Mover::new(Vec2::tile_center(0, 0), 100.0);
        let mut b = Mover::new(Vec2::tile_center(0, 0), 100.0);
        for _ in 0..30 {
            a.drive(&g, Vec2::new(1.0, 0.0), 1.0 / 30.0);
        }
        for _ in 0..120 {
            b.drive(&g, Vec2::new(1.0, 0.0), 1.0 / 120.0);
        }
        assert!((a.pos.x - b.pos.x).abs() < 0.01);
        assert!((a.pos.x - (24.0 + 100.0)).abs() < 0.01);
    }

    #[test]
    fn follows_path_and_arrives() {
        let g = AsciiGrid::new(&["......"]);
        let mut m = Mover::new(Vec2::tile_center(0, 0), 200.0);
        m.path.push(Vec2::tile_center(5, 0));
        let mut steps = 0;
        loop {
            match m.follow(&g, 1.0 / 60.0) {
                Step::Arrived => break,
                Step::Moving => {}
                s => panic!("{s:?}"),
            }
            steps += 1;
            assert!(steps < 200);
        }
        assert!(m.pos.dist(Vec2::tile_center(5, 0)) < 0.5);
        assert_eq!(m.dir, Dir::Right);
    }

    #[test]
    fn blocked_path_gives_up() {
        let g = AsciiGrid::new(&["..#..."]);
        let mut m = Mover::new(Vec2::tile_center(0, 0), 200.0);
        m.path.push(Vec2::tile_center(5, 0));
        let mut result = Step::Moving;
        for _ in 0..120 {
            result = m.follow(&g, 1.0 / 60.0);
            if result != Step::Moving {
                break;
            }
        }
        assert_eq!(result, Step::Stuck);
    }
}
