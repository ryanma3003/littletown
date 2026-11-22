//! Physical shapes on the ground plane, independent of how big a sprite looks.
//!
//! A tree's sprite is a whole canopy but only its trunk is a [`Shape`]; a bench is drawn
//! up to the backrest but its shape is the footprint of its legs and seat. Characters are
//! circles at their feet and are pushed out of shapes ([`Shape::push_out`]), which makes
//! them slide smoothly around round trunks and along straight edges.
//!
//! Data syntax (`props.txt`, coordinates relative to the prop's ground anchor):
//! `circle cx cy r` · `rect x0 y0 x1 y1` · `capsule ax ay bx by r` ·
//! `poly x,y x,y x,y …` (convex) · `ellipse cx cy rx ry` (stored as a 16-gon).

use crate::core::math::{Rect, Vec2};

#[derive(Clone, Debug, PartialEq)]
pub enum Shape {
    Circle { c: Vec2, r: f32 },
    Rect(Rect),
    Capsule { a: Vec2, b: Vec2, r: f32 },
    /// Convex polygon, counter-clockwise or clockwise.
    Poly(Vec<Vec2>),
}

fn closest_on_segment(p: Vec2, a: Vec2, b: Vec2) -> Vec2 {
    let ab = b - a;
    let l2 = ab.dot(ab);
    if l2 < 1e-9 {
        return a;
    }
    let t = ((p - a).dot(ab) / l2).clamp(0.0, 1.0);
    a + ab * t
}

/// Push a circle at `p` (radius `r`) away from point `q` on/near a surface.
/// `inside` means `p` itself is inside the shape, so the push must cross `q`.
fn push_from(p: Vec2, q: Vec2, r: f32, inside: bool, fallback: Vec2) -> Option<Vec2> {
    let d = p - q;
    let dist = d.len();
    if inside {
        let n = if dist > 1e-6 { d * (-1.0 / dist) } else { fallback };
        return Some(n * (dist + r));
    }
    if dist >= r {
        return None;
    }
    let n = if dist > 1e-6 { d * (1.0 / dist) } else { fallback };
    Some(n * (r - dist))
}

impl Shape {
    /// Parse one shape from data tokens (`kind` already consumed by the caller is NOT
    /// assumed: the first token is the shape kind).
    pub fn parse<'a>(mut t: impl Iterator<Item = &'a str>) -> Result<Shape, String> {
        let kind = t.next().ok_or("missing shape kind")?;
        let mut num = |what: &str| -> Result<f32, String> {
            t.next().and_then(|s| s.parse::<f32>().ok()).ok_or_else(|| format!("{kind}: expected number for {what}"))
        };
        Ok(match kind {
            "circle" => {
                let c = Vec2::new(num("cx")?, num("cy")?);
                let r = num("r")?;
                Shape::Circle { c, r }
            }
            "rect" => {
                let (x0, y0, x1, y1) = (num("x0")?, num("y0")?, num("x1")?, num("y1")?);
                Shape::Rect(Rect::new(x0.min(x1), y0.min(y1), x0.max(x1), y0.max(y1)))
            }
            "capsule" => {
                let a = Vec2::new(num("ax")?, num("ay")?);
                let b = Vec2::new(num("bx")?, num("by")?);
                Shape::Capsule { a, b, r: num("r")? }
            }
            "ellipse" => {
                let c = Vec2::new(num("cx")?, num("cy")?);
                let (rx, ry) = (num("rx")?, num("ry")?);
                Shape::Poly(
                    (0..16)
                        .map(|i| {
                            let a = i as f32 * std::f32::consts::TAU / 16.0;
                            Vec2::new(c.x + a.cos() * rx, c.y + a.sin() * ry)
                        })
                        .collect(),
                )
            }
            "poly" => {
                let mut pts = Vec::new();
                for tok in t.by_ref() {
                    let (x, y) = tok.split_once(',').ok_or_else(|| format!("poly: expected x,y not {tok}"))?;
                    let p = Vec2::new(
                        x.parse().map_err(|_| format!("poly: bad x {x}"))?,
                        y.parse().map_err(|_| format!("poly: bad y {y}"))?,
                    );
                    pts.push(p);
                }
                if pts.len() < 3 {
                    return Err("poly needs at least 3 points".into());
                }
                let s = Shape::Poly(pts);
                if !s.is_convex() {
                    return Err("poly must be convex".into());
                }
                s
            }
            other => return Err(format!("unknown shape {other}")),
        })
    }

    fn is_convex(&self) -> bool {
        let Shape::Poly(p) = self else { return true };
        let n = p.len();
        let mut sign = 0.0f32;
        for i in 0..n {
            let c = (p[(i + 1) % n] - p[i]).cross(p[(i + 2) % n] - p[(i + 1) % n]);
            if c.abs() < 1e-6 {
                continue;
            }
            if sign == 0.0 {
                sign = c.signum();
            } else if c.signum() != sign {
                return false;
            }
        }
        true
    }

    pub fn translated(&self, o: Vec2) -> Shape {
        match self {
            Shape::Circle { c, r } => Shape::Circle { c: *c + o, r: *r },
            Shape::Rect(rc) => Shape::Rect(rc.offset(o)),
            Shape::Capsule { a, b, r } => Shape::Capsule { a: *a + o, b: *b + o, r: *r },
            Shape::Poly(p) => Shape::Poly(p.iter().map(|&v| v + o).collect()),
        }
    }

    pub fn bounds(&self) -> Rect {
        match self {
            Shape::Circle { c, r } => Rect::around(*c, *r, *r),
            Shape::Rect(rc) => *rc,
            Shape::Capsule { a, b, r } => Rect::new(a.x.min(b.x), a.y.min(b.y), a.x.max(b.x), a.y.max(b.y)).expand(*r),
            Shape::Poly(p) => p.iter().skip(1).fold(Rect::new(p[0].x, p[0].y, p[0].x, p[0].y), |acc, v| {
                acc.union(&Rect::new(v.x, v.y, v.x, v.y))
            }),
        }
    }

    pub fn contains(&self, p: Vec2) -> bool {
        match self {
            Shape::Circle { c, r } => p.dist(*c) <= *r,
            Shape::Rect(rc) => rc.contains(p),
            Shape::Capsule { a, b, r } => p.dist(closest_on_segment(p, *a, *b)) <= *r,
            Shape::Poly(pts) => {
                let n = pts.len();
                let mut sign = 0.0f32;
                for i in 0..n {
                    let c = (pts[(i + 1) % n] - pts[i]).cross(p - pts[i]);
                    if c.abs() < 1e-6 {
                        continue;
                    }
                    if sign == 0.0 {
                        sign = c.signum();
                    } else if c.signum() != sign {
                        return false;
                    }
                }
                true
            }
        }
    }

    /// Area on the ground (for "collision is smaller than the sprite" checks).
    pub fn area(&self) -> f32 {
        match self {
            Shape::Circle { r, .. } => std::f32::consts::PI * r * r,
            Shape::Rect(rc) => rc.area(),
            Shape::Capsule { a, b, r } => std::f32::consts::PI * r * r + a.dist(*b) * 2.0 * r,
            Shape::Poly(p) => {
                let n = p.len();
                (0..n).map(|i| p[i].cross(p[(i + 1) % n])).sum::<f32>().abs() * 0.5
            }
        }
    }

    /// Displacement that moves a circle at `p` with radius `r` out of this shape, or
    /// `None` when they do not overlap. `fallback` is used when `p` sits exactly on the
    /// shape's centre line (usually the reverse of the movement direction).
    pub fn push_out(&self, p: Vec2, r: f32, fallback: Vec2) -> Option<Vec2> {
        match self {
            Shape::Circle { c, r: rc } => {
                let d = p - *c;
                let dist = d.len();
                let min = r + rc;
                if dist >= min {
                    return None;
                }
                let n = if dist > 1e-6 { d * (1.0 / dist) } else { fallback };
                Some(n * (min - dist))
            }
            Shape::Capsule { a, b, r: rc } => {
                let q = closest_on_segment(p, *a, *b);
                let d = p - q;
                let dist = d.len();
                let min = r + rc;
                if dist >= min {
                    return None;
                }
                let n = if dist > 1e-6 { d * (1.0 / dist) } else { fallback };
                Some(n * (min - dist))
            }
            Shape::Rect(rc) => {
                if rc.contains(p) {
                    // Leave through the nearest side.
                    let left = p.x - rc.x0;
                    let right = rc.x1 - p.x;
                    let top = p.y - rc.y0;
                    let bottom = rc.y1 - p.y;
                    let m = left.min(right).min(top).min(bottom);
                    return Some(if m == left {
                        Vec2::new(-(left + r), 0.0)
                    } else if m == right {
                        Vec2::new(right + r, 0.0)
                    } else if m == top {
                        Vec2::new(0.0, -(top + r))
                    } else {
                        Vec2::new(0.0, bottom + r)
                    });
                }
                push_from(p, rc.clamp(p), r, false, fallback)
            }
            Shape::Poly(pts) => {
                let n = pts.len();
                let mut best = pts[0];
                let mut best_d = f32::MAX;
                for i in 0..n {
                    let q = closest_on_segment(p, pts[i], pts[(i + 1) % n]);
                    let d = q.dist(p);
                    if d < best_d {
                        best_d = d;
                        best = q;
                    }
                }
                push_from(p, best, r, self.contains(p), fallback)
            }
        }
    }

    pub fn overlaps_circle(&self, p: Vec2, r: f32) -> bool {
        self.push_out(p, r, Vec2::new(0.0, 1.0)).is_some()
    }

    /// `kind numbers…` description for debug overlays (world coordinates).
    pub fn describe(&self, out: &mut String) {
        use std::fmt::Write;
        match self {
            Shape::Circle { c, r } => {
                let _ = write!(out, "circle {:.1} {:.1} {:.1}", c.x, c.y, r);
            }
            Shape::Rect(rc) => {
                let _ = write!(out, "rect {:.1} {:.1} {:.1} {:.1}", rc.x0, rc.y0, rc.x1, rc.y1);
            }
            Shape::Capsule { a, b, r } => {
                let _ = write!(out, "capsule {:.1} {:.1} {:.1} {:.1} {:.1}", a.x, a.y, b.x, b.y, r);
            }
            Shape::Poly(p) => {
                out.push_str("poly");
                for v in p {
                    let _ = write!(out, " {:.1},{:.1}", v.x, v.y);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(s: &str) -> Shape {
        Shape::parse(s.split_whitespace()).unwrap()
    }

    #[test]
    fn parses_every_kind() {
        assert_eq!(parse("circle 1 2 3"), Shape::Circle { c: Vec2::new(1.0, 2.0), r: 3.0 });
        assert_eq!(parse("rect 5 6 -5 -6"), Shape::Rect(Rect::new(-5.0, -6.0, 5.0, 6.0)));
        assert!(matches!(parse("ellipse 0 0 10 5"), Shape::Poly(p) if p.len() == 16));
        assert!(matches!(parse("poly 0,0 10,0 0,10"), Shape::Poly(p) if p.len() == 3));
        assert!(Shape::parse("poly 0,0 10,0 5,2 10,10 0,10".split_whitespace()).is_err(), "concave rejected");
        assert!(Shape::parse("blob 1".split_whitespace()).is_err());
    }

    #[test]
    fn push_out_separates_circle_from_every_shape() {
        let shapes = [
            parse("circle 0 0 8"),
            parse("rect -10 -4 10 4"),
            parse("capsule -10 0 10 0 3"),
            parse("poly -8,-8 8,-8 0,8"),
            parse("ellipse 0 0 12 6"),
        ];
        for s in &shapes {
            for &(x, y) in &[(0.0, 0.0), (5.0, 1.0), (-14.0, 2.0), (0.0, 12.0), (9.0, -9.0)] {
                let p = Vec2::new(x, y);
                if let Some(d) = s.push_out(p, 10.0, Vec2::new(0.0, 1.0)) {
                    let q = p + d;
                    assert!(!s.overlaps_circle(q + d.normalized() * 0.01, 10.0), "{s:?} from {p:?} -> {q:?}");
                }
            }
        }
    }

    #[test]
    fn far_points_do_not_overlap() {
        let s = parse("rect -10 -4 10 4");
        assert!(!s.overlaps_circle(Vec2::new(0.0, 15.0), 10.0));
        assert!(s.overlaps_circle(Vec2::new(0.0, 13.0), 10.0));
        assert!(parse("poly -8,-8 8,-8 0,8").contains(Vec2::new(0.0, 0.0)));
    }
}
