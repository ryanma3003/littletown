//! Parent-selected learning level. The game never infers a child's age from play;
//! within a level, content grows gently with practice (see `puzzles.rs`).

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Level {
    /// Ages 3–4 (default): two big choices, one-step tasks, lots of hints.
    Little = 1,
    /// Age 5: three choices, multi-step cooking, picture–word matching.
    Growing = 2,
    /// Ages 6–7: four choices, simple addition, word reading.
    Big = 3,
}

impl Level {
    pub fn from_u8(v: u8) -> Option<Level> {
        Some(match v {
            1 => Level::Little,
            2 => Level::Growing,
            3 => Level::Big,
            _ => return None,
        })
    }

    pub fn choices(self) -> usize {
        match self {
            Level::Little => 2,
            Level::Growing => 3,
            Level::Big => 4,
        }
    }

    pub fn rounds(self) -> u8 {
        match self {
            Level::Little => 3,
            Level::Growing => 4,
            Level::Big => 5,
        }
    }

    /// Wrong tries before the correct answer starts to glow.
    pub fn hint_after(self) -> u8 {
        match self {
            Level::Little => 1,
            Level::Growing => 2,
            Level::Big => 2,
        }
    }

    /// How many customers may wait in the cafe at once.
    pub fn max_customers(self) -> usize {
        match self {
            Level::Little => 1,
            _ => 2,
        }
    }
}
