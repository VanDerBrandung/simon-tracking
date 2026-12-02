import { parseTime } from '../domain/time';

type Props = {
  id?: string;
  class?: string;
  'aria-label': string;
  /** "HH:MM", 24h. */
  value: string;
  onCommit: (v: string) => void;
};

/**
 * Native time input. While typing, only a valid, changed "HH:MM" is committed;
 * empty or invalid intermediate values are left alone so typing is not
 * interrupted. On blur an empty or invalid field reverts to `value`.
 * (No onChange: preact/compat maps it to the input event.)
 */
export function TimeField({ value, onCommit, id, class: className, 'aria-label': ariaLabel }: Props) {
  const valid = (v: string) => parseTime(v) !== null;

  return (
    <input
      id={id}
      type="time"
      aria-label={ariaLabel}
      class={`input time-field${className ? ` ${className}` : ''}`}
      value={value}
      onInput={(e) => {
        const v = e.currentTarget.value;
        if (valid(v) && v !== value) onCommit(v);
      }}
      onBlur={(e) => {
        if (!valid(e.currentTarget.value)) e.currentTarget.value = value;
      }}
    />
  );
}
