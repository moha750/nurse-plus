# Nurse Plus runner

A 3D hospital-corridor running game with quiz questions: the run slows, the corridor empties, and the player answers within 30 seconds by moving to an answer lane. Static files, no build step: open `index.html` from any web server.

- `questions.js` picks questions; `data/ch1.json` to `data/ch6.json` hold the December Recall Book's 1,684 questions with options, answers and reasons, and `data/fig/` its 56 question figures.
- `catalog.js` holds the book's chapter and topic names with their question counts.
- Accounts live in `../account/`, shared with the mock and the QR page. Without a session the game sends the visitor to `../?next=game`.
- `game.js` and `style.css` are the rules and screens; `look2/` draws the scene (code, models, textures). Its files only work together: put a new set in a new folder and change the path in `game.js`, so browsers never mix cached versions.
