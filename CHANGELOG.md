# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-05

### Added

- A "Movie and TV releases" calendar per user, filled from TMDB: the
  theatrical and digital releases of the movies they follow in the configured
  country, the episodes of the shows they follow, and optionally the 10 most
  popular movies coming to theaters. Two weeks back, a year ahead.
- Titles, TMDB ids or TMDB addresses in each user's lists; the calendar
  description says what was matched, what has the same title, what was not
  found.
- TMDB API key or read access token in the configuration, with a red status
  when it is missing or refused.
- Scene triggers "Release today" (09:00) and "New episode announced", the
  scene action "Read the next release" (with the count of the week) and the
  "Upcoming releases" dashboard widget.
- Actions "Check" and "Search a title".
- Documentation in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-tmdb/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-tmdb/releases/tag/v1.0.0
