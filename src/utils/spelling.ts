export interface CharDiff {
  char: string;
  status: 'correct' | 'wrong' | 'missing';
}

export function checkSpelling(
  inputRaw: string,
  targetRaw: string
): { exact: boolean; diffs: CharDiff[]; target: string; input: string } {
  const input = inputRaw.trim().toLowerCase();
  const target = targetRaw.trim().toLowerCase();
  const exact = input === target;
  const maxLen = Math.max(input.length, target.length);
  const diffs: CharDiff[] = [];

  for (let i = 0; i < maxLen; i++) {
    const expected = target[i];
    const actual = input[i];
    if (expected === undefined) {
      diffs.push({ char: actual, status: 'wrong' });
    } else if (actual === undefined) {
      diffs.push({ char: expected, status: 'missing' });
    } else if (actual === expected) {
      diffs.push({ char: expected, status: 'correct' });
    } else {
      diffs.push({ char: actual, status: 'wrong' });
    }
  }

  return { exact, diffs, target, input };
}
