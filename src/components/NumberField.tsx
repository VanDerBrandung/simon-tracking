import { useEffect, useRef, useState } from 'preact/hooks';

type Base = {
  id?: string;
  class?: string;
  'aria-label'?: string;
  placeholder?: string;
  format: (n: number) => string;
  parse: (s: string) => number | null;
};

/** Required: an emptied field reverts to the last value. Optional: an emptied field means "no value" (null). */
type Props = Base &
  (
    | { optional?: false; value: number; onCommit: (n: number) => void }
    | { optional: true; value: number | null; onCommit: (n: number | null) => void }
  );

/**
 * Decimal input that keeps the raw text while the user types ("7,") and only
 * reformats on blur. Valid values are committed on every keystroke.
 */
export function NumberField(props: Props) {
  const { value, format, parse, optional, placeholder, class: className, id, 'aria-label': ariaLabel } = props;
  const onCommit = props.onCommit as (n: number | null) => void;
  const show = (v: number | null) => (v === null ? '' : format(v));
  const [text, setText] = useState(() => show(value));
  const [editing, setEditing] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const valueAtFocus = useRef(value);

  useEffect(() => {
    if (!editing) {
      setText(show(value));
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
      placeholder={placeholder}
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
        if (optional && raw.trim() === '') {
          setInvalid(false);
          onCommit(null);
          return;
        }
        const parsed = parse(raw);
        setInvalid(parsed === null && raw.trim() !== '');
        if (parsed !== null) onCommit(parsed);
      }}
      onBlur={(e) => {
        let final = value;
        // An emptied field would otherwise leave the last keystroke's value ("25" -> "2" -> "") behind.
        if (!optional && e.currentTarget.value.trim() === '' && value !== valueAtFocus.current) {
          final = valueAtFocus.current;
          onCommit(final);
        }
        setEditing(false);
        setText(show(final));
        setInvalid(false);
      }}
    />
  );
}
