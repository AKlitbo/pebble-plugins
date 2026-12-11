# Changelog

All notable changes to Stocks + Crypto are recorded here, following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.1.0] - 2026-12-11

### Added

- Added labels, so a ticker can show on your watch as SPX rather than ^GSPC. Tap a ticker in the watchlist to give it one, and pick under Labels Replace whether it takes the place of the ticker or the full name.
- Added a switch on each ticker, which keeps it on the watchlist without fetching it or sending it to watchfaces.
- Added each ticker's last price to the settings page, or the reason it has none and what to do about it. A line above the list says when the prices were last fetched, and how many of a free Twelve Data or Alpha Vantage key's calls the day has used.

### Changed

- Watchfaces that show whether the market is open now get each ticker's own market from Yahoo, so a London stock reads open during London's hours and crypto reads open all weekend.

### Fixed

- Fixed a free Twelve Data or Alpha Vantage key spending calls on US market holidays, and the market reading open on them.

## [1.0.1] - 2026-11-12

### Fixed

- Fixed a call that timed out, or whose answer was lost, not counting against your provider's limit, which could run a free Alpha Vantage key out of its 25 a day early.
- Fixed a phone that was offline for hours spending a call for every ticker on every try. It now tries one ticker until the provider answers again.
- Fixed a phone offline since you set the plugin up, or since a new key, fetching every ticker on every run.

## [1.0.0] - 2026-11-11

### Added

- First release of the Stocks + Crypto plugin.
