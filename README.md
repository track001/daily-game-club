# Daily Game Club

A mobile-first daily puzzle shelf. Embedded publisher pages are available where their headers permit framing; other games lead to their official websites. Scores are manually entered, pasted, or recognized from screenshots; they are not scraped or independently verified. A guest can retain one pending result through OAuth before playing additional games.

## Deploy and configure

1. Use an approved Supabase project, apply `supabase/game-club-schema.sql`, and enable Google OAuth. Add `https://track001.github.io/daily-game-club/` to Auth Redirect URLs without removing other existing redirects. Never commit OAuth secrets or service-role keys.
2. Set GitHub Actions repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable client credentials only). The deployment job injects these at build time.
3. Run `npm ci && npm run build` and deploy with GitHub Pages Actions.

Results, requests, and profiles are owner-only by default. Opt-in result display uses a limited authenticated daily feed; explicitly selected result links use random tokens and reveal only the game, result, day, and display name. Archived/deleted results are excluded even from existing shares. No user emails, IP addresses, private profile fields or credentials are exposed through sharing. Public links can be forwarded by recipients. All results are self-reported.

## Development
`npm install` then `npm run dev`. Without Supabase configuration, signed-in features are unavailable and the first guest result remains local.

## Game player and score evidence
Games whose publishers allow framing open in the Play Game pane, with a separate Record Score pane. Blocked games navigate the current browser tab; browser Back restores the score-entry pane and unsaved draft. This is not a framing bypass. Publishers may change their restrictions at any time.

Paste share text or choose a screenshot (including a phone photo library). Tesseract runs locally using bundled worker, WASM and English language data; screenshots are not uploaded. Game-specific format recognition produces a standardized score, or fails visibly. Players can explicitly save unvalidated self-reported scores. Format recognition is not proof of authenticity or of the play date. Only confirmed score text and date are stored.

## Developer console
Apply `supabase/game-club-support.sql` once after the base schema. Grant the developer role only by inserting the verified account's UUID into `dgc_private.admins` using the database administrator. Do not provision administrators from browser metadata. Requests and replies remain private to their owner and the authorized developer. Compose Email opens the operator's mail app; email is not sent automatically. Security & Audit reports Game Club session observations and successful Game Club table changes, not all provider authentication failures or newspaper activity.

### Daily shelf and library
The library is alphabetical, with searchable names/aliases, game-type filters, and estimated minutes for one round. Users can add, remove, or reorder games. Signed-in shelves sync through the owner-only `dgc_shelves` table (apply `supabase/game-club-shelf.sql`), while guests keep their shelf on their device. The progress denominator is the number of saved games. A recorded result (including private or archived) counts once for that day. A result can be private or displayed to signed-in club members; this is independent of progress. The additional fan games use their original sites and can be recorded through the same-tab return flow. Multi-mode share formats may require an explicitly labeled self-reported result.

The game library opens from the small Game Library button on the daily shelf, not from a navigation tab. It includes alphabetical browsing, three type tags per game, time estimates, and last logged play date (N/A if no retained result). The profile photo editor uses the device image picker, square/circular crop preview, zoom/position controls, flips, color negative, and five filters. Apply Crop creates a compressed JPEG on-device; Save Profile stores just that edited avatar.
