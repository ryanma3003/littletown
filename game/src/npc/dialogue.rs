//! Chooses *what* an NPC talks about. The words themselves live in
//! `web/assets/data/dialogue.json` + localisation files, keyed by `<npc>.<topic>`;
//! JS picks the `variant`-th entry (modulo the number written for that topic).

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Topic {
    /// First meeting: introduces the character.
    Greet,
    /// Benny when a customer is waiting and the child has nothing to serve.
    OrderHelp,
    /// Benny when the child is carrying a dish.
    ServeHelp,
    /// Everyday small talk, often with an activity offer.
    Chat,
}

impl Topic {
    pub fn name(self) -> &'static str {
        match self {
            Topic::Greet => "greet",
            Topic::OrderHelp => "order_help",
            Topic::ServeHelp => "serve_help",
            Topic::Chat => "chat",
        }
    }
}

pub struct TalkContext {
    pub first_meeting: bool,
    pub customer_waiting: bool,
    pub carrying: bool,
}

pub fn choose(npc_id: &str, ctx: &TalkContext) -> Topic {
    if ctx.first_meeting {
        return Topic::Greet;
    }
    if npc_id == "benny" {
        if ctx.carrying {
            return Topic::ServeHelp;
        }
        if ctx.customer_waiting {
            return Topic::OrderHelp;
        }
    }
    Topic::Chat
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn topic_priorities() {
        let c = |f, w, carry| TalkContext { first_meeting: f, customer_waiting: w, carrying: carry };
        assert_eq!(choose("benny", &c(true, true, true)), Topic::Greet);
        assert_eq!(choose("benny", &c(false, true, false)), Topic::OrderHelp);
        assert_eq!(choose("benny", &c(false, true, true)), Topic::ServeHelp);
        assert_eq!(choose("luna", &c(false, true, true)), Topic::Chat);
    }
}
