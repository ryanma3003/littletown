//! The bakery cafe: visitors arrive, sit, show what they would like (a picture bubble),
//! wait patiently (there is no timer), eat what the child serves, say thank you and leave.
//!
//! Visitors are a fixed pool of NPC entities (object pooling): they are activated when a
//! customer arrives and deactivated when they leave, so nothing is allocated during play.

use super::cooking::{judge, Dish, Verdict};
use crate::character::animation::Anim;
use crate::character::movement::{Dir, Step};
use crate::core::event_system::EventQueue;
use crate::core::math::{Vec2, TILE};
use crate::core::rng::Rng;
use crate::data::{GameData, RecipeBook};
use crate::emit;
use crate::npc::npc::{Bubble, Npc, State};
use crate::world::map::SceneRuntime;
use crate::world::navigation::Navigator;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Phase {
    Arriving,
    Waiting,
    Eating,
    Leaving,
}

#[derive(Clone, Debug)]
pub struct Customer {
    /// Index into `Game::npcs`.
    pub npc: usize,
    pub seat: usize,
    pub order: usize,
    pub phase: Phase,
    pub timer: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct Seat {
    pub approach: Vec2,
    pub pos: Vec2,
    /// Seat is left of its table, so the visitor faces right.
    pub faces_right: bool,
    pub taken: bool,
}

#[derive(Debug, Default)]
pub struct Cafe {
    pub seats: Vec<Seat>,
    pub customers: Vec<Customer>,
    pub spawn_t: f32,
    pub door: Vec2,
}

const FIRST_VISIT_DELAY: f32 = 2.0;
const NEXT_VISIT_DELAY: f32 = 6.0;
const EAT_TIME: f32 = 3.5;

impl Cafe {
    /// Seats are found from `cafe_table` props in the bakery scene (data-driven layout).
    pub fn setup(data: &GameData, scene: &SceneRuntime) -> Cafe {
        let table = data.prop_kind("cafe_table");
        let mut seats = Vec::new();
        for p in &scene.props {
            if Some(p.kind) == table {
                for side in [-1, 1] {
                    // The painted stools sit 28 units from the pedestal. The visitor's
                    // seated hips are about 13 units above their sprite origin.
                    seats.push(Seat {
                        approach: Vec2::tile_center(p.tx + side, p.ty),
                        pos: p.anchor + Vec2::new(28.0 * side as f32, -12.0),
                        faces_right: side < 0,
                        taken: false,
                    });
                }
            }
        }
        let door = scene.doormat.map(|(x, y)| Vec2::tile_center(x, y)).unwrap_or(Vec2::ZERO);
        Cafe { seats, customers: Vec::with_capacity(4), spawn_t: FIRST_VISIT_DELAY, door }
    }

    pub fn waiting(&self) -> bool {
        self.customers.iter().any(|c| c.phase == Phase::Waiting)
    }

    /// First waiting customer's order (what the cooking screen prepares for).
    pub fn current_order(&self) -> Option<usize> {
        self.customers.iter().find(|c| c.phase == Phase::Waiting).map(|c| c.order)
    }

    pub fn customer_of(&self, npc: usize) -> Option<usize> {
        self.customers.iter().position(|c| c.npc == npc)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update(
        &mut self,
        dt: f32,
        bakery: usize,
        max_customers: usize,
        unlocked_recipe: impl Fn(usize) -> bool,
        data: &GameData,
        npcs: &mut [Npc],
        scene: &SceneRuntime,
        nav: &mut Navigator,
        rng: &mut Rng,
        ev: &mut EventQueue,
    ) {
        // Arrivals
        let active = self.customers.iter().filter(|c| c.phase != Phase::Leaving).count();
        if active < max_customers {
            self.spawn_t -= dt;
            if self.spawn_t <= 0.0 {
                self.spawn_t = NEXT_VISIT_DELAY;
                self.spawn(bakery, &unlocked_recipe, data, npcs, scene, nav, rng, ev);
            }
        }

        let mut i = 0;
        while i < self.customers.len() {
            let c = &mut self.customers[i];
            let npc = &mut npcs[c.npc];
            npc.mover.prev = npc.mover.pos;
            npc.tick_timers(dt);
            let mut moving = false;
            let mut remove = false;
            match c.phase {
                Phase::Arriving => match npc.mover.follow(scene, dt) {
                    Step::Moving => moving = true,
                    _ => {
                        let seat = self.seats[c.seat];
                        npc.mover.teleport(seat.pos);
                        npc.mover.dir = if seat.faces_right { Dir::Right } else { Dir::Left };
                        c.phase = Phase::Waiting;
                        npc.say_bubble(Bubble::Order(c.order as u8), -1.0);
                        emit!(ev, "customer {} {}", data.npcs[npc.def].id, data.recipes.recipes[c.order].id);
                    }
                },
                Phase::Waiting => {}
                Phase::Eating => {
                    c.timer -= dt;
                    if c.timer <= 0.0 {
                        c.phase = Phase::Leaving;
                        self.seats[c.seat].taken = false;
                        npc.mover.teleport(self.seats[c.seat].approach);
                        npc.say_bubble(Bubble::Heart, 1.5);
                        if !nav.find(scene, npc.mover.pos, self.door, &mut npc.mover.path) {
                            remove = true;
                        }
                        npc.mover.path_i = 0;
                    }
                }
                Phase::Leaving => match npc.mover.follow(scene, dt) {
                    Step::Moving => moving = true,
                    _ => remove = true,
                },
            }
            let anim = match (npc.pose, c.phase) {
                (Some((a, _)), _) => a,
                (None, Phase::Waiting) => Anim::Sit,
                (None, Phase::Eating) => Anim::Eat,
                (None, _) if moving && npc.mover.pos.dist(npc.mover.prev) > 0.01 => Anim::Walk,
                _ => Anim::Idle,
            };
            let previous = npc.anim;
            npc.anim.set(anim);
            let elapsed = if anim == Anim::Walk {
                npc.mover.pos.dist(npc.mover.prev) / crate::npc::npc::NPC_SPEED
            } else { dt };
            npc.anim.update(elapsed);
            if let Some(contact) = npc.anim.foot_contact(previous, true) {
                ev.footstep(&data.scenes[scene.index], npc.mover.pos, contact, true);
            }
            if remove {
                npc.scene = None;
                npc.bubble = None;
                self.customers.swap_remove(i);
            } else {
                i += 1;
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn spawn(
        &mut self,
        bakery: usize,
        unlocked_recipe: &impl Fn(usize) -> bool,
        data: &GameData,
        npcs: &mut [Npc],
        scene: &SceneRuntime,
        nav: &mut Navigator,
        rng: &mut Rng,
        ev: &mut EventQueue,
    ) {
        let free_seats: Vec<usize> = (0..self.seats.len()).filter(|&s| !self.seats[s].taken).collect();
        let free_visitors: Vec<usize> = (0..npcs.len())
            .filter(|&n| data.npcs[npcs[n].def].scene.is_none() && npcs[n].scene.is_none() && !npcs[n].bench)
            .collect();
        if free_seats.is_empty() || free_visitors.is_empty() {
            return;
        }
        let recipes: Vec<usize> = (0..data.recipes.recipes.len()).filter(|&r| unlocked_recipe(r)).collect();
        if recipes.is_empty() {
            return;
        }
        // Prefer an order that is not already waiting, for variety.
        let mut order = *rng.pick(&recipes);
        for _ in 0..3 {
            if !self.customers.iter().any(|c| c.order == order) {
                break;
            }
            order = *rng.pick(&recipes);
        }
        let seat = *rng.pick(&free_seats);
        let n = *rng.pick(&free_visitors);
        let npc = &mut npcs[n];
        npc.scene = Some(bakery);
        npc.mover.teleport(self.door - Vec2::new(0.0, TILE * 0.3));
        npc.state = State::Idle;
        npc.pose = None;
        npc.bubble = None;
        if !nav.find(scene, npc.mover.pos, self.seats[seat].approach, &mut npc.mover.path) {
            npc.scene = None;
            return;
        }
        npc.mover.path_i = 0;
        self.seats[seat].taken = true;
        self.customers.push(Customer { npc: n, seat, order, phase: Phase::Arriving, timer: 0.0 });
        emit!(ev, "sfx bell");
    }

    /// Serve the carried dish to a waiting customer. All verdicts are celebrated.
    pub fn serve(&mut self, npc_index: usize, dish: &Dish, book: &RecipeBook, npcs: &mut [Npc]) -> Option<(Verdict, usize)> {
        let ci = self.customer_of(npc_index)?;
        let c = &mut self.customers[ci];
        if c.phase != Phase::Waiting {
            return None;
        }
        let verdict = judge(book, dish, c.order);
        c.phase = Phase::Eating;
        c.timer = EAT_TIME;
        let npc = &mut npcs[npc_index];
        npc.bubble = None;
        npc.react(if verdict == Verdict::Perfect { Anim::Happy } else { Anim::Surprised }, 1.2);
        Some((verdict, c.order))
    }
}
