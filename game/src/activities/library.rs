//! Persistent story steps and the library's picture sequencing activities.
use std::fmt::Write;

use crate::core::game_state::Game;
use crate::emit;

struct Book {
    id: &'static str,
    key: &'static str,
    pages: [&'static str; 3],
    word: &'static str,
    object: &'static str,
}

const BOOKS: [Book; 2] = [
    Book {
        id: "lantern",
        key: "library-lantern",
        pages: ["rain", "light", "friend"],
        word: "lantern",
        object: "umbrella",
    },
    Book {
        id: "seed",
        key: "library-seed",
        pages: ["plant", "water", "grow"],
        word: "seed",
        object: "can",
    },
];

const SHELF: [&str; 3] = ["red", "green", "blue"];
const SHELF_KEY: &str = "library-shelf";
const WORD: u16 = 3;
const ORDER: u16 = 4;
const FIND: u16 = 7;
const DONE: u16 = 8;

impl Game {
    pub(crate) fn library_command(&mut self, op: &str, id: &str, arg: &str, out: &mut String) {
        if op == "list" {
            for book in &BOOKS {
                let stage = self.progress.value(book.key).min(DONE);
                let _ = writeln!(out, "book {} {stage} {}", book.id, book.pages.join(" "));
            }
            let _ = writeln!(out, "shelf {}", self.progress.value(SHELF_KEY).min(3));
            return;
        }
        if self.scene_name() != "library" || self.transition.active() {
            out.push_str("err unavailable\n");
            return;
        }
        if op == "shelve" {
            let completed = self.progress.value(SHELF_KEY) as usize;
            let Some(next) = super::sequence::next(&SHELF, completed, &id) else {
                out.push_str("err retry\n");
                return;
            };
            self.progress.set_value(SHELF_KEY, next as u16);
            self.mark_dirty();
            emit!(self.events, "sfx collect");
            out.push_str("ok\n");
            return;
        }
        let Some(book) = BOOKS.iter().find(|book| book.id == id) else {
            out.push_str("err unavailable\n");
            return;
        };
        let stage = self.progress.value(book.key);
        if op == "reread" && stage == DONE {
            self.progress.set_value(book.key, 0);
            self.mark_dirty();
            out.push_str("ok\n");
            return;
        }
        let correct = match op {
            "page" if stage < WORD => arg.parse::<u16>().ok() == Some(stage),
            "word" if stage == WORD => arg == book.word,
            "order" if (ORDER..FIND).contains(&stage) => {
                super::sequence::next(&book.pages, (stage - ORDER) as usize, &arg).is_some()
            }
            "find" if stage == FIND => arg == book.object,
            _ => {
                out.push_str("err unavailable\n");
                return;
            }
        };
        if !correct {
            out.push_str("err retry\n");
            return;
        }
        self.progress.set_value(book.key, stage + 1);
        if stage + 1 == DONE {
            self.progress.check(&self.data.rewards, &mut self.events);
            if let Some(friend) = self.following_friend() {
                let id = self.data.npcs[self.npcs[friend].def].id.clone();
                self.record_shared_memory(&id, "storytime");
            }
            emit!(self.events, "sfx cheer");
        } else if stage >= WORD {
            emit!(self.events, "sfx collect");
        }
        self.mark_dirty();
        out.push_str("ok\n");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::character::{movement::Dir, player::Target};
    use crate::core::{game_state::test_game, math::Vec2};

    fn cmd(game: &mut Game, text: &str) -> String {
        let mut out = String::new();
        game.command(text, &mut out);
        out
    }

    fn frames(game: &mut Game, seconds: usize) {
        for _ in 0..seconds * 60 {
            game.frame(1000.0 / 60.0);
        }
    }

    #[test]
    fn story_and_shelf_resume_and_library_visit_preserves_a_companion() {
        let mut game = test_game();
        let town = game.data.scene_index("town").unwrap();
        let library = game.data.scene_index("library").unwrap();
        game.enter_scene(town, Vec2::tile_center(11, 24), Dir::Down);
        assert_eq!(
            cmd(&mut game, "library page lantern 0"),
            "err unavailable\n"
        );
        let amelia = game
            .npcs
            .iter()
            .position(|npc| game.data.npcs[npc.def].id == "amelia")
            .unwrap();
        game.go_to_target(Target::Npc(amelia));
        assert_eq!(game.talking_to, Some(amelia));
        assert_eq!(cmd(&mut game, "friends invite"), "ok\n");
        cmd(&mut game, &format!("dialogue end {amelia} -"));
        let door = game
            .scene
            .props
            .iter()
            .position(|p| game.data.props[p.kind].id == "house_library")
            .unwrap();
        game.go_to_target(Target::Prop(door));
        frames(&mut game, 25);
        assert_eq!(game.scene_name(), "library");
        assert_eq!(game.npcs[amelia].scene, Some(library));
        assert_eq!(game.following_friend(), Some(amelia));

        assert_eq!(cmd(&mut game, "library page lantern 1"), "err retry\n");
        for input in [
            "library page lantern 0",
            "library page lantern 1",
            "library page lantern 2",
            "library word lantern lantern",
            "library order lantern rain",
            "library shelve red",
        ] {
            assert_eq!(cmd(&mut game, input), "ok\n", "{input}");
        }
        assert_eq!(
            cmd(&mut game, "library order lantern friend"),
            "err retry\n"
        );
        assert_eq!(cmd(&mut game, "library shelve blue"), "err retry\n");
        let mut save = String::new();
        game.export_save(&mut save);
        let mut restored = test_game();
        restored.import_save(&save).unwrap();
        assert!(cmd(&mut restored, "library list").contains("book lantern 5 rain light friend"));
        assert!(cmd(&mut restored, "library list").contains("shelf 1"));

        for input in [
            "library order lantern light",
            "library order lantern friend",
            "library find lantern umbrella",
            "library shelve green",
            "library shelve blue",
        ] {
            assert_eq!(cmd(&mut game, input), "ok\n", "{input}");
        }
        assert_eq!(
            cmd(&mut game, "friends memories"),
            "memory amelia storytime\n"
        );
        assert_eq!(
            cmd(&mut game, "library find lantern umbrella"),
            "err unavailable\n"
        );
        game.exit_to_town();
        frames(&mut game, 6);
        assert_eq!(game.scene_name(), "town");
        assert_eq!(game.npcs[amelia].scene, Some(town));
        assert_eq!(game.following_friend(), Some(amelia));
    }
}
