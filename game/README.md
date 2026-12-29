# Nurse Plus runner

A 3D hospital-corridor running game with quiz stops. Static files, no build step: open `index.html` from any web server.

- `questions.js` picks questions; `data/ch1.json` to `data/ch6.json` hold the December Recall Book's 1,684 questions with options, answers and reasons, and `data/fig/` its 56 question figures.
- `catalog.js` holds the book's chapter and topic names with their question counts.
- `game.js` and `style.css` are the rules and screens; `look.js` and `char.js` draw the scene; the other files are its models and textures.
