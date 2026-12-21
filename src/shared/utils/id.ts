/**
 * Generates a compact prefixed unique identifier for local entities and logs.
 */
export function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}
