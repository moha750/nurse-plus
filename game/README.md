# Nurse Plus runner

A 3D hospital-corridor running game with quiz questions: the run slows, the corridor empties, and the player answers within 30 seconds by moving to an answer lane. Static files, no build step: open `index.html` from any web server.

- `questions.js` picks questions; `data/ch1.json` to `data/ch6.json` hold the December Recall Book's 1,684 questions with options, answers and reasons, and `data/fig/` its 56 question figures.
- `catalog.js` holds the book's chapter and topic names with their question counts.
- `player.js` keeps the player: name, personal code, unfinished round and per-question record. It saves on the device first and then sends to the database, so play never waits for the network. `config.js` holds the database address and its public (publishable) key.
- `db/schema.sql` is the whole database (Supabase project `nurse-plus-game`): run it once on an empty project. Browsers cannot read the tables, only call `np_join`, `np_load`, `np_sync` and `np_rename` with a player's code. In the dashboard, `select * from np.overview;` lists players.
- Sale codes, ready but off: `select * from np.make_codes(100, 'note');` prints codes, and `update settings set open_signup = false;` makes a code required to enter.
- `game.js` and `style.css` are the rules and screens; `look2/` draws the scene (code, models, textures). Its files only work together: put a new set in a new folder and change the path in `game.js`, so browsers never mix cached versions.
