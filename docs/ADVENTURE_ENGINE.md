# Adventure engine

The shared runtime reads [adventures.txt](../web/assets/data/adventures.txt). Each `adventure` line declares an ID, owner, optional illustration, optional friendship memory, and pause policy. Each `step` names an ID, action, scene, map place, target, and optional items with quantities. The loader checks that action types match their props and that task items were made available by earlier steps.

The current authored adventures are **A Picnic with Friends**, **Market Morning**, and **Butterfly Discovery**. The engine supports location visits, acquiring or packing supplies, joining a friend, sorting, handoffs, sharing, and observations. Invitations, reminders, guides, and physical interactions use the same gameplay checks. The first harvest and Willow Pond use their own activity state while following the same optional approach.

Save records use stable adventure, step, and item counters. Only one shared adventure can be active. Use the same step and item IDs when changing presentation. Increment or replace those IDs only with an explicit decision about how the old progress should read. Add English and Indonesian title, invitation, prompts, retry text, and completion lines, then test pause and reload between steps and check that completion rewards are awarded once.

[Player and activity walkthrough](../ADVENTURE_SYSTEM.md)
