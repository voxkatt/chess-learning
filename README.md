# Chessly

A static chess-learning website for GitHub Pages.

## Features

- Interactive training dashboard
- Daily puzzle practice
- Opening repertoire explorer
- Local PGN move review
- Guest progress saved on the current device
- Supabase accounts with per-user progress sync when configured

## Run locally

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`.

## Enable accounts and synced progress

1. Create a Supabase project.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor.
3. Copy the project URL and public anon key into `supabase-config.js`. The anon key is intended for browser use; never put a service-role key in this file.
4. In Supabase Authentication settings, set the site URL and allowed redirect URLs to the deployed Pages URL (and your local URL while developing).
5. Commit and push `supabase-config.js` to deploy the configured site.

The schema creates a profile row for every new account and restricts profile access with row-level security. Until configured, sign-up is unavailable and progress remains local to the current browser.

## Board attribution

The puzzle board uses [Chessground](https://github.com/lichess-org/chessground), the board library used by the supplied [En Croissant](https://github.com/franciscoBSalgueiro/en-croissant) project. Chessground is GPL-3.0-or-later; its source and license are included under `vendor/chessground/`. Third-party notices and licenses are listed in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).