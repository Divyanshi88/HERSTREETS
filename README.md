<p align="center">
  <img src="./src/brand/herstreet-logo.svg" width="420" alt="HerStreet — Street Bloom route mark and wordmark" />
</p>

<p align="center"><strong>A more thoughtful way home.</strong><br />Walking routes with transparent community context.</p>

<p align="center">
  <a href="https://divyanshi88.github.io/HERSTREETS/"><strong>Open the live site</strong></a> · <a href="#quick-demo">Try the fictional demo</a>
</p>

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-4C2340" />
  <img alt="React" src="https://img.shields.io/badge/React-19-EF5B8C" />
  <img alt="License: proprietary, with Apache 2.0 portions" src="https://img.shields.io/badge/license-proprietary%20%2B%20Apache--2.0%20portions-4C2340" />
</p>

> The README describes the current repository.... Walking-first work from `7e47b99` and this brand refresh are local until they are pushed and the GitHub Pages workflow completes; the live site may temporarily show the previous release.

<p align="center">
  <img src="./docs/images/herstreet-landing.webp" width="900" alt="HerStreet ivory and plum landing page with two walking-route fields and a fictional route preview" />
</p>
<p align="center"><em>The HerStreet landing experience. The route card on the right is explicitly an example preview, not live data.</em></p>

HerStreet helps people compare walking alternatives using recent, public-safe community observations about lighting, street activity, transport, accessibility and obstacles. Its evidence is designed to be inspectable: people can see what shaped a comparison, how recent the inputs are and where information is limited.

> **HerStreet shares observations—not safety guarantees.** A route score describes available community evidence. It cannot predict personal safety, replace judgment or substitute for emergency and official travel guidance.

## What HerStreet does

- Starts with walking and keeps additional travel modes under **More modes**.
- Displays recent, approximate-area public observations without publishing identities or private/exact locations.
- Compares route alternatives with transparent evidence counts, freshness and confidence.
- Explains why one route scored differently without calling any route “safe” or “unsafe.”
- Lets community members submit and manage observations while moderators review their publication lifecycle.

## Quick demo

1. Open the [live site](https://divyanshi88.github.io/HERSTREETS/).
2. Choose **Try the demo** on the landing page.
3. Inspect the map’s **100 fictional observations**. Demo records are labelled fictional and are never written to Supabase.
4. Compare walking alternatives and open their evidence or **Why this route?** explanation.
5. Open **Image demo** to explore **3 entirely fictional illustrated scenes**.

The street-image feature is a teaching demonstration. It does not upload an image, inspect a real street or run a live vision model.

## Visual tour

<table>
  <tr>
    <td width="42%" align="center">
      <img src="./docs/images/herstreet-mobile-route.webp" width="360" alt="Fictional HerStreet mobile route preview with two walking alternatives and community evidence cards" />
      <br /><em>Interface preview: walking alternatives stay readable on a narrow screen.</em>
    </td>
    <td width="58%" align="center">
      <img src="./docs/images/herstreet-route-evidence.webp" width="560" alt="Fictional HerStreet route evidence preview comparing two routes with observation and confirmation counts" />
      <br /><em>Interface preview: the reason for a score stays visible and contestable.</em>
    </td>
  </tr>
</table>

<p align="center">
  <img src="./docs/images/herstreet-image-demo.webp" width="720" alt="HerStreet fictional image-analysis teaching demo showing a generated shopfront illustration, feature confidence and limitations" />
</p>
<p align="center"><em>Fictional teaching demo: confidence describes feature visibility in one illustration—not confidence that a place is safe.</em></p>

## Current features

### Walking-first routing

- Address search, current-location support and OpenLayers map interaction
- GraphHopper walking alternatives, instructions, elevation and GPX export
- Compact mobile routing and a responsive desktop comparison panel
- Route evidence scores based only on observations available near each candidate route

### Community observations

- Supabase authentication and email recovery
- Observation submission with category, time and intentionally reduced public location precision
- Public map markers, category/time filters, freshness and confirmations
- **My observations** lifecycle actions and community responses
- 100-record fictional demo dataset kept separate from community data

### Moderation

- Queue views for pending, approved, rejected, hidden and archived reports
- Approve, reject, hide and restore actions with controlled reason codes
- Moderator notes and immutable audit-history visibility
- Explainable suspicious-report prompts that support—not replace—human review

### Explainable intelligence: Phases 1–3

- Classification suggestions, possible-duplicate detection and confidence modelling
- Time-series summaries, suspicious-report signals and route scoring
- Route comparison explanations grounded in actual approved or fictional demo observations
- Evidence counts, freshness and confirmation context without raw comments or exact report coordinates
- Three fictional street-image scenes explaining visible lighting, sidewalks, road condition, visibility and crowding

The image scenes are local educational assets. There is no licensed-image ingestion pipeline, real-world image upload, Python ML service or live street-image analysis.

### Accessibility and onboarding

- First-visit five-step guide, reopenable from the map
- Keyboard navigation, focus management, Escape handling and screen-reader labels
- 44px minimum touch targets for primary mobile controls
- Tested layouts from 320px mobile through desktop

## Architecture

```mermaid
flowchart LR
    Person["Visitor or community member"] --> UI["React + TypeScript UI"]
    UI --> Map["OpenLayers map"]
    UI --> Route["GraphHopper routing / geocoding"]
    Map --> OSM["OpenStreetMap-derived tiles and data"]
    UI --> Intelligence["Local explainable intelligence"]
    Intelligence --> UI
    UI --> Auth["Supabase Auth"]
    UI --> RPC["Public-safe Supabase RPCs"]
    Moderator["Authorised moderator"] --> Moderation["Moderation queue + audit actions"]
    Moderation --> RPC
    RPC --> Database["Supabase Postgres with RLS"]
    Demo["Local fictional observations + 3 image scenes"] --> UI
```

Street-image demo assets stay in the web application. The architecture does not send those images to Supabase.

## Responsible design and privacy

- Public observations use an approximate public point; private/exact locations remain outside public responses.
- Public interfaces do not expose reporter identity, authentication email or raw private reports.
- Route explanations aggregate evidence and avoid exposing exact observation coordinates or raw comments.
- Duplicate and suspicious-report signals are review prompts, never automatic moderation decisions.
- Demo observations and scenes are clearly fictional and do not impersonate pilot or community data.
- A Supabase publishable key may be configured in the client. A `service_role` key must never appear in frontend code, screenshots or commits.
- Image analysis would require licensed imagery, consent/provenance controls, face and plate handling and a new privacy review before becoming live.

## Tech stack

- React 19, TypeScript and CSS Modules
- OpenLayers and OpenStreetMap-derived mapping
- GraphHopper routing and geocoding APIs
- Supabase Auth, Postgres, RPCs and Row Level Security
- Jest, jsdom, webpack and GitHub Actions
- GitHub Pages deployment

## Local setup

Requirements: Node.js 22 or newer and npm.

```bash
git clone https://github.com/Divyanshi88/HERSTREETS.git
cd HERSTREETS
npm install
cp config.js config-local.js
npm run serve
```

Set public browser configuration in `config-local.js`. Supabase should contain only the project URL and publishable/anonymous key:

```js
supabase: {
    url: 'https://your-project.supabase.co',
    anonKey: 'your-public-publishable-key',
}
```

### Create the community database

These migrations are for a **new, empty** Supabase project. The first one stops if HerStreet tables already exist.

1. Create a project in Supabase.
2. In its SQL editor, run each file in `supabase/migrations/` in filename order.
3. Under Authentication → URL Configuration, set the site URL to the address HerStreet is served from, including the trailing slash, and add it to the redirect URLs.
4. Put the project URL and publishable key in `config.js`.
5. Sign up in HerStreet, then make yourself a moderator in the SQL editor:

```sql
insert into public.moderators (user_id) select id from auth.users where email = 'you@example.com';
```

New reports stay private until a moderator approves them. Locations are snapped to a grid of about 200 m before they are saved, and the exact point is never stored.

With Postgres installed locally, `supabase/tests/run.sh` applies every migration to a throwaway database and checks these rules.

Keep GraphHopper or tile-provider keys local and scope them to the minimum required browser permissions. Never place a Supabase service-role key in this repository.

## Verification

```bash
npx tsc --noEmit
npm test -- --runInBand
npm run build
```

Formatting and whitespace checks:

```bash
npm run format
git diff --check
```

## Deployment and focused future work

Pushes to the configured default branch run the GitHub Actions checks and GitHub Pages deployment. The deployed application expects `config.js` and generated PWA assets at the Pages base path.

Next priorities are consent-based non-identifying pilot observations in one defined area, evidence calibration through user research, and monitoring/retention processes. Real image analysis remains a separate licensed, privacy-reviewed infrastructure project—not an automatic extension of the teaching demo.

## Open-source foundation and attribution

HerStreet is built on the open-source [GraphHopper Maps](https://github.com/graphhopper/graphhopper-maps) interface. Those portions remain under the [Apache License 2.0](./LICENSE-APACHE-2.0.txt); HerStreet’s own additions are proprietary. Routing and map views depend on GraphHopper, OpenLayers and OpenStreetMap-derived services; provider attribution remains visible in the application.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). HerStreet’s community observation, moderation, explainable-evidence and branded experience are project-specific additions. See [LICENSE.txt](./LICENSE.txt) and [NOTICE.md](./NOTICE.md) for full terms.
