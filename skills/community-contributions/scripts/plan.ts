import { readFileSync } from "node:fs";

const programs = ["stars", "gde", "mvp", "rd"] as const;
type Program = typeof programs[number];
type Window = { from: string; to: string; complete: boolean };
type RecordKey = { program: Program; id: string; url?: string };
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
  const ids = new Set<string>(), urls = new Set<string>();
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
    ids.add(id);
    if (url) urls.add(url);
  }
  return input.candidates.map((c) => {
    const [id, url] = keys(c), w = input.windows[c.program];
    const hold = (reason: string) => ({ id, status: "hold", reason });
    if (!w || w.complete !== true) return hold("incomplete audit");
    if (
      !validDate(c.date) || !validDate(w.from) || !validDate(w.to) ||
      w.from > w.to || c.date < w.from || c.date > w.to
    ) return hold("date or window");
    if (ids.has(id) || urls.has(url)) return hold("possible duplicate");
    if (
      c.verified !== true ||
      ![c.title, c.description, c.type, c.evidence].every(nonempty)
    ) return hold("incomplete evidence or fields");
    if (c.visibility !== "public" && c.visibility !== "private") {
      return hold("unknown visibility");
    }
    if (c.visibility === "private" && (url || c.program === "stars")) {
      return hold("private evidence");
    }
    if (c.visibility === "public" && !url) return hold("missing public link");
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
    ids.add(id);
    if (url) urls.add(url);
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
