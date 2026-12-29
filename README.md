# Daily Game Club

A playful, mobile-friendly home for daily puzzle games and future friend competitions.

## Current preview
- Discover popular free daily games.
- Add or remove games from your personal list.
- Reorder games and mark today's puzzles completed.
- Favorites and checkmarks currently live in browser localStorage, **not** in a user account.

## Not yet implemented
Google sign-in, Supabase profiles, invitations, score sharing, game requests, audit logs, and IP logging. No account information is being collected by this preview.

## GitHub Pages deployment
In **Settings → Pages → Build and deployment**, select **GitHub Actions**. The workflow at `.github/workflows/deploy.yml` builds the Vite app and deploys `dist/` on pushes to `main` or manual runs. Base path: `/daily-game-club/`.

## Local development
```sh
npm install
npm run dev
npm run build
```

## Security
This is a **public** repository. Never commit passwords, OAuth client secrets, Supabase secret/service-role keys, private player records, or IP logs. Local environment files are gitignored. Any future browser-side Supabase publishable key is public by design and must be backed by strict Row Level Security. Administrative operations must enforce permissions server-side. Player profiles and scores will be private by default, with explicit sharing choices. Validate RLS, authentication redirects, account isolation, and audit retention before enabling user data.

## Roadmap
1. Dedicated Supabase project and Google OAuth.
2. Secure user profile and game-preference tables with RLS.
3. Opt-in friend connections, share codes, and score visibility.
4. Game request queue with admin review.
5. Owner-only audit dashboard with bounded retention and access controls.

External games open on their original websites; scores are not automatically imported.
