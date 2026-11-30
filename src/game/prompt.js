// The question shown above the answer box, worded for what is being guessed.
export function noun(categories = []) {
  const has = (c) => categories.includes(c);
  if (has('country') && !has('territory') && !has('disputed')) return 'country';
  if (has('territory') && !has('country') && !has('disputed')) return 'territory';
  if (has('country') && has('territory')) return 'country or territory';
  return 'place';
}

export function promptFor({ guess, categories }) {
  const n = noun(categories);
  if (guess === 'capital') return `What is the capital of this ${n}?`;
  if (guess === 'both') return `Name this ${n} and its capital.`;
  return `Which ${n} is this?`;
}
