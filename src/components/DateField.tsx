import { isIsoDate } from '../domain/actions';

type Props = {
  id?: string;
  class?: string;
  'aria-label'?: string;
  /** "YYYY-MM-DD". */
  value: string;
  onCommit: (v: string) => void;
};

/**
 * Native date input. While typing, only a valid, changed date is committed;
 * empty or invalid intermediate values (e.g. year "0002") are left alone so
 * typing is not interrupted. On blur an empty or invalid field reverts to
 * `value`. (No onChange: preact/compat maps it to the input event.)
 */
export function DateField({ value, onCommit, id, class: className, 'aria-label': ariaLabel }: Props) {
  return (
    <input
      id={id}
      type="date"
      aria-label={ariaLabel}
      class={`input date-field${className ? ` ${className}` : ''}`}
      value={value}
      onInput={(e) => {
        const v = e.currentTarget.value;
        if (isIsoDate(v) && v !== value) onCommit(v);
      }}
      onBlur={(e) => {
        if (!isIsoDate(e.currentTarget.value)) e.currentTarget.value = value;
      }}
    />
  );
}
