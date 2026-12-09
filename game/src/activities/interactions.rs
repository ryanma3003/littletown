//! What happens when the player uses a prop. Parsed from `props.txt`.
use crate::education::learning::Category;

#[derive(Clone, Debug, PartialEq)]
pub enum Interaction {
    None,
    /// Building door leading into the named scene.
    Enter(String),
    Surface,
    Inspect,
    Basket,
    FarmPlot,
    FarmYard,
    Fishing,
    HidingSpot,
    AdventureCollect,
    AdventurePack,
    AdventureShare,
    AdventureSort,
    AdventureDeliver,
    AdventureObserve,
    Library,
    LibraryShelf,
    Workshop,
    MiniGame(super::minigames::MiniGame),
    BoatLaunch,
    TrailSpot(&'static str),
    TidyToy,
    ToyBox,
    Harvest(&'static str),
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

pub const HOME_TOYS: [&str; 3] = ["ball", "teddy", "bus"];
pub const ALL_TOYS: u16 = (1 << HOME_TOYS.len()) - 1;

pub const BASKET_CROPS: [(&str, &str); 4] = [
    ("carrot", "basket_carrot"), ("tomato", "basket_tomato"), ("cabbage", "basket_cabbage"), ("apple", "basket_apple"),
];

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
            "tidy_toy" => Interaction::TidyToy,
            "toy_box" => Interaction::ToyBox,
            "basket" => Interaction::Basket,
            "farm_plot" => Interaction::FarmPlot,
            "farm_yard" => Interaction::FarmYard,
            "fishing" => Interaction::Fishing,
            "hiding_spot" => Interaction::HidingSpot,
            "adventure_collect" => Interaction::AdventureCollect,
            "adventure_pack" => Interaction::AdventurePack,
            "adventure_share" => Interaction::AdventureShare,
            "adventure_sort" => Interaction::AdventureSort,
            "adventure_deliver" => Interaction::AdventureDeliver,
            "adventure_observe" => Interaction::AdventureObserve,
            "library" => Interaction::Library,
            "library_shelf" => Interaction::LibraryShelf,
            "workshop" => Interaction::Workshop,
            "minigame" => Interaction::MiniGame(super::minigames::MiniGame::parse(arg)?),
            "boat_launch" => Interaction::BoatLaunch,
            "trail" => Interaction::TrailSpot(match arg {
                "bird" => "bird",
                "flower" => "flower",
                "leaf" => "leaf",
                _ => return None,
            }),
            "harvest" => Interaction::Harvest(match arg {
                "apple" => "apple", "carrot" => "carrot", "tomato" => "tomato", "cabbage" => "cabbage", _ => return None,
            }),
            "inspect" => Interaction::Inspect,
            "surface" => Interaction::Surface,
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
