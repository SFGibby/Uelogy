// One rule for "is this data file mock?": the loader scripts stamp the word
// MOCK into the file's `generated` note until real data replaces it. Pages
// show a "Mock data" chip when this is true.
export function isMock(generated: string | null | undefined): boolean {
  return /mock/i.test(generated ?? '');
}
