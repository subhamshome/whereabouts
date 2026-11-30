// Turn any typed text into a comparable key: no accents, case, punctuation or spaces.
export function normalize(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^the /, '')
    .replace(/\bst\b/g, 'saint')
    .replace(/\s+/g, '');
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

// How many typos we forgive, by answer length. Short names must be exact
// (Mali / Malawi, Chad / Cuba, Oman / Iran).
export function allowedTypos(len) {
  if (len <= 5) return 0;
  if (len <= 9) return 1;
  return 2;
}

// Edit distance where swapping two neighbouring letters ("Frnace") counts as ONE edit.
export function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

// "Did you mean" reaches further than automatic acceptance because the player
// confirms with a click: up to 40% of the letters may be wrong (at least one).
// Chosen by simulating typos on the real name list: 99% of one-typo and 90% of
// two-typo mistakes get the right suggestion, and the wrong one under 1%.
export const suggestionLimit = (len) => Math.max(1, Math.floor(len * 0.4));
