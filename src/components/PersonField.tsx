import { useId, type ReactElement } from 'react';
import { Person } from '../types';

interface PersonFieldProps {
  value: string;
  placeholder: string;
  people: Person[];
  onChange: (value: string) => void;
  /** Return commits the typed name onto the roster. */
  onCommit: (value: string) => void;
  ariaLabel?: string;
}

/**
 * A free-text owner or beneficiary field. Roster names are suggestions.
 * Return adds a new name to the roster. Other typing stays as-is.
 */
export function PersonField({
  value,
  placeholder,
  people,
  onChange,
  onCommit,
  ariaLabel,
}: PersonFieldProps): ReactElement {
  const listId = useId();
  return (
    <>
      <input
        type="text"
        className="text-input"
        list={people.length > 0 ? listId : undefined}
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        onKeyUp={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          onCommit(e.currentTarget.value);
        }}
      />
      {people.length > 0 && (
        <datalist id={listId}>
          {people.map((person) => (
            <option key={person.id} value={person.label} />
          ))}
        </datalist>
      )}
    </>
  );
}
