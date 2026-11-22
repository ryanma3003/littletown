//! Painter's-algorithm ordering for the 2.5D view.
//!
//! Everything standing on the ground is drawn in order of its ground line, never of its
//! sprite's top-left corner: characters by their feet, props by their `sort` line (the
//! ground under the physical object, e.g. the middle of a bench's legs or a tree's
//! trunk). A child north of a tree trunk is drawn behind the canopy, south of it in front.
//! Ties are broken by a stable per-entry key so sprites at the same depth never flicker.

use crate::rendering::sprites::RenderEntry;
use std::cmp::Ordering;

/// Sort `entries` by `key(entry)` (the ground y of what it draws).
pub fn sort(entries: &mut [RenderEntry], key: impl Fn(&RenderEntry) -> f32) {
    // sort_unstable_by never allocates; the tie-break key makes the order deterministic.
    entries.sort_unstable_by(|a, b| {
        key(a)
            .partial_cmp(&key(b))
            .unwrap_or(Ordering::Equal)
            .then_with(|| a.kind.partial_cmp(&b.kind).unwrap_or(Ordering::Equal))
            .then_with(|| a.id.partial_cmp(&b.id).unwrap_or(Ordering::Equal))
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn e(kind: f32, id: f32, y: f32) -> RenderEntry {
        RenderEntry { kind, id, x: 0.0, y, dir: 0.0, anim: 0.0, frame: 0.0, flags: 0.0 }
    }

    #[test]
    fn sorts_by_ground_key_then_stable_key() {
        let mut v = vec![e(2.0, 0.0, 100.0), e(1.0, 3.0, 50.0), e(1.0, 1.0, 100.0), e(3.0, 0.0, 100.0)];
        sort(&mut v, |e| e.y);
        let order: Vec<(f32, f32)> = v.iter().map(|x| (x.kind, x.id)).collect();
        assert_eq!(order, vec![(1.0, 3.0), (1.0, 1.0), (2.0, 0.0), (3.0, 0.0)]);
    }

    #[test]
    fn key_can_differ_from_draw_position() {
        // A bench drawn at y=100 whose legs stand at y=94 is behind a child at y=97.
        let mut v = vec![e(2.0, 0.0, 97.0), e(1.0, 0.0, 100.0)];
        sort(&mut v, |e| if e.kind == 1.0 { e.y - 6.0 } else { e.y });
        assert_eq!(v[0].kind, 1.0);
    }
}
