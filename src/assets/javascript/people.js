// Who added a movie is stored as a plain name, stamped at the moment it went
// in — and the same person arrives spelled differently depending on where
// they added it from: Movie Hat stamps the Google name ("Matt Grosso"),
// Cinema Roll stamps its profile name ("mattgrosso"). Wrapped listed those as
// two people (bug report, 2026-12-02).
//
// So tallies group names that differ only in capitals, spaces or
// punctuation. Different spellings ("Matt" vs "Matt Grosso", or a name vs an
// email) still count apart — telling those are one person would need the
// adder's email saved on the movie, which neither app does yet.

/** The grouping key: letters and digits only, lower-cased. */
export function personKey (name) {
  return String(name || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

const capitals = (name) => (name.match(/\p{Lu}/gu) || []).length;

/**
 * Tallies names → [{ name, count }], biggest first. Each group is shown
 * under its fullest spelling: one with a space beats one without, then the
 * properly capitalised one, then the spelling used most, then the longer one.
 */
export function tallyPeople (names = []) {
  const groups = new Map();

  names.forEach((raw) => {
    const name = String(raw || '').trim();
    const key = personKey(name);
    if (!key) return;

    const group = groups.get(key) || { count: 0, spellings: new Map() };
    group.count += 1;
    group.spellings.set(name, (group.spellings.get(name) || 0) + 1);
    groups.set(key, group);
  });

  const fullest = (spellings) => [...spellings.entries()].sort(([a, aUses], [b, bUses]) =>
    Number(/\s/.test(b)) - Number(/\s/.test(a)) ||
    capitals(b) - capitals(a) ||
    bUses - aUses ||
    b.length - a.length ||
    a.localeCompare(b))[0][0];

  return [...groups.values()]
    .map((group) => ({ name: fullest(group.spellings), count: group.count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
