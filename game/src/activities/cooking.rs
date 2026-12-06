//! Data-driven cooking. Recipes come from `recipes.txt`; this module only knows about
//! containers, ingredients (by index) and preparation steps, so new recipes never need code.
//!
//! Children are never told a dish is wrong: [`judge`] returns `Perfect`, `Other` (another
//! known recipe) or `New` (a creation of their own) and all three are celebrated.

use crate::data::RecipeBook;
use crate::education::difficulty::Level;
use std::fmt::Write;

pub const STEP_CUT: u8 = 1;
pub const STEP_MIX: u8 = 2;
pub const STEP_COOK: u8 = 4;
const STEP_NAMES: [(u8, &str); 3] = [(STEP_CUT, "cut"), (STEP_MIX, "mix"), (STEP_COOK, "cook")];
pub const MAX_ITEMS: usize = 6;

pub fn parse_steps(s: &str) -> Option<u8> {
    if s == "-" {
        return Some(0);
    }
    let mut mask = 0;
    for part in s.split(',') {
        mask |= step_bit(part)?;
    }
    Some(mask)
}

pub fn step_bit(name: &str) -> Option<u8> {
    STEP_NAMES.iter().find(|(_, n)| *n == name).map(|(b, _)| *b)
}

/// Write steps as `cut,mix` (or `-` when empty).
pub fn write_steps(out: &mut String, mask: u8) {
    let mut first = true;
    for (bit, name) in STEP_NAMES {
        if mask & bit != 0 {
            if !first {
                out.push(',');
            }
            out.push_str(name);
            first = false;
        }
    }
    if first {
        out.push('-');
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Container {
    LooseProduce(&'static str),
    /// A teaching-plot carrot, with its basket visit recorded.
    FarmCarrot(bool),
    Toy(&'static str),
    Board,
    Bowl,
    Pan,
    Pot,
}

impl Container {
    pub const ALL: [Container; 4] = [Container::Board, Container::Bowl, Container::Pan, Container::Pot];

    pub fn parse(s: &str) -> Option<Container> {
        Container::ALL.into_iter().find(|c| c.name() == s)
    }

    pub fn name(self) -> &'static str {
        match self {
            Container::Toy(_) => "toy",
            Container::LooseProduce(_) | Container::FarmCarrot(_) => "produce",
            Container::Board => "board",
            Container::Bowl => "bowl",
            Container::Pan => "pan",
            Container::Pot => "pot",
        }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct Dish {
    pub container: Container,
    /// Ingredient indices in the order they were added (duplicates allowed).
    pub items: Vec<u8>,
    pub steps: u8,
}

impl Dish {
    pub fn is_prepared_food(&self) -> bool {
        !matches!(self.container, Container::LooseProduce(_) | Container::FarmCarrot(_) | Container::Toy(_))
    }

    pub fn farm_carrot(&self) -> Option<bool> {
        match self.container {
            Container::FarmCarrot(basketed) => Some(basketed),
            _ => None,
        }
    }

    pub fn new(container: Container) -> Dish {
        Dish { container, items: Vec::with_capacity(MAX_ITEMS), steps: 0 }
    }

    /// `board bread,strawberry cut` — the format JS uses to paint the dish.
    pub fn describe(&self, book: &RecipeBook, out: &mut String) {
        if let Container::LooseProduce(crop) | Container::Toy(crop) = self.container {
            out.push_str(self.container.name());
            out.push(' ');
            out.push_str(crop);
            out.push_str(" -");
            return;
        }
        if self.farm_carrot().is_some() {
            out.push_str("produce carrot -");
            return;
        }
        out.push_str(self.container.name());
        out.push(' ');
        if self.items.is_empty() {
            out.push('-');
        }
        for (i, &it) in self.items.iter().enumerate() {
            if i > 0 {
                out.push(',');
            }
            out.push_str(&book.ingredients[it as usize]);
        }
        out.push(' ');
        write_steps(out, self.steps);
    }

    /// Ingredient set as a bit mask (book is limited to 64 ingredients).
    fn set(&self) -> u64 {
        self.items.iter().fold(0u64, |m, &i| m | (1u64 << i))
    }
}

/// Which known recipe this dish is, if any: same container and the same set of ingredients.
/// Steps do not affect recognition (they only change how it looks).
pub fn recognise(book: &RecipeBook, dish: &Dish) -> Option<usize> {
    let set = dish.set();
    book.recipes.iter().position(|r| {
        r.container == dish.container && r.ingredients.iter().fold(0u64, |m, &i| m | (1u64 << i)) == set
    })
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Verdict {
    /// Exactly what the customer asked for.
    Perfect,
    /// A different known recipe ("Ooh, a fruit salad! I love surprises!").
    Other(usize),
    /// Something the child invented.
    New,
}

impl Verdict {
    pub fn name(self) -> &'static str {
        match self {
            Verdict::Perfect => "perfect",
            Verdict::Other(_) => "other",
            Verdict::New => "new",
        }
    }
}

pub fn judge(book: &RecipeBook, dish: &Dish, order: usize) -> Verdict {
    match recognise(book, dish) {
        Some(r) if r == order => Verdict::Perfect,
        Some(r) => Verdict::Other(r),
        None => Verdict::New,
    }
}

/// The counter workspace while the cooking screen is open.
#[derive(Debug)]
pub struct Kitchen {
    pub dish: Dish,
    /// Recipe the child is cooking for (the waiting customer's order), if any.
    pub order: Option<usize>,
    /// Index of the held crop in the draft. The hand owns it until plating.
    pub harvest: Option<usize>,
}

impl Default for Kitchen {
    fn default() -> Self {
        Kitchen { dish: Dish::new(Container::Board), order: None, harvest: None }
    }
}

impl Kitchen {
    pub fn start(&mut self, book: &RecipeBook, order: Option<usize>) {
        self.order = order;
        let container = order.map(|o| book.recipes[o].container).unwrap_or(Container::Board);
        self.clear();
        self.dish.container = container;
    }

    pub fn set_container(&mut self, c: Container) {
        self.dish.container = c;
    }

    pub fn add(&mut self, ingredient: u8) -> bool {
        if self.dish.items.len() >= MAX_ITEMS {
            return false;
        }
        self.dish.items.push(ingredient);
        true
    }

    pub fn remove_last(&mut self) {
        self.dish.items.pop();
        if self.harvest == Some(self.dish.items.len()) {
            self.harvest = None;
        }
    }

    pub fn add_harvest(&mut self, ingredient: u8) -> bool {
        if self.harvest.is_some() || !self.add(ingredient) {
            return false;
        }
        self.harvest = Some(self.dish.items.len() - 1);
        true
    }

    /// Steps only make sense once something is in the container.
    pub fn step(&mut self, bit: u8) -> bool {
        if self.dish.items.is_empty() {
            return false;
        }
        self.dish.steps |= bit;
        true
    }

    pub fn clear(&mut self) {
        self.harvest = None;
        self.dish.items.clear();
        self.dish.steps = 0;
    }

    /// Finish cooking; returns the dish to carry, or `None` if the container is empty.
    pub fn plate(&mut self) -> Option<Dish> {
        if self.dish.items.is_empty() {
            return None;
        }
        let dish = self.dish.clone();
        self.clear();
        Some(dish)
    }

    /// Ingredients offered on the shelf. Younger children get a short shelf containing
    /// what the order needs plus a couple of friendly alternatives; older children see more.
    pub fn shelf(&self, book: &RecipeBook, level: Level, out: &mut Vec<u8>) {
        out.clear();
        let Some(order) = self.order else {
            out.extend(0..book.ingredients.len() as u8);
            return;
        };
        let needed = &book.recipes[order].ingredients;
        let extras = match level {
            Level::Little => 2,
            Level::Growing => 4,
            Level::Big => usize::MAX,
        };
        let mut added = 0;
        for i in 0..book.ingredients.len() as u8 {
            if needed.contains(&i) {
                out.push(i);
            } else if added < extras {
                // spread extras through the list so the same ones don't always appear
                if (i as usize + order) % 2 == 0 || level == Level::Big {
                    out.push(i);
                    added += 1;
                }
            }
        }
    }

    /// Text state for the cooking screen.
    pub fn describe(&self, book: &RecipeBook, level: Level, out: &mut String) {
        let mut shelf = Vec::with_capacity(book.ingredients.len());
        self.shelf(book, level, &mut shelf);
        match self.order {
            Some(o) => {
                let r = &book.recipes[o];
                let _ = write!(out, "order {} {} ", r.id, r.container.name());
                for (i, &it) in r.ingredients.iter().enumerate() {
                    if i > 0 {
                        out.push(',');
                    }
                    out.push_str(&book.ingredients[it as usize]);
                }
                out.push(' ');
                write_steps(out, r.steps);
                out.push('\n');
            }
            None => out.push_str("order -\n"),
        }
        out.push_str("dish ");
        self.dish.describe(book, out);
        out.push_str("\nshelf ");
        for (i, &it) in shelf.iter().enumerate() {
            if i > 0 {
                out.push(',');
            }
            out.push_str(&book.ingredients[it as usize]);
        }
        // Hints (glowing ingredients/steps) for younger children.
        let _ = write!(out, "\nhints {}\n", if level == Level::Big { 0 } else { 1 });
        if let Some(r) = recognise(book, &self.dish) {
            let _ = writeln!(out, "looks_like {}", book.recipes[r].id);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::data::GameData;

    fn dish(book: &RecipeBook, c: Container, items: &[&str]) -> Dish {
        Dish { container: c, items: items.iter().map(|i| book.ingredient(i).unwrap()).collect(), steps: 0 }
    }

    #[test]
    fn recognises_recipes_regardless_of_order_and_duplicates() {
        let d = GameData::for_tests();
        let b = &d.recipes;
        let fs = b.recipe("fruit_sandwich").unwrap();
        let x = dish(b, Container::Board, &["banana", "bread", "strawberry", "banana"]);
        assert_eq!(recognise(b, &x), Some(fs));
        assert_eq!(judge(b, &x, fs), Verdict::Perfect);
    }

    #[test]
    fn alternatives_are_never_failures() {
        let d = GameData::for_tests();
        let b = &d.recipes;
        let fs = b.recipe("fruit_sandwich").unwrap();
        let salad = dish(b, Container::Bowl, &["apple", "grapes", "banana", "strawberry"]);
        assert_eq!(judge(b, &salad, fs), Verdict::Other(b.recipe("fruit_salad").unwrap()));
        let odd = dish(b, Container::Pot, &["honey", "cheese"]);
        assert_eq!(judge(b, &odd, fs), Verdict::New);
        // Wrong container with right ingredients is a creation, not an error.
        let board_salad = dish(b, Container::Board, &["apple", "grapes", "banana", "strawberry"]);
        assert_eq!(judge(b, &board_salad, fs), Verdict::New);
    }

    #[test]
    fn kitchen_limits_and_steps() {
        let d = GameData::for_tests();
        let b = &d.recipes;
        let mut k = Kitchen::default();
        k.start(b, b.recipe("pancakes"));
        assert_eq!(k.dish.container, Container::Pan);
        assert!(!k.step(STEP_MIX), "nothing to mix yet");
        for _ in 0..MAX_ITEMS {
            assert!(k.add(0));
        }
        assert!(!k.add(0));
        assert!(k.step(STEP_MIX));
        let plated = k.plate().unwrap();
        assert_eq!(plated.steps, STEP_MIX);
        assert!(k.plate().is_none(), "kitchen is cleared after plating");
    }

    #[test]
    fn little_shelf_contains_everything_needed_and_few_extras() {
        let d = GameData::for_tests();
        let b = &d.recipes;
        let mut k = Kitchen::default();
        for (ri, r) in b.recipes.iter().enumerate() {
            k.start(b, Some(ri));
            let mut shelf = Vec::new();
            k.shelf(b, Level::Little, &mut shelf);
            for i in &r.ingredients {
                assert!(shelf.contains(i));
            }
            assert!(shelf.len() <= r.ingredients.len() + 2);
            k.shelf(b, Level::Big, &mut shelf);
            assert_eq!(shelf.len(), b.ingredients.len());
        }
    }

    #[test]
    fn steps_round_trip() {
        let mut s = String::new();
        write_steps(&mut s, parse_steps("mix,cut").unwrap());
        assert_eq!(s, "cut,mix");
        assert_eq!(parse_steps("-"), Some(0));
        assert_eq!(parse_steps("fry"), None);
    }
}
