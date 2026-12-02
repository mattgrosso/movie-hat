// What a tap on a drawn movie's poster reveals (bug report,
// 2026-09-13: "a button I could tap, something small and subtle for each
// poster on the home screen, that would show me the details of when it was
// added to the hat exactly, then by whom, and whatever other information we
// have").
//
// Everything here is already on the history record — `timeStamp` is written
// when a movie goes INTO the hat (PickAMovie), `dateDrawn` when it comes
// out (DrawMovie) — it just never had anywhere to show. Label/value rows
// since 2026-09-16 ("the style of that whole open panel should be a little
// nicer"), so the panel can set them in two columns; both halves are plain
// text and the component never renders them as markup.

const DAY_MS = 24 * 60 * 60 * 1000;

const asDate = (value) => {
  if (value == null || value === '') return null;
  const date = new Date(typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// The day only. The card used to give the minute too ("Jul 13, 2023, 1:35 PM"),
// which nobody needs to know about a movie night.
export const formatDay = (value) => {
  const date = asDate(value);
  if (!date) return null;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const daysBetween = (from, to) => Math.max(0, Math.round((to - from) / DAY_MS));

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// How long a movie sat in the hat, the way you'd say it: days up to two
// months, then months, then years and months ("1189 days" told nobody much).
export const formatWait = (days) => {
  if (!Number.isFinite(days) || days < 0) return null;
  if (days === 0) return 'Drawn the same day';
  if (days < 60) return plural(days, 'day');
  const months = Math.round(days / 30.44);
  if (months < 12) return plural(months, 'month');
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${plural(years, 'year')}, ${plural(rest, 'month')}` : plural(years, 'year');
};

// TMDB gives runtime in whole minutes. "1h 26m" the way a listings page says
// it; under an hour stays "47m" rather than "0h 47m".
export const formatRuntime = (value) => {
  const minutes = Number(value);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
};

/**
 * The card behind a drawn poster, sorted the way it is read (2026-12-02,
 * Matt: "make it clear, easy to find, easy to understand, neatly sorted"):
 * what the film is (one line of facts under the title), the note it went in
 * with, then its time in this hat. Where to watch is the component's own.
 *
 * @param {object} movie   a history record
 * @param {{ rank?: string, runtime?: number }} options  the draw's ordinal
 *   ("3rd") if known, and the film's runtime in MINUTES. Runtime is not on
 *   the stored record -- every one was saved from TMDB's SEARCH response,
 *   which omits it -- so the card looks it up and passes it in.
 * @returns {{ facts: string[], note: string|null, hat: Array<{ label: string, value: string }> }}
 */
export const historyDetailCard = (movie, { rank, runtime } = {}) => {
  const card = { facts: [], note: null, hat: [] };
  if (!movie) return card;

  // About the film: year, length, rating.
  const released = asDate(movie.release_date);
  if (released) card.facts.push(String(released.getUTCFullYear()));
  const runtimeText = formatRuntime(runtime ?? movie.runtime);
  if (runtimeText) card.facts.push(runtimeText);
  if (Number.isFinite(Number(movie.vote_average)) && Number(movie.vote_average) > 0) {
    card.facts.push(`TMDB ${Number(movie.vote_average).toFixed(1)}`);
  }

  if (movie.note) card.note = String(movie.note);

  // Its time in this hat, in the order it happened.
  const added = asDate(movie.timeStamp);
  const drawn = asDate(movie.dateDrawn);

  if (movie.addedBy && added) card.hat.push({ label: 'Added', value: `${formatDay(added)} by ${movie.addedBy}` });
  else if (movie.addedBy) card.hat.push({ label: 'Added', value: `by ${movie.addedBy}` });
  else if (added) card.hat.push({ label: 'Added', value: formatDay(added) });

  if (drawn) card.hat.push({ label: 'Drawn', value: `${formatDay(drawn)}${rank ? ` · ${rank} draw` : ''}` });
  else if (rank) card.hat.push({ label: 'Drawn', value: `${rank} draw` });

  if (added && drawn) card.hat.push({ label: 'Waited', value: formatWait(daysBetween(added, drawn)) });

  return card;
};
