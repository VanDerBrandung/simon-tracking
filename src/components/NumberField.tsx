import { useEffect, useRef, useState } from 'preact/hooks';

type Props = {
  id?: string;
  class?: string;
  'aria-label'?: string;
  value: number;
  format: (n: number) => string;
  parse: (s: string) => number | null;
  onCommit: (n: number) => void;
};

/**
 * Decimal input that keeps the raw text while the user types ("7,") and only
 * reformats on blur. Valid values are committed on every keystroke.
 */
export function NumberField({ value, format, parse, onCommit, class: className, id, 'aria-label': ariaLabel }: Props) {
  const [text, setText] = useState(() => format(value));
  const [editing, setEditing] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const valueAtFocus = useRef(value);

  useEffect(() => {
    if (!editing) {
      setText(format(value));
      setInvalid(false);
    }
  }, [value, editing, format]);

  return (
    <input
      id={id}
      aria-label={ariaLabel}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      class={`number-field${invalid ? ' is-invalid' : ''}${className ? ` ${className}` : ''}`}
      aria-invalid={invalid ? 'true' : 'false'}
      value={text}
      onFocus={(e) => {
        valueAtFocus.current = value;
        setEditing(true);
        e.currentTarget.select();
      }}
      onInput={(e) => {
        const raw = e.currentTarget.value;
        setEditing(true);
        setText(raw);
        const parsed = parse(raw);
        setInvalid(parsed === null && raw.trim() !== '');
        if (parsed !== null) onCommit(parsed);
      }}
      onBlur={(e) => {
        let final = value;
        // An emptied field would otherwise leave the last keystroke's value ("25" -> "2" -> "") behind.
        if (e.currentTarget.value.trim() === '' && value !== valueAtFocus.current) {
          final = valueAtFocus.current;
          onCommit(final);
        }
        setEditing(false);
        setText(format(final));
        setInvalid(false);
      }}
    />
  );
}
