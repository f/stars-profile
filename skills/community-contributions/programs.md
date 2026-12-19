# Destination instructions

Check current member guidance and the live form before conversion. These are operating defaults. Keep confidential instructions and screenshots out of shared artifacts.

## GitHub Stars

Use a configured Stars MCP integration if it supports the required operation. Otherwise resolve these once for the entire run.

- BASE = STARS_CONTRIBUTIONS_API_URL or https://stars.github.com/api/contributions with trailing slash removed. Require a trusted HTTPS destination without embedded credentials, query or fragment. Confirm any override before authentication and use credentials scoped to that destination. Reject cross-origin redirects.
- TOKEN = first nonempty GITHUB_STARS_TOKEN, STARS_API_TOKEN, or token from ~/.config/stars-profile/config.json. Never print tokens. Use Authorization: Bearer <resolved TOKEN> and Accept: application/json on every request. Use Content-Type: application/json for writes.
- GET BASE?page=1 and following pages until empty or hasNextPage is false. Cap at 100 pages and mark incomplete if more remain. Verify response shape.
- Public entries require a working public HTTP(S) permalink. Allowed types are SPEAKING, BLOGPOST, ARTICLE_PUBLICATION, EVENT_ORGANIZATION, HACKATHON, OPEN_SOURCE_PROJECT, VIDEO_PODCAST and OTHER. Map forum or mentorship work to OTHER before validation.
- For approved new entries POST to BASE with {"data":[...]} containing only each approved Stars fields object (title, url, description, type, date at UTC midnight). For an explicitly approved upsert use PUT to BASE + "/" + encodeURIComponent(clientId) with one fields object. Use a persisted caller ID bound to the same account and activity. Confirm the current API supports this operation and show any replacement diff first.
- Re-read from the same BASE. Do not assume rollback is available. Report status, redacted response excerpt and network cause on failure.

## Google Developer Experts (Advocu)

Audit existing activities in the correct expert profile and cycle. For public work choose the matching activity category, product area, role, date, description, permalink and supported reach metric. Distinguish attendees from views and mark estimates only if accepted. For private product feedback group related exchanges by substantive topic, confirm time and convert to the displayed units. Check privacy controls before entering any restricted summary. Hold if the destination cannot preserve confidentiality. Verify saved visibility.

## Microsoft MVP

Select the MVP context and audit its own activity history. Match contribution type, technology area, date, role, description, evidence and any required quantity or reach. For Article, enter measured readers in metrics.readers and retain the measurement source separately. Hold unmeasured articles. For Mentorship/Coaching, a public link is optional when the role and dates are verified. Distinguish presenting, direct technical mentoring and organizing. Confirm event records and personal activities do not double count the same work. Recommend High Impact based on demonstrated outcomes and current limits. Change selections only with separate explicit approval.

## Microsoft Regional Director

Switch to the RD context and independently verify account, cycle and activity list. Review leadership, advisory, ecosystem and community outcomes against current criteria. Capture role, audience, dates, evidence and concrete organizational impact. Use only fields offered by RD. Do not inherit MVP requirements or assume a shared account means shared submissions. Check cross-program eligibility before reusing evidence. Verify any distinction or impact selections independently.
