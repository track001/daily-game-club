# Daily Game Club

A mobile-first daily puzzle shelf. Embedded publisher pages are available where their headers permit framing; other games lead to their official websites. Scores are manually entered or pasted, not scraped or automatically verified. A guest can retain one pending result through OAuth before playing additional games.

## Deploy and configure

1. Use an approved Supabase project, apply `supabase/game-club-schema.sql`, and enable Google OAuth. Add `https://track001.github.io/daily-game-club/` to Auth Redirect URLs without removing other existing redirects. Never commit OAuth secrets or service-role keys.
2. Set GitHub Actions repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable client credentials only). The deployment job injects these at build time.
3. Run `npm ci && npm run build` and deploy with GitHub Pages Actions.

Results, requests, and profiles are owner-only by default. Opt-in result display uses a limited authenticated daily feed; explicitly selected result links use random tokens and reveal only the game, result, day, and display name. Archived/deleted results are excluded even from existing shares. No user emails, IP addresses, private profile fields or credentials are exposed through sharing. Public links can be forwarded by recipients. All results are self-reported.

## Development
`npm install` then `npm run dev`. Without Supabase configuration, signed-in features are unavailable and the first guest result remains local.
