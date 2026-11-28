import assert from "node:assert/strict";
import { test } from "node:test";
import { applyTexEdits } from "./texEdits.ts";

test("applies edits in order and reports misses", () => {
  const r = applyTexEdits("\\section{Skills}\nPython", [
    { find: "Python", replace: "Python, SQL" },
    { find: "SQL", replace: "SQL, dbt" },
    { find: "Rust", replace: "Go" },
    { find: "", replace: "x" },
  ]);
  assert.equal(r.tex, "\\section{Skills}\nPython, SQL, dbt");
  assert.deepEqual(r.missed, ["Rust", ""]);
});
