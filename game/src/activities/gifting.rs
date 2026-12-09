//! A gift is quoted in the current conversation, then consumed once after the handoff.
use std::fmt::Write;

use super::{cooking::Container, farming::FARMER, friends::FRIENDS, interactions::BASKET_CROPS};
use crate::{
    character::{animation::Anim, player::Target},
    core::game_state::Game,
    emit,
    npc::npc::Bubble,
};

#[derive(Clone, Copy)]
pub struct Gift {
    serial: u32,
    recipient: usize,
    crop: &'static str,
}

impl Game {
    fn gift_recipient(&self, id: &str) -> Option<usize> {
        self.talking_to.filter(|&i| {
            let name = &self.data.npcs[self.npcs[i].def].id;
            name == id
                && (FRIENDS.contains(&id) || id == FARMER || id == "clara")
                && self.in_range(Target::Npc(i))
                && !self.transition.active()
        })
    }

    fn held_produce(&self) -> Option<&'static str> {
        match self.player.carrying.as_ref()?.container {
            Container::LooseProduce(crop) => Some(crop),
            Container::FarmCarrot(_) => Some("carrot"),
            _ => None,
        }
    }

    fn gift_count(&self, crop: &str, basket_key: &str) -> u32 {
        u32::from(self.held_produce() == Some(crop))
            + u32::from(self.progress.value(basket_key))
            + if crop == "carrot" {
                u32::from(self.farm.basket)
            } else {
                0
            }
    }

    pub(crate) fn gift_command(&mut self, action: &str, arg: &str, item: &str, out: &mut String) {
        if action == "list" || action == "offer" {
            let Some(recipient) = self.gift_recipient(arg) else {
                out.push_str("err unavailable\n");
                return;
            };
            if action == "list" {
                out.push_str("eligible\n");
                for (crop, key) in BASKET_CROPS {
                    let count = self.gift_count(crop, key);
                    if count > 0 {
                        let _ = writeln!(out, "produce {crop} {count}");
                    }
                }
                return;
            }
            let Some((crop, key)) = BASKET_CROPS.into_iter().find(|(crop, _)| *crop == item) else {
                out.push_str("err produce\n");
                return;
            };
            if self.gift.is_some() || self.gift_count(crop, key) == 0 {
                out.push_str("err unavailable\n");
                return;
            }
            self.gift_serial = self.gift_serial.wrapping_add(1);
            self.gift = Some(Gift {
                serial: self.gift_serial,
                recipient,
                crop,
            });
            let _ = writeln!(out, "offer {}", self.gift_serial);
            return;
        }

        let Some(gift) = self.gift.filter(|g| Some(g.serial) == arg.parse().ok()) else {
            out.push_str("err offer\n");
            return;
        };
        match action {
            "cancel" => {
                self.gift = None;
                out.push_str("ok\n");
            }
            "finish" => {
                self.gift = None;
                let id = &self.data.npcs[self.npcs[gift.recipient].def].id;
                if self.gift_recipient(id) != Some(gift.recipient) {
                    out.push_str("err unavailable\n");
                    return;
                }
                let key = BASKET_CROPS
                    .iter()
                    .find(|(crop, _)| *crop == gift.crop)
                    .unwrap()
                    .1;
                if self.held_produce() == Some(gift.crop) {
                    self.player.carrying = None;
                    emit!(self.events, "carry empty");
                } else if let Some(left) = self.progress.value(key).checked_sub(1) {
                    self.progress.set_value(key, left);
                } else if gift.crop == "carrot" && self.farm.basket > 0 {
                    self.farm.basket -= 1;
                } else {
                    out.push_str("err unavailable\n");
                    return;
                }
                self.npcs[gift.recipient].react(Anim::Happy, 1.2);
                self.npcs[gift.recipient].say_bubble(Bubble::Heart, 1.6);
                self.player.pose(Anim::Happy, 1.0);
                self.apply_scene_states();
                self.progress
                    .bump("produce_given", &self.data.rewards, &mut self.events);
                self.mark_dirty();
                out.push_str("ok\n");
            }
            _ => out.push_str("err action\n"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{character::movement::Dir, core::game_state::test_game};

    fn command(g: &mut Game, text: &str) -> String {
        let mut out = String::new();
        g.command(text, &mut out);
        out.trim().into()
    }

    fn visit(g: &mut Game, who: &str) {
        let i = g
            .npcs
            .iter()
            .position(|n| g.data.npcs[n.def].id == who)
            .unwrap();
        let pos = g.npcs[i].mover.pos;
        g.enter_scene(g.npcs[i].scene.unwrap(), pos, Dir::Up);
        g.use_target(Target::Npc(i));
    }

    #[test]
    fn held_apple_and_basket_use_one_confirmed_offer_per_gift() {
        let mut g = test_game();
        visit(&mut g, "sophie");
        let tree = g
            .scene
            .props
            .iter()
            .position(|p| g.data.props[p.kind].id == "apple_tree")
            .unwrap();
        g.use_target(Target::Prop(tree));
        assert_eq!(g.held_produce(), Some("apple"));
        assert_eq!(g.progress.value("harvest_veg"), 0);
        let mut save = String::new();
        g.export_save(&mut save);
        let mut g = test_game();
        g.import_save(&save).unwrap();
        assert_eq!(g.held_produce(), Some("apple"));
        g.progress.set_value("basket_apple", 2);
        g.farm.basket = 1;
        visit(&mut g, "sophie");
        assert!(command(&mut g, "gift list sophie").contains("produce apple 3"));
        assert_eq!(command(&mut g, "gift offer noah apple"), "err unavailable");
        assert_eq!(
            command(&mut g, "gift offer sophie cabbage"),
            "err unavailable"
        );
        assert_eq!(command(&mut g, "gift offer sophie apple"), "offer 1");
        assert_eq!(command(&mut g, "gift cancel 1"), "ok");
        assert_eq!(command(&mut g, "gift finish 1"), "err offer");
        assert_eq!(g.gift_count("apple", "basket_apple"), 3);
        let outfit = command(&mut g, "wardrobe get");
        assert_eq!(command(&mut g, "gift offer sophie apple"), "offer 2");
        assert_eq!(
            command(&mut g, "gift offer sophie apple"),
            "err unavailable"
        );
        assert_eq!(command(&mut g, "gift finish 2"), "ok");
        assert_eq!(command(&mut g, "gift finish 2"), "err offer");
        assert!(g.player.carrying.is_none());
        assert_eq!(g.progress.value("basket_apple"), 2);
        assert_eq!(command(&mut g, "gift offer sophie apple"), "offer 3");
        assert_eq!(command(&mut g, "gift finish 3"), "ok");
        assert_eq!(g.progress.value("basket_apple"), 1);
        assert_eq!(command(&mut g, "gift offer sophie carrot"), "offer 4");
        assert_eq!(command(&mut g, "gift finish 4"), "ok");
        assert_eq!(g.farm.basket, 0);
        assert_eq!(
            command(&mut g, "gift offer sophie carrot"),
            "err unavailable"
        );
        assert_eq!(g.progress.value("produce_given"), 3);
        assert_eq!(command(&mut g, "wardrobe get"), outfit);
        g.export_save(&mut save);
        let mut loaded = test_game();
        loaded.import_save(&save).unwrap();
        assert_eq!(loaded.progress.value("produce_given"), 3);
        assert!(loaded.progress.has(
            crate::education::progression::RewardKind::Clothing,
            "berry_scarf"
        ));
        assert_eq!(loaded.progress.value("basket_apple"), 1);
        assert_eq!(command(&mut loaded, "wardrobe get"), outfit);
    }

    #[test]
    fn leaving_a_conversation_invalidates_unfinished_gifts() {
        let mut g = test_game();
        visit(&mut g, "noah");
        g.progress.set_value("basket_tomato", 1);
        assert_eq!(command(&mut g, "gift offer noah tomato"), "offer 1");
        g.start_at_home();
        assert_eq!(command(&mut g, "gift finish 1"), "err offer");
        assert_eq!(g.progress.value("basket_tomato"), 1);
        assert_eq!(g.progress.value("produce_given"), 0);
    }
}
