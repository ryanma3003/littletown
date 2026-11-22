//! Modular outfit: one catalogue item (or nothing) per slot. The renderer composes the
//! character from these layers, so no sprite sheet exists per combination.
//!
//! The `body` slot (boy / girl, chosen at character creation) selects the base body
//! sprite. It never restricts clothing: every item fits both bodies. A body only comes
//! with a starting *preset* (`preset` lines in wardrobe.txt) that can be changed freely.

use crate::data::WardrobeCatalog;
use std::fmt::Write;

pub const SLOT_COUNT: usize = 14;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Slot {
    Skin = 0,
    Hairstyle,
    Haircolor,
    Eyes,
    Expression,
    Top,
    Bottom,
    Dress,
    Shoes,
    Hat,
    Glasses,
    Backpack,
    Accessory,
    Body,
}

impl Slot {
    pub const ALL: [Slot; SLOT_COUNT] = [
        Slot::Skin,
        Slot::Hairstyle,
        Slot::Haircolor,
        Slot::Eyes,
        Slot::Expression,
        Slot::Top,
        Slot::Bottom,
        Slot::Dress,
        Slot::Shoes,
        Slot::Hat,
        Slot::Glasses,
        Slot::Backpack,
        Slot::Accessory,
        Slot::Body,
    ];

    pub fn parse(s: &str) -> Option<Slot> {
        Slot::ALL.into_iter().find(|x| x.name() == s)
    }

    pub fn name(self) -> &'static str {
        match self {
            Slot::Skin => "skin",
            Slot::Hairstyle => "hairstyle",
            Slot::Haircolor => "haircolor",
            Slot::Eyes => "eyes",
            Slot::Expression => "expression",
            Slot::Top => "top",
            Slot::Bottom => "bottom",
            Slot::Dress => "dress",
            Slot::Shoes => "shoes",
            Slot::Hat => "hat",
            Slot::Glasses => "glasses",
            Slot::Backpack => "backpack",
            Slot::Accessory => "accessory",
            Slot::Body => "body",
        }
    }

    /// Slots that can be left empty.
    pub fn optional(self) -> bool {
        matches!(self, Slot::Dress | Slot::Hat | Slot::Glasses | Slot::Backpack | Slot::Accessory)
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct Outfit {
    pub items: [Option<u16>; SLOT_COUNT],
}

#[derive(Debug, PartialEq)]
pub enum WearError {
    UnknownItem,
    Locked,
    Required,
}

impl Outfit {
    pub fn defaults(cat: &WardrobeCatalog) -> Outfit {
        Outfit { items: cat.defaults }
    }

    /// Put on `id` (or `"none"`) in `slot`. `unlocked(id)` says whether a reward item is owned.
    pub fn wear(&mut self, cat: &WardrobeCatalog, slot: Slot, id: &str, unlocked: impl Fn(&str) -> bool) -> Result<(), WearError> {
        if id == "none" {
            if !slot.optional() {
                return Err(WearError::Required);
            }
            self.items[slot as usize] = None;
            return Ok(());
        }
        let idx = cat.find(slot, id).ok_or(WearError::UnknownItem)?;
        let item = &cat.items[idx as usize];
        if !item.start && !unlocked(&item.id) {
            return Err(WearError::Locked);
        }
        self.items[slot as usize] = Some(idx);
        // Choosing a top or bottom takes the dress off so the change is visible at once.
        if matches!(slot, Slot::Top | Slot::Bottom) {
            self.items[Slot::Dress as usize] = None;
        }
        Ok(())
    }

    /// Choose a body (boy / girl) and dress it in that body's starting preset.
    pub fn apply_preset(&mut self, cat: &WardrobeCatalog, body: &str) -> Result<(), WearError> {
        let b = cat.find(Slot::Body, body).ok_or(WearError::UnknownItem)?;
        self.items[Slot::Body as usize] = Some(b);
        for p in cat.presets.iter().filter(|p| p.body == body) {
            self.items[p.slot as usize] = p.item;
        }
        Ok(())
    }

    /// Repair an outfit loaded from an older or damaged save.
    pub fn sanitize(&mut self, cat: &WardrobeCatalog, unlocked: impl Fn(&str) -> bool) {
        for slot in Slot::ALL {
            let ok = match self.items[slot as usize] {
                Some(i) => cat
                    .items
                    .get(i as usize)
                    .map_or(false, |it| it.slot == slot && (it.start || unlocked(&it.id))),
                None => slot.optional(),
            };
            if !ok {
                self.items[slot as usize] = cat.defaults[slot as usize];
            }
        }
    }

    pub fn id<'a>(&self, cat: &'a WardrobeCatalog, slot: Slot) -> &'a str {
        match self.items[slot as usize] {
            Some(i) => &cat.items[i as usize].id,
            None => "none",
        }
    }

    /// `slot id` lines.
    pub fn describe(&self, cat: &WardrobeCatalog, out: &mut String) {
        for slot in Slot::ALL {
            let _ = writeln!(out, "{} {}", slot.name(), self.id(cat, slot));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::data::GameData;

    #[test]
    fn locked_items_need_unlocking() {
        let d = GameData::for_tests();
        let c = &d.wardrobe;
        let mut o = Outfit::defaults(c);
        assert_eq!(o.wear(c, Slot::Hat, "crown_flower", |_| false), Err(WearError::Locked));
        assert_eq!(o.wear(c, Slot::Hat, "crown_flower", |id| id == "crown_flower"), Ok(()));
        assert_eq!(o.id(c, Slot::Hat), "crown_flower");
        assert_eq!(o.wear(c, Slot::Hat, "jeans_blue", |_| true), Err(WearError::UnknownItem), "wrong slot");
    }

    #[test]
    fn dress_and_separates() {
        let d = GameData::for_tests();
        let c = &d.wardrobe;
        let mut o = Outfit::defaults(c);
        o.wear(c, Slot::Dress, "dress_sun", |_| false).unwrap();
        assert_eq!(o.id(c, Slot::Dress), "dress_sun");
        o.wear(c, Slot::Top, "hoodie_mint", |_| false).unwrap();
        assert_eq!(o.id(c, Slot::Dress), "none");
        assert_eq!(o.wear(c, Slot::Shoes, "none", |_| false), Err(WearError::Required));
    }

    #[test]
    fn sanitize_repairs_bad_indices() {
        let d = GameData::for_tests();
        let c = &d.wardrobe;
        let mut o = Outfit::defaults(c);
        o.items[Slot::Hat as usize] = Some(9999);
        o.items[Slot::Skin as usize] = None;
        let hat_locked = c.find(Slot::Hat, "crown_flower").unwrap();
        o.items[Slot::Glasses as usize] = Some(hat_locked); // wrong slot
        o.sanitize(c, |_| false);
        assert_eq!(o, Outfit::defaults(c));
    }
}
