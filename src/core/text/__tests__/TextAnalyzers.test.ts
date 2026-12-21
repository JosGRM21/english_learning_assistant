import { describe, expect, it } from 'vitest';
import {
  BreathGroupSplitter,
  TextComplexityAnalyzer,
  VocabUsageMatcher,
} from '../TextAnalyzers';

describe('TextAnalyzers', () => {
  it('returns selfRepairRate = null when hintsTotal is 0 (Quick mode)', () => {
    const quick = TextComplexityAnalyzer.analyze({
      text: 'Today I watched a great movie and learned some useful expressions.',
      errorsCount: 1,
      hintsTotal: 0,
      hintsResolved: 0,
    });
    expect(quick.selfRepairRate).toBeNull();
    expect(quick.wordCount).toBe(11);
    expect(quick.lexicalVarietyScore).toBeGreaterThan(0);

    const guided = TextComplexityAnalyzer.analyze({
      text: 'Today I watched a great movie and learned some useful expressions.',
      errorsCount: 1,
      hintsTotal: 4,
      hintsResolved: 3,
    });
    expect(guided.selfRepairRate).toBe(75);
  });

  it('matches inflections and irregular forms without substring false positives', () => {
    const matches = VocabUsageMatcher.findUsedTargetWords(
      'I started early and went to the store. She decided to figure out the puzzle.',
      [
        { word: 'art', irregularForms: null },
        { word: 'go', irregularForms: { base: 'go', past: 'went', participle: 'gone' } },
        { word: 'decide', irregularForms: null },
        { word: 'figure out', irregularForms: null },
        { word: 'in', irregularForms: null },
      ],
    );
    expect(matches).toEqual(['go', 'decide', 'figure out']);
  });

  it('splits long sentences into natural short phrases', () => {
    const groups = BreathGroupSplitter.split(
      'I wanted to finish early, because I had another meeting in the evening.',
    );
    expect(groups.length).toBeGreaterThanOrEqual(2);
  });
});
