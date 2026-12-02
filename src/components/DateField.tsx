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
 * Native date input. Only real dates are committed; an empty or invalid
 * value reverts the field to `value`.
 */
export function DateField({ value, onCommit, id, class: className, 'aria-label': ariaLabel }: Props) {
  const commitOrRevert = (el: HTMLInputElement) => {
    const v = el.value;
    if (!isIsoDate(v)) {
      el.value = value;
      return;
    }
    if (v !== value) onCommit(v);
  };

  return (
    <input
      id={id}
      type="date"
      aria-label={ariaLabel}
      class={`input date-field${className ? ` ${className}` : ''}`}
      value={value}
      onChange={(e) => commitOrRevert(e.currentTarget)}
      onBlur={(e) => commitOrRevert(e.currentTarget)}
    />
  );
}
