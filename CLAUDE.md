# EX3C AgendA plugin: working rules

The vault's own `AGENTS.md` and `CLAUDE.md` apply here too. This file holds what matters while changing the code.

## Names on screen: use the established term (from the owner, 2027-01-01)
For every word a person reads: settings, buttons, menus, tooltips, commands, widget titles, notices.
- **Before you add or change a name, find the term people already know for that function** and use it as it is. Look in this order: Obsidian itself, the Tasks plugin, then common apps (calendars, to-do apps, project planners, operating system settings). Say in your proposal which program uses it.
- **Never describe the function or make a name up when a term exists.** "Scaling", not "Size on this device". If there really is no term, use the plainest noun or verb for what it does, and say that you found none.
- **No metaphors and no slogans as names**: "Habit tracker", not "Habit rhythm"; "Project overview", not "Project pulse".
- **One thing, one name.** Search `main.js` and `views/` first; if the thing already has a name, use that one everywhere. A widget's name sits in two places: its `label` in `WIDGETS` and the heading its render function draws.
- Changing a name changes only the words on screen. Stored fields (`[est:: ]`), widget and command ids, CSS classes, config keys and headings the code reads stay as they are.
- Settled words: **Scaling**, **Duration** of a task (not length, estimate or effort), **Scheduled** and **Unschedule** (not "do on", "take off the plan"), **Due** (deadline is fine too), **Blocked by** and **dependency** (not "waits for", "link"), **Sequential** and **Parallel**, **Auto-fill schedule** (not "fill the gaps"), **Carried over**, **Upcoming**, **Configure** (not "edit layout"), **Custom** widget, property or colour (not "your own"), **Calendar subscriptions**, **Academic year**.
- British spelling, no em dashes, dates DD-MM-YYYY and 24-hour times.

## Code
- Widget code lives in `views/`. Edit it there, run `node scripts/bundle-views.mjs`, and commit `views/` and `main.js` together. Never edit the generated block at the end of `main.js`.
