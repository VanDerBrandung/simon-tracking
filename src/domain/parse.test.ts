import { describe, expect, test } from 'vitest';
import { parseDecimal } from './parse';

describe('parseDecimal', () => {
  test.each([
    ['7,5', 7.5],
    ['7.5', 7.5],
    [' 8 ', 8],
    ['', null],
    ['abc', null],
    ['-1', null],
  ])('parses %j as %j', (input, expected) => {
    expect(parseDecimal(input)).toBe(expected);
  });
});

