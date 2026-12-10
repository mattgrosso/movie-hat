// The words under the hat's name on the home screen of the iOS shell
// (Hat.vue's plaque; Matt, 2026-12-10: "a bit more of a header that says
// something nice"). `count` is how many movies are in the hat, or
// undefined/null while the hat is still being read.

export function plaqueWords (count) {
  if (count === undefined || count === null) return null;
  const n = Number(count) || 0;
  if (n === 0) return { count: 'Nothing in the hat yet', line: 'Add a movie to get it started.' };
  if (n === 1) return { count: '1 movie in the hat', line: 'An easy draw tonight.' };
  return { count: `${n} movies in the hat`, line: 'Tonight\'s pick is in here somewhere.' };
}
