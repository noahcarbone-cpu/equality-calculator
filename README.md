# Asset equalization calculator

A mobile-friendly calculator for dividing assets and debts between two parties, for use in mediation.

- **Mediator** signs in with an emailed link, creates cases, and builds what-if versions.
- **Parties** each get a private link (no account). They see the versions the mediator shares and can make their own copies. They can never change the mediator's versions, and the mediator's edits to a party's copy also save as a separate copy.

## Stack

- Plain HTML/CSS/JS built with Vite (`src/`), deployed as a static site on Vercel.
- Supabase for auth (mediator email sign-in) and Postgres storage. Schema and security rules are in `supabase/migrations/`.
  - Mediator access to `cases`, `party_links` and `versions` is enforced by row-level security.
  - Party access goes only through the `party_open`, `party_save` and `party_delete` functions, which check the secret link token.

## Develop

```sh
npm install
npm run dev      # local server
npm test         # calculator math tests
npm run build    # production build into dist/
```

The Supabase URL and publishable key default to the project's values in `src/supabase.js` (they are public by design). Override with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Supabase settings

In Authentication > URL Configuration, set the Site URL to the deployed address and add it (plus any preview URLs) to Redirect URLs, or sign-in links will point to the wrong place.

## Tax tables

`src/model.js` holds the 2026 federal brackets, capital gains rates and home exclusion. Update `TX` each tax year.

Not legal, tax or financial advice.
