//! Learning categories offered around town.

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Category {
    Colors,
    Shapes,
    Numbers,
    Animals,
    Letters,
    /// Hygiene, routines, feelings and kindness.
    Life,
    /// Animal clinic care sequence (counts towards `life`).
    Care,
}

impl Category {
    pub const ALL: [Category; 7] = [
        Category::Colors,
        Category::Shapes,
        Category::Numbers,
        Category::Animals,
        Category::Letters,
        Category::Life,
        Category::Care,
    ];

    pub fn parse(s: &str) -> Option<Category> {
        Category::ALL.into_iter().find(|c| c.name() == s)
    }

    pub fn name(self) -> &'static str {
        match self {
            Category::Colors => "colors",
            Category::Shapes => "shapes",
            Category::Numbers => "numbers",
            Category::Animals => "animals",
            Category::Letters => "letters",
            Category::Life => "life",
            Category::Care => "care",
        }
    }

    /// Progress counter that completing an activity of this category increments.
    pub fn counter(self) -> &'static str {
        match self {
            Category::Care => "life",
            c => c.name(),
        }
    }
}
