import { plan } from "./plan.ts";
import assert from "node:assert/strict";
type Input = Parameters<typeof plan>[0];
const window = { from: "2026-01-01", to: "2026-12-31", complete: true };
const row: Input["candidates"][number] = {
  program: "stars",
  id: "talk-1",
  title: "Demo",
  description: "Presented a demo.",
  type: "SPEAKING",
  verified: true,
  evidence: "agenda and recording",
  date: window.from,
  url: "https://example.org/talk",
  visibility: "public",
};
const input: Input = {
  windows: { stars: window, gde: window, mvp: window, rd: window },
  existing: [],
  candidates: [row],
};
const batch: Input["candidates"] = [
  row,
  {
    ...row,
    id: "second",
    url: "https://www.example.org/talk/?utm_source=x&ref=mail",
  },
  { ...row, url: "https://example.org/other" },
  { ...row, id: "third", url: row.url + "#session2" },
  ...(["gde", "mvp", "rd"] as const).map((program) => ({
    ...row,
    program,
    type: "Talk",
    date: window.to,
  })),
];
const results = plan({ ...input, candidates: batch });
assert.deepEqual(results.map((x) => x.status), [
  "review",
  "hold",
  "hold",
  "review",
  "review",
  "review",
  "review",
]);
assert.ok("fields" in results[0]);
assert.deepEqual(results[0].fields, {
  title: row.title,
  description: row.description,
  url: row.url,
  type: row.type,
  date: "2026-01-01T00:00:00.000Z",
});
for (
  const change of [
    { verified: false },
    { date: "2026-02-29" },
    { date: "2025-12-31" },
    { type: "FORUM" },
    { visibility: "private" as const },
    { url: undefined },
    { metrics: { readers: -1 } },
  ]
) {
  assert.equal(
    plan({ ...input, candidates: [{ ...row, ...change }] })[0].status,
    "hold",
  );
}
assert.equal(plan({ ...input, existing: [row] })[0].status, "hold");
assert.equal(plan({ ...input, windows: {} })[0].status, "hold");
assert.throws(() =>
  plan({ ...input, candidates: [{ ...row, url: "javascript:alert(1)" }] })
);
const feedback = plan({
  ...input,
  candidates: [{
    ...row,
    program: "gde",
    type: "Feedback",
    visibility: "private",
    url: undefined,
    metrics: { minutes: 120 },
  }],
})[0];
assert.equal(feedback.status, "review");
assert.ok(!JSON.stringify(feedback).includes(row.evidence));
type Draft = Input["candidates"][number];
function check(candidate: Draft, existing: Input["existing"] = []) {
  const result = plan({ ...input, existing, candidates: [candidate] })[0];
  return "reason" in result ? result.reason : result.status;
}
const coach: Draft = {
  ...row,
  program: "mvp",
  type: "Mentorship/Coaching",
  url: undefined,
};
assert.equal(check(coach), "review");
assert.equal(
  check({ ...coach, verified: false }),
  "incomplete evidence or fields",
);
assert.equal(check({ ...coach, program: "rd" }), "missing public link");
const article: Draft = { ...row, program: "mvp", type: "Article" };
for (
  const metrics of [{}, { distribution: 400 }, { estimatedReaders: 200 }, {
    agentReviews: 3,
  }, { readers: 0 }]
) {
  assert.equal(check({ ...article, metrics }), "measured readership required");
}
assert.equal(check({ ...article, metrics: { readers: 30 } }), "review");
assert.equal(check({ ...article, metrics: { readers: -1 } }), "invalid metric");
assert.equal(
  check({ ...article, url: undefined, metrics: { readers: 30 } }),
  "missing public link",
);
assert.equal(check({ ...article, program: "rd" }), "review");
const topic = "https://example.org/design";
const collection = {
  ...row,
  outcomeUrls: [topic, "https://example.org/session"],
};
const followup = {
  ...row,
  id: "implementation",
  url: "https://example.org/code",
  outcomeUrls: [topic + "/?utm_medium=email"],
};
assert.equal(check(followup, [collection]), "covered outcome");
assert.equal(
  check({ ...followup, outcomeUrls: [topic, topic + "#new"] }, [collection]),
  "partial overlap",
);
assert.equal(
  check({ ...followup, outcomeUrls: [topic + "#new"] }, [collection]),
  "review",
);
assert.equal(
  check({ ...followup, url: topic, outcomeUrls: [] }, [collection]),
  "possible duplicate",
);
assert.equal(check({ ...followup, program: "gde" }, [collection]), "review");
const overlap = plan({ ...input, candidates: [collection, followup] })[1];
assert.ok("matchedIds" in overlap);
assert.deepEqual(overlap.matchedIds, ["stars:talk-1"]);
assert.ok(!JSON.stringify(overlap).includes(topic));
console.log("Contribution planner checks passed");
