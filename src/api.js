const API_URL =
  process.env.GITHUB_STARS_API_URL ||
  process.env.STARS_CONTRIBUTIONS_API_URL ||
  'https://stars.github.com/api/contributions';

const MAX_PAGES = 100;

export const CONTRIBUTION_TYPES = [
  'SPEAKING',
  'BLOGPOST',
  'ARTICLE_PUBLICATION',
  'EVENT_ORGANIZATION',
  'HACKATHON',
  'OPEN_SOURCE_PROJECT',
  'VIDEO_PODCAST',
  'FORUM',
  'OTHER',
];

function formatFetchError(err) {
  const details = [];
  let current = err;
  while (current) {
    const parts = [];
    if (current.code) parts.push(current.code);
    if (current.message && current.message !== err.message) parts.push(current.message);
    if (parts.length > 0) details.push(parts.join(': '));
    current = current.cause;
  }
  if (details.length > 0) {
    return new Error(`${err.message} (${details.join(' -> ')})`, { cause: err });
  }
  return err;
}

async function requestJson(url, options = {}) {
  let res;
  try {
    res = await fetch(url, options);
  } catch (err) {
    throw formatFetchError(err);
  }

  const text = await res.text();
  if (!res.ok) {
    const preview = text.trim().slice(0, 200);
    throw new Error(`HTTP ${res.status} ${res.statusText} from ${url}${preview ? `: ${preview}` : ''}`);
  }

  if (!text.trim()) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON response from ${url}: ${text.trim().slice(0, 200)}`);
  }
}

function extractContributionsList(json) {
  if (Array.isArray(json)) return json;
  if (json && typeof json === 'object') {
    if (Array.isArray(json.contributions)) return json.contributions;
    if (Array.isArray(json.data)) return json.data;
    if (Array.isArray(json.items)) return json.items;
    if (Array.isArray(json.results)) return json.results;
  }
  return [];
}

function hasMorePages(json, page, pageItems) {
  if (!pageItems.length) return false;
  if (json && typeof json === 'object') {
    if (typeof json.hasNextPage === 'boolean') return json.hasNextPage;
    if (typeof json.nextPage === 'number') return json.nextPage > page;
    if (json.nextPage) return true;
    const totalPages = json.totalPages ?? json.pagination?.totalPages;
    if (typeof totalPages === 'number') return page < totalPages;
    if (typeof json.pagination?.hasNextPage === 'boolean') return json.pagination.hasNextPage;
    if (typeof json.pagination?.nextPage === 'number') return json.pagination.nextPage > page;
    // Single-page wrapped response with no pagination metadata
    if (!json.pagination && !('page' in json) && !('total' in json)) return false;
  }
  return true;
}

function normalizeContribution(item) {
  const normalized = {
    title: item.title,
    description: item.description ?? '',
    date: item.date,
  };
  if (item.url) normalized.url = item.url;
  if (item.type) normalized.type = item.type;
  return normalized;
}

function buildPayload(items) {
  const normalized = items.map(normalizeContribution);
  return normalized.length === 1 ? normalized[0] : normalized;
}

export async function fetchExistingContributions(token) {
  const all = [];
  const baseUrl = new URL(API_URL);

  for (let page = 1; page <= MAX_PAGES; page++) {
    baseUrl.searchParams.set('page', String(page));
    const json = await requestJson(baseUrl.toString(), {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
      },
    });

    const pageItems = extractContributionsList(json);
    all.push(...pageItems);

    if (!hasMorePages(json, page, pageItems)) {
      break;
    }
  }

  return all;
}

export async function createContributions(token, items) {
  const payload = buildPayload(items);
  const json = await requestJson(API_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (Array.isArray(json)) return json;
  const list = extractContributionsList(json);
  if (list.length > 0) return list;
  return json ? [json] : [];
}

export function buildDryCurlCommand(token, items) {
  const payload = JSON.stringify(buildPayload(items), null, 2);
  const escaped = payload.replace(/'/g, "'\\''");

  return `curl --location --request POST '${API_URL}' \\
  --header 'Authorization: Bearer ${token}' \\
  --header 'Content-Type: application/json' \\
  --header 'Accept: application/json' \\
  --data-raw '${escaped}'`;
}
