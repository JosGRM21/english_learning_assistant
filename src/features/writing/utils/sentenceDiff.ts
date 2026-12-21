export interface DiffSegment {
  text: string;
  changed: boolean;
}

export interface SentenceDiffResult {
  originalParts: DiffSegment[];
  correctedParts: DiffSegment[];
}

interface Token {
  text: string;
  isSpace: boolean;
}

const MAX_LCS_TOKENS = 120;

function tokenize(input: string): Token[] {
  const matches = input.match(/\s+|[\p{L}\p{N}'’]+|[^\s\p{L}\p{N}'’]+/gu);
  if (!matches) return [];
  return matches.map((text) => ({
    text,
    isSpace: /^\s+$/.test(text),
  }));
}

function coalesce(segments: DiffSegment[]): DiffSegment[] {
  const merged: DiffSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const last = merged[merged.length - 1];
    if (last && last.changed === seg.changed) {
      last.text += seg.text;
    } else {
      merged.push({ text: seg.text, changed: seg.changed });
    }
  }
  return merged;
}

function computeLcsMatches(a: string[], b: string[]): { matchA: boolean[]; matchB: boolean[] } {
  const n = a.length;
  const m = b.length;
  const matchA = new Array<boolean>(n).fill(false);
  const matchB = new Array<boolean>(m).fill(false);

  if (n === 0 || m === 0) return { matchA, matchB };

  // Fallback to prefix/suffix matching for very long sentences
  if (n > MAX_LCS_TOKENS || m > MAX_LCS_TOKENS) {
    let prefix = 0;
    while (prefix < n && prefix < m && a[prefix] === b[prefix]) {
      matchA[prefix] = true;
      matchB[prefix] = true;
      prefix++;
    }
    let suffix = 0;
    while (
      suffix < n - prefix &&
      suffix < m - prefix &&
      a[n - 1 - suffix] === b[m - 1 - suffix]
    ) {
      matchA[n - 1 - suffix] = true;
      matchB[m - 1 - suffix] = true;
      suffix++;
    }
    return { matchA, matchB };
  }

  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      matchA[i] = true;
      matchB[j] = true;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }

  return { matchA, matchB };
}

function buildSegments(tokens: Token[], wordMatches: boolean[]): DiffSegment[] {
  const segments: DiffSegment[] = [];
  let wordIdx = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.isSpace) {
      // Only mark space as changed if both immediately surrounding non-space tokens changed
      const prevChanged = wordIdx > 0 ? !wordMatches[wordIdx - 1] : false;
      const nextChanged = wordIdx < wordMatches.length ? !wordMatches[wordIdx] : false;
      segments.push({ text: tok.text, changed: prevChanged && nextChanged });
    } else {
      segments.push({ text: tok.text, changed: !wordMatches[wordIdx] });
      wordIdx++;
    }
  }

  return coalesce(segments);
}

/**
 * Computes a clean, punctuation-aware word-level diff between an original
 * sentence and its corrected version while preserving exact spacing.
 */
export function computeSentenceDiff(original: string, corrected: string): SentenceDiffResult {
  const origTokens = tokenize(original);
  const corrTokens = tokenize(corrected);

  const origWords = origTokens.filter((t) => !t.isSpace).map((t) => t.text);
  const corrWords = corrTokens.filter((t) => !t.isSpace).map((t) => t.text);

  const { matchA, matchB } = computeLcsMatches(origWords, corrWords);

  return {
    originalParts: buildSegments(origTokens, matchA),
    correctedParts: buildSegments(corrTokens, matchB),
  };
}
