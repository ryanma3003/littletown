//! What happens when the player uses a prop. Parsed from `props.txt`.
use crate::education::learning::Category;

#[derive(Clone, Debug, PartialEq)]
pub enum Interaction {
    None,
    /// Building door leading into the named scene.
    Enter(String),
    Wardrobe,
    Cook,
    Book,
    Map,
    Wish,
    Deco,
    Activity(Category),
    Routine(Routine),
    Play(String),
    Sound(String),
}

/// Small everyday activities that play out directly in the world.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Routine {
    Sleep,
    Snack,
    Wash,
    Rest,
    Play,
    Hug,
    Stove,
    Bell,
    Picnic,
}

impl Routine {
    pub fn parse(s: &str) -> Option<Routine> {
        Some(match s {
            "sleep" => Routine::Sleep,
            "snack" => Routine::Snack,
            "wash" => Routine::Wash,
            "rest" => Routine::Rest,
            "play" => Routine::Play,
            "hug" => Routine::Hug,
            "stove" => Routine::Stove,
            "bell" => Routine::Bell,
            "picnic" => Routine::Picnic,
            _ => return None,
        })
    }

    pub fn name(self) -> &'static str {
        match self {
            Routine::Sleep => "sleep",
            Routine::Snack => "snack",
            Routine::Wash => "wash",
            Routine::Rest => "rest",
            Routine::Play => "play",
            Routine::Hug => "hug",
            Routine::Stove => "stove",
            Routine::Bell => "bell",
            Routine::Picnic => "picnic",
        }
    }
}

impl Interaction {
    pub fn parse(s: &str) -> Option<Interaction> {
        let (verb, arg) = match s.split_once(':') {
            Some((v, a)) => (v, a),
            None => (s, ""),
        };
        Some(match verb {
            "-" => Interaction::None,
            "enter" => Interaction::Enter(arg.to_string()),
            "wardrobe" => Interaction::Wardrobe,
            "cook" => Interaction::Cook,
            "book" => Interaction::Book,
            "map" => Interaction::Map,
            "wish" => Interaction::Wish,
            "deco" => Interaction::Deco,
            "activity" => Interaction::Activity(Category::parse(arg)?),
            "routine" => Interaction::Routine(Routine::parse(arg)?),
            "play" if !arg.is_empty() => Interaction::Play(arg.to_string()),
            "sound" if !arg.is_empty() => Interaction::Sound(arg.to_string()),
            _ => return None,
        })
    }

    pub fn is_some(&self) -> bool {
        !matches!(self, Interaction::None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_all_forms() {
        assert_eq!(Interaction::parse("-"), Some(Interaction::None));
        assert_eq!(Interaction::parse("enter:home"), Some(Interaction::Enter("home".into())));
        assert_eq!(Interaction::parse("activity:colors"), Some(Interaction::Activity(Category::Colors)));
        assert_eq!(Interaction::parse("routine:sleep"), Some(Interaction::Routine(Routine::Sleep)));
        assert_eq!(Interaction::parse("activity:nope"), None);
        assert_eq!(Interaction::parse("play:"), None);
    }
}
