import type { WritingTopicFormat } from '@/core/types/writing';

export interface WritingFormatConfig {
  id: WritingTopicFormat;
  label: string;
  placeholder: string;
  promptsEs: string[];
}

export const WRITING_FORMATS: WritingFormatConfig[] = [
  {
    id: 'EXTERNAL_REACTION',
    label: 'Serie / libro / video',
    placeholder: 'Opcional: título de la serie, capítulo, libro, podcast o video...',
    promptsEs: [
      'Resume qué pasó en el último capítulo, película o video que viste y di si lo recomendarías.',
      'Explica la idea principal de un libro, artículo o podcast reciente y qué te sorprendió.',
      'Describe un personaje o escena que te llamó la atención y cuenta qué opinas.',
      'Cuenta qué aprendiste de un video o lectura reciente y cómo lo aplicarías en tu vida.',
      'Compara lo que esperabas de esa historia o contenido con lo que realmente pasó.',
    ],
  },
  {
    id: 'OPINION_STORY',
    label: 'Opinión o anécdota',
    placeholder: 'Opcional: resume el tema o situación en una línea...',
    promptsEs: [
      'Cuenta un hábito pequeño que mejoró tu rutina diaria hace poco.',
      'Explica un problema que resolviste en tu trabajo o estudios y qué aprendiste.',
      'Compara dos formas en las que te gusta pasar el fin de semana y cuál prefieres.',
      'Habla de un consejo útil que recibiste alguna vez y por qué todavía lo recuerdas.',
      'Describe una decisión difícil que tomaste y si la repetirías hoy.',
    ],
  },
  {
    id: 'REAL_MESSAGE',
    label: 'Mensaje real',
    placeholder: 'Opcional: a quién escribes y cuál es el contexto...',
    promptsEs: [
      'Escribe un mensaje corto a un amigo recomendándole un lugar, película o restaurante.',
      'Responde a un compañero explicando cómo va un proyecto y cuál es el siguiente paso.',
      'Envía un mensaje casual cancelando un plan y proponiendo otro día.',
      'Agradece a alguien por una ayuda o recomendación reciente en tono cercano.',
      'Pide una recomendación de serie, libro o curso contando brevemente qué te gusta.',
    ],
  },
  {
    id: 'FREE',
    label: 'Tema libre',
    placeholder: 'Opcional: anota un título o contexto breve...',
    promptsEs: ['Escribe libremente sobre cualquier idea, pensamiento o experiencia de hoy.'],
  },
];

export const WRITING_FORMAT_MAP: Record<WritingTopicFormat, WritingFormatConfig> =
  WRITING_FORMATS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<WritingTopicFormat, WritingFormatConfig>,
  );

const LAST_PROMPT_INDEX_KEY = 'ela_writing_last_prompt_idx';

export function isValidTopicFormat(value: unknown): value is WritingTopicFormat {
  return (
    value === 'EXTERNAL_REACTION' ||
    value === 'OPINION_STORY' ||
    value === 'REAL_MESSAGE' ||
    value === 'FREE'
  );
}

/**
 * Rotates through the format's prompt list so each new session feels fresh
 * instead of always landing on index 0.
 */
export function getNextPromptIndex(format: WritingTopicFormat, current?: number): number {
  const prompts = WRITING_FORMAT_MAP[format].promptsEs;
  if (prompts.length <= 1) return 0;

  if (typeof current === 'number') {
    return (current + 1) % prompts.length;
  }

  try {
    const raw = localStorage.getItem(LAST_PROMPT_INDEX_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<Record<WritingTopicFormat, number>>) : {};
    const prev = typeof parsed[format] === 'number' ? parsed[format]! : -1;
    const next = (prev + 1) % prompts.length;
    parsed[format] = next;
    localStorage.setItem(LAST_PROMPT_INDEX_KEY, JSON.stringify(parsed));
    return next;
  } catch {
    return Math.floor(Math.random() * prompts.length);
  }
}

export function buildPromptTitle(
  format: WritingTopicFormat,
  promptIndex: number,
  contextNote: string,
): string {
  const trimmedNote = contextNote.trim();
  const guide = WRITING_FORMAT_MAP[format].promptsEs[promptIndex] ?? WRITING_FORMAT_MAP[format].promptsEs[0];
  if (!trimmedNote) return guide;
  return `${trimmedNote} — ${guide}`;
}
