import assert from "node:assert/strict";
import { test } from "node:test";
import { countryOf, languagesNeeded } from "./jobFacets.ts";

test("language requirements", () => {
  assert.deepEqual(languagesNeeded("You speak fluent Dutch and English."), ["Dutch"]);
  assert.deepEqual(languagesNeeded("Dutch is a plus. English required."), []);
  assert.deepEqual(languagesNeeded("Business-level German is required."), ["German"]);
  const nl = "Wij zoeken een collega voor het team. Je werkt met de data van onze klanten en je bent niet bang voor een uitdaging. ".repeat(3);
  assert.deepEqual(languagesNeeded(nl), ["Dutch"]);
});
test("country from location", () => {
  assert.equal(countryOf("Amsterdam, North Holland"), "Netherlands");
  assert.equal(countryOf("Remote · Europe"), "Remote");
  assert.equal(countryOf("Berlin"), "Germany");
});
test("remote lists are remote", () => {
  assert.equal(countryOf("Remote · Belgium, Netherlands, Germany"), "Remote");
});
