import { readFileSync } from "node:fs";

const programs = ["stars", "gde", "mvp", "rd"] as const;
type Program = typeof programs[number];
type Window = { from: string; to: string; complete: boolean };
type RecordKey = {
  program: Program;
  id: string;
  url?: string;
  outcomeUrls?: string[];
};
type Candidate = RecordKey & {
  title: string;
  date: string;
  description: string;
  type: string;
  verified: boolean;
  visibility: "public" | "private";
  evidence: string;
  metrics?: Partial<
    Record<
      | "readers"
      | "estimatedReaders"
      | "distribution"
      | "agentReviews"
      | "agentComments"
      | "minutes",
      number
    >
  >;
};
type Input = {
  windows: Partial<Record<Program, Window>>;
  existing: RecordKey[];
  candidates: Candidate[];
};
const types = [
  "SPEAKING",
  "BLOGPOST",
  "ARTICLE_PUBLICATION",
  "EVENT_ORGANIZATION",
  "HACKATHON",
  "OPEN_SOURCE_PROJECT",
  "VIDEO_PODCAST",
  "OTHER",
];
function validDate(s: string) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
}
function canonical(raw: string) {
  if (typeof raw !== "string" || !/^https?:\/\//i.test(raw)) {
    throw Error("Expected absolute HTTP(S) URL");
  }
  const u = new URL(raw);
  if (!u.hostname || u.username || u.password) {
    throw Error("Invalid host or embedded credentials");
  }
  u.hostname = u.hostname.replace(/^www\./, "");
  for (const key of [...u.searchParams.keys()]) {
    if (/^(utm_|ref$)/i.test(key)) u.searchParams.delete(key);
  }
  u.pathname = u.pathname.replace(/\/+$/, "");
  return u.href;
}
function nonempty(s: string) {
  return typeof s === "string" && s.trim().length > 0;
}
export function plan(input: Input) {
  const ids = new Set<string>();
  // Include alternate evidence for the same outcome, scoped to its destination.
  const coverage = new Map<string, string>();
  function outcomes(row: RecordKey) {
    const links = row.outcomeUrls ?? [];
    if (!Array.isArray(links)) throw Error("Expected outcomeUrls array");
    return [
      ...new Set(links.map((link) => row.program + ":" + canonical(link))),
    ];
  }
  function index(id: string, url: string, links: string[]) {
    ids.add(id);
    for (const key of [url, ...links]) {
      if (key && !coverage.has(key)) coverage.set(key, id);
    }
  }
  function keys(r: RecordKey) {
    if (!programs.includes(r.program) || !nonempty(r.id)) {
      throw Error("Expected program and stable activity id");
    }
    const prefix = r.program + ":";
    return [
      prefix + r.id.trim(),
      r.url === undefined ? "" : prefix + canonical(r.url),
    ];
  }
  for (const row of input.existing) {
    const [id, url] = keys(row);
    index(id, url, outcomes(row));
  }
  return input.candidates.map((c) => {
    const [id, url] = keys(c), w = input.windows[c.program];
    const hold = (reason: string) => ({ id, status: "hold", reason });
    if (!w || w.complete !== true) return hold("incomplete audit");
    if (
      !validDate(c.date) || !validDate(w.from) || !validDate(w.to) ||
      w.from > w.to || c.date < w.from || c.date > w.to
    ) return hold("date or window");
    const links = outcomes(c);
    if (ids.has(id) || coverage.has(url)) {
      return {
        ...hold("possible duplicate"),
        matchedId: ids.has(id) ? id : coverage.get(url),
      };
    }
    const shared = links.filter((key) => coverage.has(key));
    if (shared.length) {
      return {
        ...hold(
          shared.length === links.length
            ? "covered outcome"
            : "partial overlap",
        ),
        matchedIds: [...new Set(shared.map((key) => coverage.get(key)))],
      };
    }
    if (
      c.verified !== true ||
      ![c.title, c.description, c.type, c.evidence].every(nonempty)
    ) return hold("incomplete evidence or fields");
    if (c.visibility !== "public" && c.visibility !== "private") {
      return hold("unknown visibility");
    }
    if (
      c.visibility === "private" &&
      (url || links.length || c.program === "stars")
    ) {
      return hold("private evidence");
    }
    const category = c.type.trim().toLowerCase();
    const coaching = c.program === "mvp" && category === "mentorship/coaching";
    if (c.visibility === "public" && !url && !coaching) {
      return hold("missing public link");
    }
    for (const [key, value] of Object.entries(c.metrics ?? {})) {
      if (
        ![
          "readers",
          "estimatedReaders",
          "distribution",
          "agentReviews",
          "agentComments",
          "minutes",
        ].includes(key) || !Number.isSafeInteger(value) || value < 0
      ) return hold("invalid metric");
    }
    if (c.program === "stars" && !types.includes(c.type)) {
      return hold("unsupported Stars type");
    }
    if (
      c.program === "mvp" && category === "article" &&
      !(typeof c.metrics?.readers === "number" && c.metrics.readers > 0)
    ) return hold("measured readership required");
    index(id, url, links);
    const fields = {
      title: c.title,
      description: c.description,
      type: c.type,
      date: c.date,
      ...(c.url ? { url: c.url } : {}),
    };
    return {
      id,
      status: "review",
      fields: c.program === "stars"
        ? { ...fields, date: c.date + "T00:00:00.000Z" }
        : { ...fields, visibility: c.visibility, metrics: c.metrics ?? {} },
    };
  });
}
if (import.meta.main) {
  console.log(
    JSON.stringify(plan(JSON.parse(readFileSync(0, "utf8"))), null, 2),
  );
}
