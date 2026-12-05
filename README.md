# TMDB for Gladys Assistant

![TMDB](cover.png)

An external integration for [Gladys Assistant](https://gladysassistant.com):
the releases of the movies and TV shows you follow, from
[The Movie Database (TMDB)](https://www.themoviedb.org), in the Gladys
calendar, on the dashboard and in scenes.

This product uses the TMDB API but is not endorsed or certified by TMDB. This
integration is not affiliated with TMDB.

**Developed without a TMDB account: feedback welcome.** It is tested against a
fake TMDB that replays the example answers of TMDB's official API reference
(including a refused key and a 429), not against the live service.

## Features

- A calendar per user, "Movie and TV releases": the theatrical and digital
  releases of the movies they follow in the configured country, the episodes
  of the shows they follow, and optionally the 10 most popular movies coming
  to theaters. Two weeks back, a year ahead, full-day events with summary and
  TMDB link.
- Titles, TMDB ids (`#603`) or TMDB addresses in each user's lists.
- Scene triggers: **Release today** (09:00) and **New episode announced**.
- Scene action: **Read the next release**, with the days left and the number
  of releases of the next 7 days.
- Dashboard widget: **Upcoming releases**.
- Actions: **Check** and **Search a title**.
- Texts in English, French, German and Spanish.

## Requirements

- Gladys Assistant 5.2.0 or later (calendar integrations).
- A free TMDB API key or API Read Access Token
  ([Settings → API](https://www.themoviedb.org/settings/api) of a TMDB
  account), for personal use under TMDB's terms.

## Installation

In Gladys: **Integrations → Install from GitHub**, then enter
`https://github.com/guim31/gladys-tmdb`. Paste the TMDB key in the
configuration, then each user enables the integration under **My calendars**
and lists what they follow. The [documentation](docs/en.md) has the details.

## Limits

- TMDB gives days, not times: every release is a full-day event, and the
  "Release today" trigger fires at 09:00.
- Release dates come from the TMDB community and can be missing or move; a
  movie without a date in the configured country shows its worldwide date.
- Each title is read again every 6 hours (one call per movie, two per show),
  well below TMDB's rate limit; TMDB has no daily quota.
- Only the next season of a show is read. 25 movies and 25 shows per user,
  500 releases per calendar.

## Development

```bash
npm ci
npm run format:check
npm run lint
npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run against the fake Gladys of the SDK and a fake TMDB serving
`test/fixtures`: they never touch the network. See [CLAUDE.md](CLAUDE.md) for
the architecture and the rules of the repository.

## Credits

- Data: [The Movie Database (TMDB)](https://www.themoviedb.org). The cover
  shows the official TMDB logo, from its
  [logos and attribution page](https://www.themoviedb.org/about/logos-attribution).
- Built on the [Gladys integration SDK](https://github.com/GladysAssistant/integration-sdk-js)
  and the official JavaScript template. The calendar logic follows
  [gladys-tvmaze](https://github.com/guim31/gladys-tvmaze).

<img src="https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" width="120">

## License

Apache-2.0, see [LICENSE](LICENSE).
