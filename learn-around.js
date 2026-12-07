// The "Around it" facts on a constellation's Learn page: what borders it, where it sits in the sky, when it is
// well placed in the evening, which of its stars have names, and what it is called in other languages.
// Everything is read from the vendored catalog or computed from it. Nothing is looked up elsewhere and nothing
// is invented. Pure: no DOM, no network (the one extra file, the borders, is loaded by the caller).

import { centerOf, constellationStars } from "./sky-engine.js";

export const BORDERS_PATH = "vendor/d3-celestial/data/constellations.borders.json";

// Each border segment in the catalog lists the two constellations it separates, as "And,Lac".
// Returned as id → sorted list of neighbouring ids (so the relation is the same from both sides).
export async function loadBorders(path = BORDERS_PATH) {
  const document = await (await fetch(path)).json();
  return adjacencyFrom(document.features.map((feature) => feature.ids));
}

export function adjacencyFrom(idPairs) {
  const sets = new Map();
  for (const pair of idPairs) {
    const [a, b] = String(pair).split(",").map((part) => part.trim());
    if (!a || !b || a === b) continue;
    if (!sets.has(a)) sets.set(a, new Set());
    if (!sets.has(b)) sets.set(b, new Set());
    sets.get(a).add(b);
    sets.get(b).add(a);
  }
  return new Map([...sets].map(([id, set]) => [id, [...set].sort()]));
}

// Which part of the sky the pattern's centre is in, from its declination (degrees north or south of the equator).
export function whereInSky(declination) {
  if (declination >= 60) return "Far northern sky, close to the north celestial pole";
  if (declination >= 15) return "Northern sky";
  if (declination > -15) return "Near the celestial equator, so it can be seen from most of the world";
  if (declination > -60) return "Southern sky";
  return "Far southern sky, close to the south celestial pole";
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTH_STARTS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]; // day of the year, ordinary year
const EQUINOX_DAY = 79; // the March equinox, when the Sun's right ascension is 0 hours
const DAYS_PER_YEAR = 365.25;

// The month when the pattern's centre is highest in the sky at 9 PM local time. At 9 PM the local sidereal
// time is the Sun's right ascension plus 9 hours, and the pattern is highest when that equals its own.
export function bestMonth(rightAscensionDegrees) {
  const hours = (((rightAscensionDegrees % 360) + 360) % 360) / 15;
  const sunHours = (hours - 9 + 24) % 24;
  const day = (EQUINOX_DAY + (sunHours / 24) * DAYS_PER_YEAR) % DAYS_PER_YEAR;
  let month = MONTH_STARTS.length - 1;
  while (month > 0 && day < MONTH_STARTS[month]) month -= 1;
  return MONTHS[month];
}

const clean = (text) => (text || "").replace(/\s+/g, " ").trim();

// How the pattern's stars are named: "11 of its 23 stars have names: Rigel, Betelgeuse, and 9 more."
export function namedStarsText(model) {
  const named = model.stars.filter((star) => star.hasName).sort((a, b) => a.magnitude - b.magnitude || a.index - b.index);
  if (named.length === 0) return `None of its ${model.total} stars has a common name in the catalog.`;
  const shown = named.slice(0, 3).map((star) => star.name);
  const rest = named.length - shown.length;
  return `${named.length} of its ${model.total} ${model.total === 1 ? "star has" : "stars have"} names, brightest first: ${shown.join(", ")}${rest > 0 ? `, and ${rest} more` : ""}.`;
}

// A few of the constellation's names in other languages, as the catalog records them.
export const LANGUAGES = Object.freeze([["French", "fr"], ["Spanish", "es"], ["German", "de"], ["Japanese", "ja"], ["Chinese", "zh"]]);

export function otherNames(properties) {
  const english = clean(properties.en);
  const seen = new Set([english]);
  const names = [];
  for (const [language, key] of LANGUAGES) {
    const value = clean(properties[key]);
    if (!value || seen.has(value)) continue; // skip a name that is spelled the same as one already listed
    seen.add(value);
    names.push([language, value]);
  }
  return names;
}

// The rows for the tab: { label, text } or { label, neighbours: [{ id, english }] }.
// `model` is the chart model from learn-chart.js (for the star names).
export function aroundRows(id, catalog, adjacency, model) {
  const properties = catalog.info.get(id);
  if (!properties) throw new Error(`Unknown constellation "${id}".`);
  const center = centerOf(constellationStars(catalog.lines.get(id)));

  const rows = [
    { label: "Where in the sky", text: whereInSky(center.declination) },
    { label: "Best time to see it", text: `Highest in the sky at 9 PM around ${bestMonth(center.rightAscension)}` },
  ];
  if (model) rows.push({ label: "Named stars", text: namedStarsText(model) }); // needs the star data; left out if it did not load

  if (adjacency) {
    const neighbours = (adjacency.get(id) || []).filter((other) => catalog.info.has(other));
    rows.push({
      label: "Neighbours",
      neighbours: neighbours.map((other) => ({ id: other, english: clean(catalog.info.get(other).en) || clean(catalog.info.get(other).name) })),
    });
  }

  const names = otherNames(properties);
  if (names.length) rows.push({ label: "In other languages", text: names.map(([language, value]) => `${language}: ${value}`).join(" · ") });
  return rows;
}
