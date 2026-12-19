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
console.log("Contribution planner checks passed");
