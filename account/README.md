# Accounts

One sign-in (mobile number + password + name) for the QR page, the game and the mock. No purchase check: anyone with the link can register, and `/admin/` shows the number of accounts to compare with book sales on Salla.

- `schema.sql` is the whole database (Supabase project `nurse-plus-game`): run it once on an empty project. Browsers cannot read the tables, only call the `np_*` functions with a session token. Passwords are stored as bcrypt hashes, tokens as SHA-256.
- `player.js` keeps the session and the game record on the device and sends it to the database. `config.js` holds the database address and its public (publishable) key.
- `mocks` holds each mock exam attempt: when it started and ended, and which book questions were right or wrong. `mock/index.html` reports it through `player.js`, once per attempt, also after being offline.
- `/admin/` shows who played and who took the mock, a comparison of the two, activity by day, and the chapters, topics and questions people get wrong most. It is only for accounts with `admin = true`, set in the dashboard: `update players set admin = true where phone = '9665xxxxxxxx';`. It issues temporary passwords for people who forgot theirs; mobile numbers are not verified by SMS, so check that the request comes from that number.
- When a file here changes, raise the `?v=` number where it is imported.
