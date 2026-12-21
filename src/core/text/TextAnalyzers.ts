import type { IrregularVerbForms } from '../types/vocab';

const FUNCTION_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to', 'for', 'of', 'by', 'with',
  'from', 'as', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'will', 'would', 'can', 'could', 'should', 'may', 'might', 'must',
  'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them', 'my', 'your',
  'his', 'its', 'our', 'their', 'this', 'that', 'these', 'those', 'there', 'here', 'not', 'no',
  'yes', 'so', 'very', 'just', 'also', 'than', 'then', 'when', 'where', 'why', 'how', 'who', 'what',
  'which', 'all', 'some', 'any', 'more', 'most', 'up', 'out', 'about', 'into', 'over', 'after',
]);

function tokenizeWords(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/[’']/g, "'")
      .match(/[a-z]+(?:'[a-z]+)?/g) ?? []
  );
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class TextComplexityAnalyzer {
  /**
   * Computes pragmatic local metrics stable for short texts.
   * Returns selfRepairRate = null when hintsTotal is 0 / absent (Quick mode).
   */
  public static analyze(params: {
    text: string;
    errorsCount: number;
    hintsTotal?: number;
    hintsResolved?: number;
  }): {
    wordCount: number;
    errorsPer100Words: number;
    selfRepairRate: number | null;
    lexicalVarietyScore: number;
  } {
    const tokens = tokenizeWords(params.text);
    const wordCount = tokens.length;
    if (wordCount === 0) {
      return {
        wordCount: 0,
        errorsPer100Words: 0,
        selfRepairRate: null,
        lexicalVarietyScore: 0,
      };
    }

    const errorsPer100Words = Number(((params.errorsCount / wordCount) * 100).toFixed(2));
    const selfRepairRate =
      params.hintsTotal && params.hintsTotal > 0
        ? Number((((params.hintsResolved ?? 0) / params.hintsTotal) * 100).toFixed(1))
        : null;

    // Guiraud's Index (Root-TTR) over content words: unique / sqrt(total)
    const contentWords = tokens.filter((w) => !FUNCTION_WORDS.has(w) && w.length >= 3);
    const baseTokens = contentWords.length > 0 ? contentWords : tokens;
    const uniqueCount = new Set(baseTokens).size;
    const lexicalVarietyScore = Number((uniqueCount / Math.sqrt(baseTokens.length)).toFixed(2));

    return {
      wordCount,
      errorsPer100Words,
      selfRepairRate,
      lexicalVarietyScore,
    };
  }
}

export class VocabUsageMatcher {
  private static buildWordPattern(word: string): RegExp {
    const clean = word.trim().toLowerCase();
    if (clean.includes(' ')) {
      const parts = clean.split(/\s+/).map((p, idx) => {
        if (idx === 0) return VocabUsageMatcher.inflectionSource(p);
        return escapeRegExp(p);
      });
      return new RegExp(`\\b${parts.join('\\s+')}\\b`, 'i');
    }
    return new RegExp(`\\b${VocabUsageMatcher.inflectionSource(clean)}\\b`, 'i');
  }

  private static inflectionSource(single: string): string {
    const esc = escapeRegExp(single);
    if (single.length <= 2) return esc;
    if (single.endsWith('y') && !/[aeiou]y$/.test(single)) {
      const stem = escapeRegExp(single.slice(0, -1));
      return `(?:${esc}|${stem}(?:ies|ied|ying)|${esc}(?:s|ing)?)`;
    }
    if (single.endsWith('e')) {
      const stem = escapeRegExp(single.slice(0, -1));
      return `(?:${esc}(?:s|d)?|${stem}ing)`;
    }
    const lastChar = single[single.length - 1];
    const doubled =
      single.length <= 6 && /[aeiou][bcdfgklmnprstvz]$/.test(single)
        ? `|${esc}${escapeRegExp(lastChar)}(?:ed|ing)`
        : '';
    return `(?:${esc}(?:s|es|ed|d|ing)?${doubled})`;
  }

  /**
   * Matches target words/chunks using word boundaries, common inflections, and irregular verb forms.
   */
  public static findUsedTargetWords(
    text: string,
    candidates: Array<{ word: string; irregularForms?: IrregularVerbForms | null }>,
  ): string[] {
    const normalizedText = text.replace(/[’]/g, "'");
    const matched = new Set<string>();

    for (const candidate of candidates) {
      const clean = candidate.word.trim();
      if (!clean) continue;

      if (VocabUsageMatcher.buildWordPattern(clean).test(normalizedText)) {
        matched.add(clean);
        continue;
      }

      if (candidate.irregularForms) {
        const forms = [candidate.irregularForms.past, candidate.irregularForms.participle]
          .map((f) => f?.trim())
          .filter((f): f is string => Boolean(f));
        if (forms.some((f) => new RegExp(`\\b${escapeRegExp(f)}\\b`, 'i').test(normalizedText))) {
          matched.add(clean);
        }
      }
    }

    return Array.from(matched);
  }
}

export class BreathGroupSplitter {
  private static readonly CLAUSE_MARKERS =
    /\b(because|although|however|while|when|since|unless|which|that|so|but|and)\b/i;

  /**
   * Splits English sentences into natural short phrases for A/B rhythm imitation.
   */
  public static split(text: string): string[] {
    const sentences = text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const groups: string[] = [];

    for (const sentence of sentences) {
      const words = sentence.split(/\s+/);
      if (words.length <= 7) {
        groups.push(sentence);
        continue;
      }

      const commaParts = sentence
        .split(/(?<=[,;:])\s+/)
        .map((p) => p.trim())
        .filter(Boolean);

      for (const part of commaParts) {
        const partWords = part.split(/\s+/);
        if (partWords.length <= 8) {
          groups.push(part);
          continue;
        }

        let current: string[] = [];
        for (let i = 0; i < partWords.length; i++) {
          const w = partWords[i];
          if (current.length >= 4 && BreathGroupSplitter.CLAUSE_MARKERS.test(w)) {
            groups.push(current.join(' '));
            current = [w];
          } else {
            current.push(w);
          }
        }
        if (current.length > 0) {
          groups.push(current.join(' '));
        }
      }
    }

    return groups.filter(Boolean);
  }
}
