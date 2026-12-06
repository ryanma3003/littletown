//! Learning activities: question generation and gentle answer checking.
//!
//! A session is a few rounds of one category at the parent-selected [`Level`]. Within a
//! level, content widens slowly with practice (e.g. counting to 3, then to 5). Wrong
//! answers only ever produce "let's try again" and, after a try or two, a glowing hint.
//!
//! Questions are described to JS as picture ids (`balloon.red`, `animal.cow`, …) and
//! localisation keys (`color.red`), so this module contains no display text.

use crate::core::rng::Rng;
use crate::education::difficulty::Level;
use crate::education::learning::Category;
use std::fmt::Write;

const COLORS: [&str; 8] = ["red", "orange", "yellow", "green", "blue", "purple", "pink", "brown"];
const COLOR_THINGS: [&str; 3] = ["balloon", "car", "flower"];
const NATURAL: [(&str, [&str; 2]); 8] = [
    ("red", ["obj.strawberry", "obj.ladybug"]),
    ("orange", ["obj.carrot", "obj.pumpkin"]),
    ("yellow", ["obj.banana", "obj.sun"]),
    ("green", ["obj.leaf", "obj.frog"]),
    ("blue", ["obj.blueberry", "obj.whale"]),
    ("purple", ["obj.grapes", "obj.eggplant"]),
    ("pink", ["obj.pig", "obj.flamingo"]),
    ("brown", ["obj.acorn", "obj.teddy"]),
];
const SHAPES: [(&str, [&str; 3]); 4] = [
    ("circle", ["obj.ball", "obj.clock", "obj.cookie"]),
    ("square", ["obj.window", "obj.gift", "obj.cracker"]),
    ("triangle", ["obj.pizza", "obj.tent", "obj.cheese"]),
    ("rectangle", ["obj.door", "obj.book", "obj.bus"]),
];
const COUNT_OBJECTS: [&str; 6] = ["apple", "duck", "star", "fish", "flower", "ball"];
const ANIMALS: [(&str, &str); 12] = [
    ("cow", "farm"),
    ("dog", "house"),
    ("cat", "house"),
    ("duck", "pond"),
    ("sheep", "farm"),
    ("pig", "farm"),
    ("frog", "pond"),
    ("bird", "tree"),
    ("horse", "farm"),
    ("owl", "tree"),
    ("bee", "hive"),
    // Fish appear in picture and habitat rounds, since the fishbowl cue is water movement.
    ("fish", "pond"),
];
const HABITATS: [&str; 5] = ["farm", "pond", "tree", "hive", "house"];
const WORDS: [(&str, &str); 12] = [
    ("cat", "animal.cat"),
    ("dog", "animal.dog"),
    ("fish", "animal.fish"),
    ("sun", "obj.sun"),
    ("ball", "obj.ball"),
    ("cup", "obj.cup"),
    ("hat", "obj.hat"),
    ("bus", "obj.bus"),
    ("tree", "obj.tree"),
    ("moon", "obj.moon"),
    ("star", "obj.star"),
    ("apple", "obj.apple"),
];
const HYGIENE: [(&str, &str); 7] = [
    ("need.wash_hands", "tool.soap"),
    ("need.brush_teeth", "tool.toothbrush"),
    ("need.dry_hands", "tool.towel"),
    ("need.comb_hair", "tool.comb"),
    ("need.bath", "obj.bath"),
    ("need.sleep", "obj.bed"),
    ("need.breakfast", "obj.breakfast"),
];
const FEELINGS: [(&str, &str); 5] = [
    ("scene.lost_ball", "face.sad"),
    ("scene.birthday", "face.happy"),
    ("scene.fell_down", "face.sad"),
    ("scene.surprise_gift", "face.surprised"),
    ("scene.bedtime", "face.sleepy"),
];
const FACES: [&str; 4] = ["face.happy", "face.sad", "face.surprised", "face.sleepy"];
const KINDNESS: [(&str, &str); 4] = [
    ("scene.fell_down", "act.help"),
    ("need.share_snack", "act.share"),
    ("need.friend_sad", "act.hug"),
    ("need.new_friend", "act.wave"),
];
const ACTS: [&str; 5] = ["act.help", "act.share", "act.hug", "act.wave", "act.ignore"];
const PETS: [&str; 4] = ["kitten", "puppy", "bunny", "chick"];
const CARE_TOOLS: [&str; 6] =
    ["tool.soap", "tool.stethoscope", "tool.sponge", "tool.bandage", "tool.waterbowl", "tool.heart"];

#[derive(Clone, Debug, PartialEq)]
pub struct Question {
    pub variant: &'static str,
    /// Localisation keys used to fill the spoken/written instruction.
    pub params: Vec<String>,
    /// Picture ids shown as the question (may be empty).
    pub prompt: Vec<String>,
    pub choices: Vec<String>,
    pub correct: usize,
    /// Identity of the target, used to avoid asking the same thing twice in a row.
    target: String,
}

#[derive(Debug, PartialEq)]
pub enum Answer {
    Correct { done: bool },
    Retry { hint: Option<usize> },
}

#[derive(Debug)]
pub struct PuzzleSession {
    pub category: Category,
    pub level: Level,
    /// Completed activities in this category before this session (drives gentle growth).
    pub practice: u16,
    pub round: u8,
    pub total: u8,
    pub tries: u8,
    pub question: Question,
    /// Clinic patient for `Care` sessions.
    pub pet: &'static str,
    farm_sounds: Option<[crate::activities::farm_care::Animal; 3]>,
}

impl PuzzleSession {
    pub fn new(category: Category, level: Level, practice: u16, rng: &mut Rng) -> PuzzleSession {
        Self::start(category, level, practice, None, rng)
    }

    pub fn farm_sounds(level: Level, rng: &mut Rng) -> Self {
        let mut animals = crate::activities::farm_care::Animal::ALL;
        rng.shuffle(&mut animals);
        Self::start(Category::Animals, level, 0, Some(animals), rng)
    }

    fn start(category: Category, level: Level, practice: u16,
        farm_sounds: Option<[crate::activities::farm_care::Animal; 3]>, rng: &mut Rng) -> Self {
        let pet = *rng.pick(&PETS);
        let total = if let Some(animals) = farm_sounds { animals.len() as u8 }
            else if category == Category::Care { care_steps(level).len() as u8 } else { level.rounds() };
        let mut s = PuzzleSession {
            category,
            level,
            practice,
            round: 0,
            total,
            tries: 0,
            question: Question {
                variant: "",
                params: Vec::new(),
                prompt: Vec::new(),
                choices: Vec::new(),
                correct: 0,
                target: String::new(),
            },
            pet,
            farm_sounds,
        };
        s.question = s.generate(rng);
        s
    }

    pub fn answer(&mut self, choice: usize, rng: &mut Rng) -> Answer {
        if choice == self.question.correct {
            self.round += 1;
            self.tries = 0;
            if self.round >= self.total {
                return Answer::Correct { done: true };
            }
            // Avoid repeating the previous target.
            let mut q = self.generate(rng);
            for _ in 0..4 {
                if q.target != self.question.target {
                    break;
                }
                q = self.generate(rng);
            }
            self.question = q;
            Answer::Correct { done: false }
        } else {
            self.tries = self.tries.saturating_add(1);
            let hint = (self.tries >= self.level.hint_after()).then_some(self.question.correct);
            Answer::Retry { hint }
        }
    }

    pub fn describe(&self, out: &mut String) {
        let q = &self.question;
        let _ = writeln!(out, "category {}", self.category.name());
        let _ = writeln!(out, "variant {}", q.variant);
        let _ = writeln!(out, "level {}", self.level as u8);
        write_list(out, "params", &q.params);
        write_list(out, "prompt", &q.prompt);
        write_list(out, "choices", &q.choices);
        let _ = writeln!(out, "round {} {}", self.round + 1, self.total);
        if self.category == Category::Care {
            let _ = writeln!(out, "pet {}", self.pet);
        }
    }

    fn generate(&self, rng: &mut Rng) -> Question {
        let n = self.level.choices();
        let r = self.round as usize;
        if let Some(animals) = self.farm_sounds {
            let animal = animals[r].id();
            let pool: Vec<_> = animals.iter().map(|item| format!("animal.{}", item.id())).collect();
            return q("sound", vec![], vec![format!("sound.{animal}")],
                options(rng, &format!("animal.{animal}"), &pool, n.min(pool.len())), animal.into());
        }
        match self.category {
            Category::Colors => colors(self.level, self.practice, r, n, rng),
            Category::Shapes => shapes(self.level, r, n, rng),
            Category::Numbers => numbers(self.level, self.practice, n, rng),
            Category::Animals => animals(self.level, self.practice, r, n, rng),
            Category::Letters => letters(self.level, self.practice, r, n, rng),
            Category::Life => life(self.level, r, n, rng),
            Category::Care => care(self.level, self.pet, r, n, rng),
        }
    }
}

impl PuzzleSession {
    /// Care for a specific clinic patient (the basket the child tapped).
    pub fn set_pet(&mut self, name: &str, rng: &mut Rng) {
        if let Some(p) = PETS.iter().find(|p| **p == name) {
            self.pet = p;
            self.question = self.generate(rng);
        }
    }
}

/// Bit used to remember which clinic pets were cared for.
pub fn pet_bit(name: &str) -> Option<u8> {
    PETS.iter().position(|p| *p == name).map(|i| 1u8 << i)
}

fn write_list(out: &mut String, key: &str, v: &[String]) {
    out.push_str(key);
    if v.is_empty() {
        out.push_str(" -");
    }
    for s in v {
        out.push(' ');
        out.push_str(s);
    }
    out.push('\n');
}

/// `n` distinct options containing `answer`, shuffled; returns (options, index of answer).
fn options(rng: &mut Rng, answer: &str, pool: &[String], n: usize) -> (Vec<String>, usize) {
    let mut others: Vec<&String> = pool.iter().filter(|p| p.as_str() != answer).collect();
    rng.shuffle(&mut others);
    let mut v: Vec<String> = others.into_iter().take(n.saturating_sub(1)).cloned().collect();
    v.push(answer.to_string());
    rng.shuffle(&mut v);
    let idx = v.iter().position(|s| s == answer).unwrap_or(0);
    (v, idx)
}

fn q(variant: &'static str, params: Vec<String>, prompt: Vec<String>, (choices, correct): (Vec<String>, usize), target: String) -> Question {
    Question { variant, params, prompt, choices, correct, target }
}

fn colors(level: Level, practice: u16, round: usize, n: usize, rng: &mut Rng) -> Question {
    // Little ones start with the four clearest colours, then meet the rest.
    const FIRST_FOUR: [&str; 4] = ["red", "yellow", "blue", "green"];
    let palette: &[&str] = if level == Level::Little && practice < 2 { &FIRST_FOUR } else { &COLORS };
    let c = *rng.pick(palette);
    let variant = match level {
        Level::Little => "find",
        Level::Growing => "match",
        Level::Big => {
            if round % 2 == 0 {
                "odd"
            } else {
                "match"
            }
        }
    };
    match variant {
        "find" => {
            let thing = *rng.pick(&COLOR_THINGS);
            let pool: Vec<String> = palette.iter().map(|k| format!("{thing}.{k}")).collect();
            let ans = format!("{thing}.{c}");
            q("find", vec![format!("color.{c}")], vec![format!("swatch.{c}")], options(rng, &ans, &pool, n), c.into())
        }
        "match" => {
            let (_, objs) = NATURAL.iter().find(|(k, _)| *k == c).unwrap();
            let ans = rng.pick(objs).to_string();
            // one object per other colour so no distractor shares the colour
            let pool: Vec<String> =
                NATURAL.iter().filter(|(k, _)| *k != c).map(|(_, o)| rng.pick(o).to_string()).collect();
            q("match", vec![format!("color.{c}")], vec![format!("swatch.{c}")], options(rng, &ans, &pool, n), c.into())
        }
        _ => {
            // Odd one out: three things share a colour, one does not.
            let mut other = *rng.pick(&COLORS);
            while other == c {
                other = *rng.pick(&COLORS);
            }
            let mut same: Vec<String> = COLOR_THINGS.iter().map(|t| format!("{t}.{c}")).collect();
            same.push(NATURAL.iter().find(|(k, _)| *k == c).unwrap().1[0].to_string());
            rng.shuffle(&mut same);
            let odd = format!("{}.{other}", rng.pick(&COLOR_THINGS));
            let mut v: Vec<String> = same.into_iter().take(n - 1).collect();
            v.push(odd.clone());
            rng.shuffle(&mut v);
            let idx = v.iter().position(|s| *s == odd).unwrap();
            q("odd", vec![format!("color.{c}")], vec![], (v, idx), format!("odd{c}"))
        }
    }
}

fn shapes(level: Level, round: usize, n: usize, rng: &mut Rng) -> Question {
    let (shape, objs) = *rng.pick(&SHAPES);
    let shape_ids: Vec<String> = SHAPES.iter().map(|(s, _)| format!("shape.{s}")).collect();
    let variant = match level {
        Level::Little => "find",
        Level::Growing => "object",
        Level::Big => {
            if round % 2 == 0 {
                "object"
            } else {
                "shape_of"
            }
        }
    };
    match variant {
        "find" => {
            // Same shape, different colours, so the child matches by shape.
            let mut colors = COLORS;
            rng.shuffle(&mut colors);
            let ans = format!("shape.{shape}");
            let (mut v, idx) = options(rng, &ans, &shape_ids, n);
            for (i, s) in v.iter_mut().enumerate() {
                s.push('.');
                s.push_str(colors[i]);
            }
            q("find", vec![format!("shape.{shape}")], vec![format!("shape.{shape}")], (v, idx), shape.into())
        }
        "object" => {
            let ans = rng.pick(&objs).to_string();
            let pool: Vec<String> =
                SHAPES.iter().filter(|(s, _)| *s != shape).map(|(_, o)| rng.pick(o).to_string()).collect();
            q("object", vec![format!("shape.{shape}")], vec![format!("shape.{shape}")], options(rng, &ans, &pool, n), shape.into())
        }
        _ => {
            let obj = rng.pick(&objs).to_string();
            let ans = format!("shape.{shape}");
            q("shape_of", vec![], vec![obj], options(rng, &ans, &shape_ids, n), shape.into())
        }
    }
}

fn numbers(level: Level, practice: u16, n: usize, rng: &mut Rng) -> Question {
    let obj = *rng.pick(&COUNT_OBJECTS);
    match level {
        Level::Little => {
            let max = if practice < 3 { 3 } else { 5 };
            let k = rng.range(1, max);
            let pool: Vec<String> = (1..=max).map(|i| format!("num.{i}")).collect();
            let ans = format!("num.{k}");
            q("count", vec![format!("objs.{obj}")], vec![format!("group.{obj}.{k}")], options(rng, &ans, &pool, n), k.to_string())
        }
        Level::Growing => {
            let max = if practice < 3 { 5 } else { 7 };
            let k = rng.range(1, max);
            let pool: Vec<String> = (1..=max).map(|i| format!("group.{obj}.{i}")).collect();
            let ans = format!("group.{obj}.{k}");
            q("quantity", vec![format!("num.{k}")], vec![format!("num.{k}")], options(rng, &ans, &pool, n), k.to_string())
        }
        Level::Big => {
            let top = if practice < 3 { 4 } else { 5 };
            let a = rng.range(1, top);
            let b = rng.range(1, top);
            let s = a + b;
            let lo = (s - 3).max(1);
            let pool: Vec<String> = (lo..=(lo + 6).min(10)).map(|i| format!("num.{i}")).collect();
            let ans = format!("num.{s}");
            q(
                "add",
                vec![format!("num.{a}"), format!("num.{b}")],
                vec![format!("group.{obj}.{a}"), "op.plus".into(), format!("group.{obj}.{b}")],
                options(rng, &ans, &pool, n),
                format!("{a}+{b}"),
            )
        }
    }
}

fn animals(level: Level, practice: u16, round: usize, n: usize, rng: &mut Rng) -> Question {
    let span = if level == Level::Little && practice < 3 { 6 } else { ANIMALS.len() };
    let variant = match level {
        Level::Little => "sound",
        Level::Growing => {
            if round % 2 == 0 {
                "sound"
            } else {
                "home"
            }
        }
        Level::Big => {
            if round % 2 == 0 {
                "home"
            } else {
                "name"
            }
        }
    };
    let eligible = if variant == "sound" && span == ANIMALS.len() { span - 1 } else { span };
    let (a, home) = *rng.pick(&ANIMALS[..eligible]);
    let animal_ids: Vec<String> = ANIMALS[..eligible].iter().map(|(x, _)| format!("animal.{x}")).collect();
    match variant {
        "sound" => {
            let ans = format!("animal.{a}");
            q("sound", vec![], vec![format!("sound.{a}")], options(rng, &ans, &animal_ids, n), a.into())
        }
        "home" => {
            let pool: Vec<String> = HABITATS.iter().map(|h| format!("habitat.{h}")).collect();
            let ans = format!("habitat.{home}");
            q("home", vec![format!("animal.{a}")], vec![format!("animal.{a}")], options(rng, &ans, &pool, n), a.into())
        }
        _ => {
            let pool: Vec<String> = ANIMALS.iter().map(|(x, _)| format!("word.{x}")).collect();
            let ans = format!("word.{a}");
            q("name", vec![], vec![format!("animal.{a}")], options(rng, &ans, &pool, n), a.into())
        }
    }
}

fn letters(level: Level, practice: u16, round: usize, n: usize, rng: &mut Rng) -> Question {
    let span = if practice < 3 { 10 } else { 26 };
    let letter = (b'A' + rng.below(span) as u8) as char;
    let pool_upper: Vec<String> = (0..span as u8).map(|i| format!("letter.{}", (b'A' + i) as char)).collect();
    let variant = match level {
        Level::Little => "find",
        Level::Growing => {
            if round % 2 == 0 {
                "word_picture"
            } else {
                "find"
            }
        }
        Level::Big => {
            if round % 2 == 0 {
                "picture_word"
            } else {
                "case"
            }
        }
    };
    match variant {
        "find" => {
            let ans = format!("letter.{letter}");
            q("find", vec![], vec![ans.clone()], options(rng, &ans, &pool_upper, n), letter.to_string())
        }
        "case" => {
            let lower = letter.to_ascii_lowercase();
            let pool: Vec<String> = (0..span as u8).map(|i| format!("letter.{}", (b'a' + i) as char)).collect();
            let ans = format!("letter.{lower}");
            q("case", vec![], vec![format!("letter.{letter}")], options(rng, &ans, &pool, n), letter.to_string())
        }
        "word_picture" => {
            let (w, pic) = *rng.pick(&WORDS);
            let pool: Vec<String> = WORDS.iter().map(|(_, p)| p.to_string()).collect();
            q("word_picture", vec![format!("word.{w}")], vec![format!("word.{w}")], options(rng, pic, &pool, n), w.into())
        }
        _ => {
            let (w, pic) = *rng.pick(&WORDS);
            let pool: Vec<String> = WORDS.iter().map(|(x, _)| format!("word.{x}")).collect();
            let ans = format!("word.{w}");
            q("picture_word", vec![], vec![pic.to_string()], options(rng, &ans, &pool, n), w.into())
        }
    }
}

fn life(level: Level, round: usize, n: usize, rng: &mut Rng) -> Question {
    match round % 3 {
        0 => {
            let (need, ans) = *rng.pick(&HYGIENE);
            let pool: Vec<String> = HYGIENE.iter().map(|(_, a)| a.to_string()).collect();
            q("hygiene", vec![need.into()], vec![], options(rng, ans, &pool, n), need.into())
        }
        1 => {
            let (scene, face) = *rng.pick(&FEELINGS);
            let pool: Vec<String> = FACES.iter().map(|f| f.to_string()).collect();
            q("feelings", vec![], vec![scene.into()], options(rng, face, &pool, n.min(FACES.len())), scene.into())
        }
        _ => {
            let (situation, act) = *rng.pick(&KINDNESS);
            // Little ones always get the clear contrast "kind action" vs "walk away".
            let pool: Vec<String> = if level == Level::Little {
                vec!["act.ignore".into()]
            } else {
                ACTS.iter().map(|a| a.to_string()).collect()
            };
            let prompt = if situation.starts_with("scene.") { vec![situation.to_string()] } else { vec![] };
            q("kind", vec![situation.into()], prompt, options(rng, act, &pool, n), situation.into())
        }
    }
}

fn care_steps(level: Level) -> &'static [usize] {
    match level {
        Level::Little => &[0, 1, 3, 5],
        Level::Growing => &[0, 1, 2, 3, 5],
        Level::Big => &[0, 1, 2, 3, 4, 5],
    }
}

fn care(level: Level, pet: &str, round: usize, n: usize, rng: &mut Rng) -> Question {
    let steps = care_steps(level);
    let tool = CARE_TOOLS[steps[round.min(steps.len() - 1)]];
    let pool: Vec<String> = CARE_TOOLS.iter().map(|t| t.to_string()).collect();
    let step_key = format!("care.{}", tool.trim_start_matches("tool."));
    q("care", vec![step_key, format!("pet.{pet}")], vec![format!("pet.{pet}.sad")], options(rng, tool, &pool, n), tool.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn all_levels() -> [Level; 3] {
        [Level::Little, Level::Growing, Level::Big]
    }

    #[test]
    fn every_question_is_well_formed() {
        let mut rng = Rng::new(42);
        for cat in Category::ALL {
            for level in all_levels() {
                for practice in [0u16, 5] {
                    for _ in 0..40 {
                        let mut s = PuzzleSession::new(cat, level, practice, &mut rng);
                        loop {
                            let qq = &s.question;
                            assert!(!qq.choices.is_empty(), "{cat:?} {level:?}");
                            assert!(qq.choices.len() <= level.choices());
                            assert!(qq.correct < qq.choices.len());
                            let mut sorted = qq.choices.clone();
                            sorted.sort();
                            sorted.dedup();
                            assert_eq!(sorted.len(), qq.choices.len(), "duplicate choices {:?}", qq.choices);
                            let c = qq.correct;
                            if let Answer::Correct { done: true } = s.answer(c, &mut rng) {
                                break;
                            }
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn little_level_has_two_choices_and_hints_after_one_try() {
        let mut rng = Rng::new(7);
        let mut s = PuzzleSession::new(Category::Colors, Level::Little, 0, &mut rng);
        assert_eq!(s.question.choices.len(), 2);
        let wrong = 1 - s.question.correct;
        assert_eq!(s.answer(wrong, &mut rng), Answer::Retry { hint: Some(s.question.correct) });
        // still the same round, nothing lost
        assert_eq!(s.round, 0);
    }

    #[test]
    fn counting_answers_match_the_group() {
        let mut rng = Rng::new(3);
        for _ in 0..50 {
            let s = PuzzleSession::new(Category::Numbers, Level::Little, 0, &mut rng);
            let k: u32 = s.question.prompt[0].rsplit('.').next().unwrap().parse().unwrap();
            assert!((1..=3).contains(&k), "little ones count to 3 at first");
            assert_eq!(s.question.choices[s.question.correct], format!("num.{k}"));
        }
    }

    #[test]
    fn addition_is_correct() {
        let mut rng = Rng::new(9);
        for _ in 0..50 {
            let s = PuzzleSession::new(Category::Numbers, Level::Big, 0, &mut rng);
            let a: i32 = s.question.params[0][4..].parse().unwrap();
            let b: i32 = s.question.params[1][4..].parse().unwrap();
            assert_eq!(s.question.choices[s.question.correct], format!("num.{}", a + b));
        }
    }

    #[test]
    fn fish_appears_in_picture_rounds_and_stays_out_of_sound_rounds() {
        let mut rng = Rng::new(11);
        let mut fish_in_pictures = false;
        for _ in 0..100 {
            let sound = animals(Level::Growing, 6, 0, 4, &mut rng);
            assert_ne!(sound.target, "fish");
            assert!(sound.choices.iter().all(|choice| choice != "animal.fish"));
            let picture = animals(Level::Big, 6, 1, 4, &mut rng);
            fish_in_pictures |= picture.target == "fish";
        }
        assert!(fish_in_pictures);
    }

    #[test]
    fn care_session_follows_the_step_order() {
        let mut rng = Rng::new(1);
        let mut s = PuzzleSession::new(Category::Care, Level::Little, 0, &mut rng);
        assert_eq!(s.total, 4);
        assert_eq!(s.question.choices[s.question.correct], "tool.soap", "always wash hands first");
        let c = s.question.correct;
        s.answer(c, &mut rng);
        assert_eq!(s.question.choices[s.question.correct], "tool.stethoscope");
    }
}
