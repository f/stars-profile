---
name: github-stars-contributions
description: Deep-research a GitHub Star's recent public community activities across social platforms, videos, blogs, conferences, and GitHub, match their existing profile style, deduplicate against recorded entries, and submit approved contributions via the GitHub Stars REST API (or MCP server).
---

# GitHub Stars Contributions Deep Research

Automate discovering, verifying, formatting, and submitting GitHub Stars profile contributions using a **two-phase pipeline**: free-form multi-platform research followed by strict, style-matched JSON conversion and human-approved REST submission.

## Improvements Over Legacy `stars-profile`

- **Dynamic date window** computed from the current date (default: last 6 months; never hardcoded).
- **Current REST API** at `https://stars.github.com/api/contributions` (replaces the retired `https://api-stars.github.com/` GraphQL endpoint).
- **Programmatic GitHub verification** of repository `created_at` dates via the GitHub API instead of guessing from page text.
- **Language-agnostic style matching** inferred directly from existing entries (no hardcoded 5-language keyword list).
- **Canonical URL normalization & deduplication** (strips `utm_*` tracking params, fragments, and trailing slashes) to avoid duplicate submissions.
- **Strict human-in-the-loop approval** before writing, since the REST API does **not** expose a delete endpoint.

## Allowed Contribution Types

Use only these canonical values (fallback to `OTHER` if unsure):

- `SPEAKING`
- `BLOGPOST`
- `ARTICLE_PUBLICATION`
- `EVENT_ORGANIZATION`
- `HACKATHON`
- `OPEN_SOURCE_PROJECT`
- `VIDEO_PODCAST`
- `OTHER`

*(Note: `FORUM` was rejected by the live REST API as of Dec 2026 — use `OTHER` for mentorship/forum contributions.)*

## Prerequisites

- A valid GitHub Stars token (`$GITHUB_STARS_TOKEN` or `$STARS_API_TOKEN`, or saved in `~/.config/stars-profile/config.json`).
- Web search capability for Phase 1.
- Optional: `gh` CLI (authenticated) for verifying GitHub repository `created_at` dates, and/or `github-stars-contrib-mcp-server` if configured.

## Procedure

### Step 1: Determine Scope & Fetch Existing Contributions

1. Compute the research window dynamically from today's date (default: last 6 months, or the user's requested range).
2. Read the user's existing contributions (via MCP if available, otherwise paginated REST `GET`):
   - Endpoint: `${STARS_CONTRIBUTIONS_API_URL:-https://stars.github.com/api/contributions}?page=1`
   - Headers: `Authorization: Bearer <TOKEN>`, `Accept: application/json`
   - Follow pages until an empty page or `hasNextPage === false` (cap at 100 pages).
3. From the existing entries, extract:
   - **Style samples**: up to 2–3 representative entries per `type` (max 15 total) capturing language, voice (first-person vs. third-person), length, and punctuation.
   - **Canonical URL set**: normalize every existing URL by lowercasing host, stripping `www.`, removing `#fragment` and `utm_*`/`ref` query params, and trimming trailing slashes.

### Step 2: Phase 1 — Free-Form Deep Research (No JSON Constraint)

Search broadly without forcing JSON formatting yet so recall and verification stay high. Save raw findings with source URLs and notes.

Search these sources for activities **strictly within the computed date window**:

1. **GitHub** (`github.com`): new repositories, major releases, notable PRs, and community repos.
   - For every `OPEN_SOURCE_PROJECT` candidate, verify the **actual creation date** via:
     ```bash
     gh api "repos/<owner>/<repo>" --jq '{created_at, pushed_at, description, html_url}'
     ```
   - Use `created_at` — **never** `pushed_at` or today's date — when deciding if a repo is new.
2. **X / Twitter** (`x.com`): posts and mentions about talks, workshops, launches, and podcasts.
3. **Bluesky** (`bsky.app`): conference announcements, speaking engagements, and meetup threads.
4. **LinkedIn** (`linkedin.com`): articles, posts, event recaps, and panel/keynote announcements.
5. **YouTube & Podcasts**: conference recordings, livestreams, interviews, and podcast episodes.
6. **Blogs & Publications**: Dev.to, Medium, Hashnode, Substack, and personal blogs.
7. **Conference / Event Websites**: speaker bios, schedules, CFP/agenda pages, and slides.
8. **General Web Search**: press mentions, hackathon judging/mentoring, and community forums.

For each candidate, record:
- Activity kind
- Title
- Full `https://` URL (prefer canonical permalink over shortened links)
- Brief factual summary
- Verified date (and how it was verified)
- Evidence snippet / source confirming the person actually participated

### Step 3: Phase 2 — Pure Format Conversion & Deduplication (No Web Search)

Switch roles to a **strict data converter**. Do **not** perform web searches or HTTP requests in this step.

1. Match the language, tone, and description voice of the user's sampled existing contributions.
   - If the user has no existing entries, default to concise, factual first-person English (e.g., `"I spoke about X at Y."`).
2. Drop any candidate that:
   - Falls outside the date window.
   - Matches a URL in the normalized existing-URL set (or duplicates another candidate).
   - Lacks a verifiable title, date, or valid `http(s)` URL.
3. Emit a raw JSON array where every item has exactly:
   ```json
   [
     {
       "title": "string",
       "url": "https://... or null",
       "description": "string (matches existing style; empty string allowed if API requires optional)",
       "type": "SPEAKING | BLOGPOST | ARTICLE_PUBLICATION | EVENT_ORGANIZATION | HACKATHON | OPEN_SOURCE_PROJECT | VIDEO_PODCAST | FORUM | OTHER",
       "date": "YYYY-MM-DDT00:00:00.000Z"
     }
   ]
   ```

### Step 4: Validate & Preview (Human-in-the-Loop Gate)

Before calling any write endpoint:

1. Validate programmatically:
   - Every `url` is `null` or parses as `http:` / `https:` (drop malformed URLs rather than sending them).
   - Every `type` is in the canonical enum (coerce unknown types to `OTHER`).
   - Every `date` is valid ISO 8601 and inside the target date window.
   - No duplicate normalized URLs remain.
2. Present a clean review table to the user showing: `#`, `type`, `date`, `title`, `url`, and `description`.
3. Ask the user to confirm **which** items to submit (and allow edits or `--dry-run` curl output).
   - Never auto-submit writes without explicit confirmation — the Stars REST API does **not** support deleting contributions programmatically (mistakes must be removed manually in the web UI).

### Step 5: Submit Approved Contributions

Use one of the following write paths:

- **Single / batch create (`POST`)** (must wrap items in a `"data"` array):
  ```bash
  curl --request POST "${STARS_CONTRIBUTIONS_API_URL:-https://stars.github.com/api/contributions}" \
    --header "Authorization: Bearer $GITHUB_STARS_TOKEN" \
    --header "Content-Type: application/json" \
    --header "Accept: application/json" \
    --data-raw '{"data":[<JSON_OBJECT>, ...]}'
  ```
- **Idempotent upsert (`PUT`)** (preferred when re-running automated syncs):
  - `PUT https://stars.github.com/api/contributions/{clientId}` with a stable caller-controlled ID (e.g., `talk:jsconf-2026` or `repo:owner-name`) and the full payload (`title`, `url`, `type`, `date`, `description`).
- **On error**: always inspect and report HTTP status code, response body preview, and any nested network `cause` (e.g., `ENOTFOUND`, TLS, timeout) — never surface a bare `fetch failed`.
