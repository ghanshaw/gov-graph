# Deployment

## Status
In progress 2026-11-28. Railway project created and linked. Phase 1 and 2 code written and checked locally; not yet deployed, Railway settings and variables still to set.

## Goal
Put govgraph on a public URL (Railway) that invited friends can open, with one shared login, a few features hidden from viewers, and tags and favorites kept working.

## Done
- [x] `PORT` from the environment (`server/index.js`, default 9001)
- [x] Serve `client/dist` with an `index.html` fallback, only when `client/dist/index.html` exists; `/graphql`, `/pdf` and `/health` are not swallowed by the fallback
- [x] Start script `--env-file-if-exists=.env`, `engines` node >=22 (`server/package.json`; `dev` keeps `--env-file`)
- [x] Client build works (`cd client && npm run build`)
- [x] `railway.json` at the repo root holds the build command, start command and `/health` healthcheck; root `package.json` has `engines` node >=22 (Railpack reads the Node version from the root, not `server/`)
- [x] Build and start commands checked from a clean copy with no `node_modules` and no `.env`
- [x] Stopped tracking `.DS_Store` and the `.claude-memory` symlink; `.gitignore` covers `.env`, `.env.*` (except `.env.example`), `.DS_Store`, `.claude-memory`
- [x] `release` branch created and pushed; Railway deploys from it, not from `main` or a feature branch
- [x] `server/auth.js` (`basicAuth`) and `app.use(basicAuth)` before `cors()`
- [x] Tests for `basicAuth` (`server/lib/auth.test.js`, 13 pass)

## Todo
### Phase 1: make it deployable
- [ ] Railway: source branch `release`, root directory the repo root, generate a domain (build and start settings now come from `railway.json`)
- [ ] Railway variables: `DATABASE_URL` (pooler), `NODE_ENV=production`
- [ ] Deploy without a password; confirm the page loads and `/graphql` answers
### Phase 2: shared login
- [ ] Set `SITE_PASSWORD` (and optionally `SITE_USERNAME`) in Railway only
- [ ] Check in a private window: login prompt, wrong password gets 401, `/health` open
- [ ] Optional: rate limit on `/pdf`
### Phase 3: keep tags and favorites, safely
- [ ] Create the user with `server/seed/create-user.js --name "Guests"`; set `CURRENT_USER_ID` in Railway. Without it `me` is null, `FavoriteButton` hides itself and `addFavorite` throws
- [ ] Confirm `users`, `favorites`, `tags`, `item_tags` exist in the live database
- [ ] Limit destructive tag operations (`mergeTag`, `deleteTag`, `describeTag`): either an env flag `TAG_ADMIN=1` (on locally, off on Railway) or an admin user. `createTag`, `applyTag`, `removeTag` stay open
- [ ] Cap tags created
### Phase 4: hide features (`HIDDEN_FEATURES`)
- [ ] `server/features.js`: `isHidden`, `hiddenFeatures`, `DEMOGRAPHIC_SOURCES`, `featureError`
- [ ] `GET /features.json` returns `{ hidden: [...] }`
- [ ] `server/economic.js`: with `economy` hidden, `economicSeriesList`, `economicSeries`, `economicSeriesSet`, `seriesPlaces` filter `AND source = ANY(DEMOGRAPHIC_SOURCES)`; `seriesDimensionVocabulary` returns null
- [ ] `server/timeline.js`: `fomc()` returns `[]` when economy is hidden
- [ ] Check whether `periods` (recessions, emergencies) reads `economic_series`
- [ ] Client: `features.jsx` (`FeaturesProvider`, `useIsHidden`), nav filtered in `Header.jsx` (including the "Presidents" active check), routes redirect in `App.jsx`, Timeline drops `SeriesSearch` and the `fomc` layer
- [ ] Sweep for links into `/economy`
- [ ] Railway variable `HIDDEN_FEATURES=economy`
### Phase 5: first look and share
- [ ] Click through every section as a guest; add a favorite and a tag and confirm they persist
- [ ] Update `server/.env.example` (names only) and add a Deployment section to `gov-graph/CLAUDE.md`
- [ ] Update `features/favorites/index.md` (its Todo says to require a token before the app is public)

## Decisions / Notes
- (user, 2026-11-28) Hosting: Railway, one service. Express serves the built client. Netlify not used: the server is long-running (Apollo, PDF streaming, pg pool).
- (user, 2026-11-28) Sign-in: one shared username and password (HTTP Basic Auth). No signup. Rejected: open signup and named accounts for now.
- (user, 2026-11-28) Hidden features are set by `HIDDEN_FEATURES`, read by the server and the client. First to hide: Economic Data.
- (user, 2026-11-28) Tags and favorites stay on.
- Hiding economy by feature name alone is not enough: demographic series share the `economic_series` table and the `economicSeries*` GraphQL fields. The server filters by `source`. The four demographic sources are `census-popest`, `census-decennial`, `census-apportionment`, `census-acs` (`lib/population/series.js`, `lib/sources.test.js`); every other source is economic.
- Basic Auth sends the password with every request; HTTPS only (Railway provides it).
- (user, 2026-11-28) Deploys come from a `release` branch, neither `main` nor the feature branch, so a push to either does not redeploy the live site. To ship: `git checkout release && git merge --ff-only <branch> && git push`.
- Railway's first deploy failed with "No start command detected": Railpack reads the root `package.json`, which has only a `dashboard` script. `railway.json` fixes it. Railway marks config-as-code deprecated in favour of Infrastructure as Code; existing files work until 2027-01-01, so revisit before then.
- Known risks with tags and favorites kept on:
  - One shared favorites list: every visitor acts as `CURRENT_USER_ID` (`server/users.js`). Accepted for the first demo.
  - Anyone with the password can alter tags: `createTag`, `applyTag`, `removeTag` take no user; `mergeTag`, `describeTag`, `deleteTag` are destructive. Phase 3 limits this.
  - Favorites are capped at 5,000 per user; tags have no cap.

## Later
- Named accounts via invite-only Supabase Auth (signup disabled in the dashboard); only `currentUser` in `server/users.js` changes
- Read-only mode (`READ_ONLY=1` rejects mutations)
- Turn off Apollo introspection and the sandbox in production
- Custom domain
- More hidden features: `case-graph`, `corpus`, `taxonomies`, `sources`
