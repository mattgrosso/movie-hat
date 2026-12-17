// The add box's TMDb search, a batch at a time.
//
// Report of 2026-12-17: the search kept only the 12 most-voted matches from
// TMDb's first page, so a brand-new film ("Mouse", 2026, a handful of votes)
// sorted to the bottom and was cut. Now nothing is thrown away: the screen
// shows 12 at a time and asks for more as you scroll (or tap Show more),
// and once TMDb's first page of 20 is used up it fetches the next.
//
// Each page TMDb sends is sorted by votes on its own and appended, so the
// results already on screen never move when more arrive.
//
// The search state is a plain object kept in the store beside the shown
// choices: { query, buffer, nextPage, totalPages }. `buffer` holds matches
// fetched but not yet shown.
const API = 'https://api.themoviedb.org/3';
export const BATCH_SIZE = 12;

export function toChoice (result) {
  return {
    id: result.id,
    popularity: result.popularity,
    // What the film was MADE in, for the "subtitled" caption on the draw
    // screen (utils/movieLanguage.js). Stored rather than looked up later:
    // it never changes, and it costs nothing here.
    original_language: result.original_language,
    poster_path: result.poster_path,
    release_date: result.release_date,
    title: result.title,
    vote_average: result.vote_average,
    vote_count: result.vote_count
  };
}

export function byVotes (a, b) {
  return (b.vote_count || 0) - (a.vote_count || 0);
}

/** One page of TMDb's search. Throws on a failed answer. */
export async function fetchSearchPage (query, page) {
  const response = await fetch(`${API}/search/movie?api_key=${process.env.VUE_APP_TMDB_API_KEY}` +
    `&language=en-US&query=${encodeURIComponent(query)}&page=${page}`);
  if (!response.ok) throw new Error(`TMDb responded ${response.status}`);
  const data = await response.json();
  return {
    results: data.results || [],
    totalPages: Number(data.total_pages) || 1
  };
}

export function newSearch (query) {
  return { query, buffer: [], nextPage: 1, totalPages: 1 };
}

export function hasMore (search) {
  return Boolean(search) && (search.buffer.length > 0 || search.nextPage <= search.totalPages);
}

/**
 * The next batch to show, and the search state after it. Fetches TMDb pages
 * until there are enough for a batch or TMDb runs out. `shownIds` keeps a
 * film TMDb repeats across pages from appearing twice.
 */
export async function nextBatch (search, { shownIds = [], fetchPage = fetchSearchPage, size = BATCH_SIZE } = {}) {
  let buffer = [...search.buffer];
  let { nextPage, totalPages } = search;
  const seen = new Set([...shownIds, ...buffer.map((movie) => movie.id)]);

  while (buffer.length < size && nextPage <= totalPages) {
    const page = await fetchPage(search.query, nextPage);
    totalPages = page.totalPages;
    nextPage += 1;
    const fresh = page.results
      .filter((result) => !seen.has(result.id))
      .map(toChoice)
      .sort(byVotes);
    fresh.forEach((movie) => seen.add(movie.id));
    buffer = buffer.concat(fresh);
  }

  return {
    batch: buffer.slice(0, size),
    search: { ...search, buffer: buffer.slice(size), nextPage, totalPages }
  };
}

const nameTooLong = (name) => String(name || '').split(' ').length > 3;

async function getUSProviders (id) {
  try {
    const response = await fetch(`${API}/movie/${id}/watch/providers?api_key=${process.env.VUE_APP_TMDB_API_KEY}`);
    const data = await response.json();
    return data.results?.US || null;
  } catch (error) {
    console.error(error);
    return null;
  }
}

/** Streaming icons for one batch, all lookups at once. Mutates the batch. */
export async function addStreamers (batch, getProviders = getUSProviders) {
  await Promise.all(batch.map(async (movie) => {
    const US = await getProviders(movie.id);
    if (!US) {
      movie.streamers = null;
      return;
    }
    const shortNamed = (providers) =>
      providers.filter((provider) => !nameTooLong(provider.provider_name)).slice(0, 5);
    const streamers = {};
    if (US.flatrate) streamers.flatrate = shortNamed(US.flatrate);
    if (US.rent) streamers.rent = shortNamed(US.rent);
    movie.streamers = Object.keys(streamers).length ? streamers : null;
  }));
  return batch;
}
