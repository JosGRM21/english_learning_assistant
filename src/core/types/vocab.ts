import type { CefrLevel, SourceOrigin } from './profile';

export type PartOfSpeech =
  | 'NOUN'
  | 'VERB'
  | 'ADJECTIVE'
  | 'ADVERB'
  | 'PREPOSITION'
  | 'CONJUNCTION'
  | 'ARTICLE_DETERMINER'
  | 'PRONOUN'
  | 'INTERJECTION'
  | 'CHUNK';

export type MasteryStatus =
  | 'LEARNING'
  | 'RECEPTIVE_MASTERY'
  | 'PRODUCTIVE_MASTERY';

export interface IrregularVerbForms {
  base: string;
  past: string;
  participle: string;
}

export interface VocabItem {
  id: string;
  word: string;
  partOfSpeech: PartOfSpeech;
  definitionEn: string;
  translationEs: string;
  ipaGeneralAmerican: string;
  ipaReceivedPronunciation: string | null;
  cefrLevel: CefrLevel;
  masteryStatus: MasteryStatus;
  isIrregularVerb: boolean;
  irregularForms: IrregularVerbForms | null;
  isSeparablePhrasal: boolean | null;
  isFalseFriend: boolean;
  practicalNoteEs: string | null;
  collocations: string[];
  grammarPattern: string | null;
  personalMnemonic: string | null;
  sourceOrigin: SourceOrigin;
  createdAt: string;
}

export interface VocabContextExample {
  id: string;
  vocabId: string;
  sentenceEn: string;
  sentenceEs: string;
  clozeTarget: string;
  cefrLevel: CefrLevel;
  createdAt: string;
}

export interface VocabWithExamples extends VocabItem {
  examples: VocabContextExample[];
}

export const MASTERY_STATUS_LABELS: Record<MasteryStatus, string> = {
  LEARNING: 'Aprendiendo',
  RECEPTIVE_MASTERY: 'La reconozco',
  PRODUCTIVE_MASTERY: 'Ya la uso',
};
