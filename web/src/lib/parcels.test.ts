import { expect, test } from 'vitest';
import { parcelProblem, setQty, splitEvenly } from './parcels';

test('splits evenly in whole pieces, several items at once', () => {
  expect(splitEvenly([100], 2)).toEqual([[{ line: 1, qty: 50 }], [{ line: 1, qty: 50 }]]);
  expect(splitEvenly([100, 5], 3)).toEqual([
    [{ line: 1, qty: 34 }, { line: 2, qty: 2 }],
    [{ line: 1, qty: 33 }, { line: 2, qty: 2 }],
    [{ line: 1, qty: 33 }, { line: 2, qty: 1 }],
  ]);
  expect(splitEvenly([1], 2)).toEqual([[{ line: 1, qty: 1 }], []]);
  expect(splitEvenly([2.5], 1)).toEqual([[{ line: 1, qty: 2.5 }]]);
});

test('every piece must be packed, and no parcel empty', () => {
  const two = splitEvenly([100], 2);
  expect(parcelProblem([100], two)).toBeNull();
  expect(parcelProblem([100], setQty(two, 1, 1, 40))).toBe('Item 1: parcels hold 90 of 100');
  expect(parcelProblem([1], splitEvenly([1], 2))).toBe('A parcel is empty');
  expect(parcelProblem([100], setQty(setQty(two, 0, 1, 100), 1, 1, 0))).toBe('A parcel is empty');
});
