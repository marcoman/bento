import { Person } from '../types';

export interface PersonEntry {
  /** Spelling to store in the field. An existing roster name wins over the typing. */
  label: string;
  /** True when this name is not already on the roster. */
  add: boolean;
}

/**
 * Decide what Return does in an owner or beneficiary field.
 * Blank text does nothing. A case-insensitive match keeps the roster spelling.
 */
export function resolvePersonEntry(
  typed: string,
  people: readonly Person[]
): PersonEntry | null {
  const trimmed = typed.trim();
  if (!trimmed) return null;
  const existing = people.find(
    (person) => person.label.toLowerCase() === trimmed.toLowerCase()
  );
  if (existing) return { label: existing.label, add: false };
  return { label: trimmed, add: true };
}
