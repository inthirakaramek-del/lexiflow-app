import { CardData } from "./fallbackGenerator";

export type DiffSegment =
  | { type: "correct"; word: string }
  | { type: "wrong"; userWord: string; expectedWord: string }
  | { type: "missing"; expectedWord: string }
  | { type: "extra"; userWord: string };

export interface WordDiffResult {
  segments: DiffSegment[];
  correctCount: number;
  totalTarget: number;
  isPerfect: boolean;
  /** For Word Chips mode: length equals userTokens.length, true if that chip is in the right LCS alignment */
  userTokenCorrectFlags: boolean[];
}

export function normalizeWordToken(word: string): string {
  return word
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()?"'“”‘’[\]]/g, "")
    .trim();
}

/**
 * Strictly checks whether a cached card is a real AI-generated story (NEVER a fallback card).
 */
export function isRealGeneratedCard(card: CardData | undefined | null): card is CardData {
  if (!card || !Array.isArray(card.sentences) || card.sentences.length === 0) return false;
  if (card.isFallback) return false;
  if (card.wordTranslation && card.wordTranslation.includes("คำแปลของ")) return false;
  return true;
}

/**
 * Computes a fair LCS-based word-by-word diff between userTokens and targetTokens.
 * Missing a word in the middle will only flag that 1 missing word instead of marking the rest wrong.
 */
export function diffWordLists(userTokens: string[], targetTokens: string[]): WordDiffResult {
  const normUser = userTokens.map(normalizeWordToken);
  const normTarget = targetTokens.map(normalizeWordToken);
  const m = normUser.length;
  const n = normTarget.length;

  // Build LCS DP table
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (normUser[i] && normUser[i] === normTarget[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const rawOps: Array<
    | { type: "correct"; userIdx: number; targetIdx: number }
    | { type: "extra"; userIdx: number }
    | { type: "missing"; targetIdx: number }
  > = [];

  const userTokenCorrectFlags = new Array<boolean>(m).fill(false);

  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (normUser[i] && normUser[i] === normTarget[j]) {
      rawOps.push({ type: "correct", userIdx: i, targetIdx: j });
      userTokenCorrectFlags[i] = true;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rawOps.push({ type: "extra", userIdx: i });
      i++;
    } else {
      rawOps.push({ type: "missing", targetIdx: j });
      j++;
    }
  }
  while (i < m) {
    rawOps.push({ type: "extra", userIdx: i });
    i++;
  }
  while (j < n) {
    rawOps.push({ type: "missing", targetIdx: j });
    j++;
  }

  // Pair adjacent extra + missing into cleaner "wrong" (substitution) segments
  const segments: DiffSegment[] = [];
  let correctCount = 0;
  let k = 0;
  while (k < rawOps.length) {
    const cur = rawOps[k];
    if (cur.type === "correct") {
      correctCount++;
      segments.push({ type: "correct", word: targetTokens[cur.targetIdx] });
      k++;
    } else if (cur.type === "extra" && k + 1 < rawOps.length && rawOps[k + 1].type === "missing") {
      const next = rawOps[k + 1] as { type: "missing"; targetIdx: number };
      segments.push({
        type: "wrong",
        userWord: userTokens[cur.userIdx],
        expectedWord: targetTokens[next.targetIdx],
      });
      k += 2;
    } else if (cur.type === "missing" && k + 1 < rawOps.length && rawOps[k + 1].type === "extra") {
      const next = rawOps[k + 1] as { type: "extra"; userIdx: number };
      segments.push({
        type: "wrong",
        userWord: userTokens[next.userIdx],
        expectedWord: targetTokens[cur.targetIdx],
      });
      k += 2;
    } else if (cur.type === "extra") {
      segments.push({ type: "extra", userWord: userTokens[cur.userIdx] });
      k++;
    } else {
      segments.push({ type: "missing", expectedWord: targetTokens[cur.targetIdx] });
      k++;
    }
  }

  const isPerfect =
    m === n &&
    correctCount === n &&
    segments.every((s) => s.type === "correct");

  return {
    segments,
    correctCount,
    totalTarget: n,
    isPerfect,
    userTokenCorrectFlags,
  };
}

export type CharDiffSegment =
  | { type: "correct"; char: string }
  | { type: "wrong"; userChar: string; expectedChar: string }
  | { type: "missing"; expectedChar: string }
  | { type: "extra"; userChar: string };

export interface CharDiffResult {
  segments: CharDiffSegment[];
  correctCount: number;
  totalTarget: number;
  isPerfect: boolean;
}

/**
 * Character-by-character LCS diff for spelling practice.
 * Wrong/extra characters are highlighted in red; missing positions show a blank slot.
 */
export function diffCharacters(userInput: string, targetWord: string): CharDiffResult {
  const cleanUser = userInput.trim();
  const cleanTarget = targetWord.trim();
  const uChars = Array.from(cleanUser);
  const tChars = Array.from(cleanTarget);
  const m = uChars.length;
  const n = tChars.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (uChars[i].toLowerCase() === tChars[j].toLowerCase()) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const rawOps: Array<
    | { type: "correct"; uIdx: number; tIdx: number }
    | { type: "extra"; uIdx: number }
    | { type: "missing"; tIdx: number }
  > = [];

  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (uChars[i].toLowerCase() === tChars[j].toLowerCase()) {
      rawOps.push({ type: "correct", uIdx: i, tIdx: j });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rawOps.push({ type: "extra", uIdx: i });
      i++;
    } else {
      rawOps.push({ type: "missing", tIdx: j });
      j++;
    }
  }
  while (i < m) {
    rawOps.push({ type: "extra", uIdx: i });
    i++;
  }
  while (j < n) {
    rawOps.push({ type: "missing", tIdx: j });
    j++;
  }

  const segments: CharDiffSegment[] = [];
  let correctCount = 0;
  let k = 0;
  while (k < rawOps.length) {
    const cur = rawOps[k];
    if (cur.type === "correct") {
      correctCount++;
      segments.push({ type: "correct", char: tChars[cur.tIdx] });
      k++;
    } else if (cur.type === "extra" && k + 1 < rawOps.length && rawOps[k + 1].type === "missing") {
      const next = rawOps[k + 1] as { type: "missing"; tIdx: number };
      segments.push({
        type: "wrong",
        userChar: uChars[cur.uIdx],
        expectedChar: tChars[next.tIdx],
      });
      k += 2;
    } else if (cur.type === "missing" && k + 1 < rawOps.length && rawOps[k + 1].type === "extra") {
      const next = rawOps[k + 1] as { type: "extra"; uIdx: number };
      segments.push({
        type: "wrong",
        userChar: uChars[next.uIdx],
        expectedChar: tChars[cur.tIdx],
      });
      k += 2;
    } else if (cur.type === "extra") {
      segments.push({ type: "extra", userChar: uChars[cur.uIdx] });
      k++;
    } else {
      segments.push({ type: "missing", expectedChar: tChars[cur.tIdx] });
      k++;
    }
  }

  const isPerfect =
    cleanUser.toLowerCase() === cleanTarget.toLowerCase() && n > 0;

  return {
    segments,
    correctCount,
    totalTarget: n,
    isPerfect,
  };
}
