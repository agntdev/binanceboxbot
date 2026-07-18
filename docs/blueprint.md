# Binance Crypto Box Code Poster — Bot specification

**Archetype:** workflow

**Voice:** professional and concise — write every user-facing message, button label, error, and empty state in this voice.

A Telegram bot that posts Binance Crypto Box codes to a public channel. The owner submits codes manually and configures web scraping sources; the bot deduplicates and automatically posts new codes. Only the owner can add codes, with full control over the channel feed.

> This is the complete contract for the bot. Implement EVERY entry point, flow, feature, integration, and edge case below. The completeness review checks the bot against this document after each build pass.

## Primary audience

- Crypto-savvy Telegram channel subscribers
- Channel admin/owner

## Success criteria

- Timely posting of all valid codes to configured channel
- Zero duplicate code posts across owner-submitted and scraped sources
- Owner retains full control over code submission and source configuration

## Entry points

Every feature must be reachable from the bot's command/button surface (button-first; only /start and /help are slash commands).

- **/start** (command, actor: user, command: /start) — Owner onboarding and channel verification
- **/addcode** (command, actor: user, command: /addcode <code> [metadata]) — Submit new code with optional metadata (owner-only)
- **Manage Scrape Sources** (button, actor: user, callback: sources:manage) — Configure scraping sources (owner-only)
  - inputs: source URL list
  - outputs: source configuration
- **Pending Codes** (button, actor: user, callback: codes:pending) — View and manage unposted codes (owner-only)

## Flows

### Owner onboarding
_Trigger:_ /start

1. Verify owner Telegram ID
2. Confirm target channel
3. Display current scrape sources

_Data touched:_ code item, scrape job

### Manual code submission
_Trigger:_ /addcode

1. Validate code format
2. Store as owner-submitted
3. Preview message
4. Post to channel on confirmation

_Data touched:_ code item, channel post

### Scrape monitoring
_Trigger:_ scheduled scrape job

1. Fetch source content
2. Extract candidate codes
3. Deduplicate against existing codes
4. Enqueue new codes for posting

_Data touched:_ scrape job, code item

### Admin tools
_Trigger:_ button click

1. List pending/posted codes
2. Remove specific code
3. Force repost
4. Edit scrape sources

_Data touched:_ code item, scrape job

## Data entities

Durable data (must survive a restart) uses the toolkit's persistent store, never in-memory maps.

- **code item** _(retention: persistent)_ — Binance Crypto Box code with metadata and status
  - fields: code string, source type, amount, currency, expiry, timestamp, status, owner-submitted flag
- **channel post record** _(retention: persistent)_ — Record of code posts to Telegram channel
  - fields: code id, post timestamp, message id, success/failure status
- **scrape job record** _(retention: persistent)_ — Web scraping source monitoring data
  - fields: source URL, last-checked timestamp, last-result hash

## Integrations

- **Telegram** (required) — Bot API messaging and channel posting
Call external APIs against their real contract (correct endpoints, ids, params); credentials from env. Do not fake responses.

## Owner controls

- Submit new codes via /addcode
- Configure scrape sources
- Approve code posts
- View/post history
- Delete specific posts

## Notifications

- Post success/failure confirmation
- Error alerts for failed posts
- Scrape job status updates

## Permissions & privacy

- Only owner can submit codes
- Private chat for owner interactions
- Scrape logs visible only to owner

## Edge cases

- Duplicate code detection across sources
- Failed channel posts requiring retries
- Unauthorized users attempting code submission

## Required tests

- End-to-end code submission and posting flow
- Scrape deduplication across sources
- Error handling for failed posts

## Assumptions

- Single owner identity configured via Telegram user ID
- Single public channel configured by owner
- Scrape sources configured by owner
- 5-minute polling interval for scraping
