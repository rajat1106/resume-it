// Country and required languages of a posting, for filtering the job list.

const PLACES: [RegExp, string][] = [
  [/netherlands|nederland|amsterdam|rotterdam|utrecht|eindhoven|the hague|den haag|\bhague\b|leiden|delft|groningen|haarlem|amstelveen|nijmegen|tilburg|breda|hoofddorp|\bnl\b/i, "Netherlands"],
  [/germany|deutschland|berlin|munich|münchen|hamburg|frankfurt|cologne|köln|stuttgart|düsseldorf|leipzig|dresden/i, "Germany"],
  [/united kingdom|\buk\b|england|scotland|london|manchester|edinburgh|leeds|bristol|cambridge|oxford/i, "United Kingdom"],
  [/belgium|brussels|antwerp|ghent|leuven/i, "Belgium"], [/france|paris|lyon/i, "France"], [/spain|madrid|barcelona/i, "Spain"],
  [/ireland|dublin/i, "Ireland"], [/switzerland|zurich|zürich|geneva|basel/i, "Switzerland"], [/austria|vienna|wien/i, "Austria"],
  [/poland|warsaw|krak[oó]w|wroc[lł]aw/i, "Poland"], [/portugal|lisbon|porto/i, "Portugal"], [/sweden|stockholm/i, "Sweden"],
  [/denmark|copenhagen/i, "Denmark"], [/italy|milan|rome/i, "Italy"], [/czech|prague/i, "Czechia"],
  [/united states|\busa?\b|new york|san francisco|seattle|boston|chicago|austin/i, "United States"], [/canada|toronto|vancouver/i, "Canada"],
];
export function countryOf(location: string): string {
  // "Remote · <list of allowed countries>" is a remote job, not a job in the first country listed.
  if (/^\s*remote\b/i.test(location)) return "Remote";
  const hit = PLACES.find(([re]) => re.test(location));
  if (hit) return hit[1];
  return /remote|anywhere|worldwide/i.test(location) ? "Remote" : "Other";
}

const LANGS: [string, RegExp][] = [
  ["Dutch", /\b(dutch|nederlands)\b/i], ["German", /\b(german|deutsch)\b/i], ["French", /\b(french|français|francais)\b/i],
  ["Spanish", /\b(spanish|español|espanol)\b/i], ["Italian", /\bitalian\b/i], ["Polish", /\bpolish\b/i], ["Swedish", /\bswedish\b/i], ["Danish", /\bdanish\b/i],
];
const NEED = /\b(fluen\w*|native|proficien\w*|required|requirement|must|mandatory|essential|business[- ]level|working (knowledge|proficiency)|excellent|strong|spoken and written|written and spoken|[bc][12]\b|vloeiend|beheersing|vereist|verhandlungssicher|fließend|sehr gute)/i;
const OPTIONAL = /\b(plus|bonus|nice to have|advantage|preferred|asset|pre)\b|\bis een pré\b/i;
const DUTCH_WORDS = new Set(["de", "het", "een", "van", "en", "je", "jij", "wij", "voor", "met", "zijn", "niet", "ook", "naar", "bij", "wat", "onze", "jouw"]);
const GERMAN_WORDS = new Set(["der", "die", "das", "und", "wir", "mit", "für", "ist", "nicht", "sie", "ein", "eine", "du", "dich", "unser", "deine", "bei"]);

/** Languages besides English a posting requires: asked for outright, or the posting itself is written in it. */
export function languagesNeeded(description: string): string[] {
  const need = new Set<string>();
  for (const sentence of description.split(/(?<=[.!?\n])\s+/)) {
    if (!NEED.test(sentence) || OPTIONAL.test(sentence)) continue;
    for (const [name, re] of LANGS) if (re.test(sentence)) need.add(name);
  }
  const words = description.toLowerCase().match(/[a-zäöüß]+/g) ?? [];
  if (words.length > 40) {
    const share = (set: Set<string>) => words.filter((w) => set.has(w)).length / words.length;
    if (share(DUTCH_WORDS) > 0.12) need.add("Dutch");
    if (share(GERMAN_WORDS) > 0.12) need.add("German");
  }
  return [...need];
}
