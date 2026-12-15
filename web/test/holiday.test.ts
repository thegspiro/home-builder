import { describe, expect, it } from 'vitest';
import { decorationsOn, inHolidaySeason, splitHolidayTags } from '../src/lib/holiday';

const WINTER = { start: '11-15', end: '01-05' };
const day = (month: number, date: number) => new Date(2026, month - 1, date, 12);

describe('inHolidaySeason', () => {
  it('handles a season that wraps past New Year, ends included', () => {
    expect(inHolidaySeason(WINTER, day(11, 14))).toBe(false);
    expect(inHolidaySeason(WINTER, day(11, 15))).toBe(true);
    expect(inHolidaySeason(WINTER, day(12, 25))).toBe(true);
    expect(inHolidaySeason(WINTER, day(1, 1))).toBe(true);
    expect(inHolidaySeason(WINTER, day(1, 5))).toBe(true);
    expect(inHolidaySeason(WINTER, day(1, 6))).toBe(false);
    expect(inHolidaySeason(WINTER, day(7, 4))).toBe(false);
  });

  it('handles a season inside one year', () => {
    const october = { start: '10-01', end: '10-31' };
    expect(inHolidaySeason(october, day(9, 30))).toBe(false);
    expect(inHolidaySeason(october, day(10, 31))).toBe(true);
    expect(inHolidaySeason(october, day(11, 1))).toBe(false);
  });

  it('is never in season when the server turned it off', () => {
    expect(inHolidaySeason(null, day(12, 25))).toBe(false);
  });
});

describe('decorationsOn', () => {
  it('follows the URL first, then the season', () => {
    expect(decorationsOn('on', null, day(7, 4))).toBe(true);
    expect(decorationsOn('off', WINTER, day(12, 25))).toBe(false);
    expect(decorationsOn(null, WINTER, day(12, 25))).toBe(true);
    expect(decorationsOn(null, WINTER, day(7, 4))).toBe(false);
    expect(decorationsOn('maybe', WINTER, day(7, 4))).toBe(false);
  });
});

describe('splitHolidayTags', () => {
  it('separates holiday tags, keeping catalog order', () => {
    const tag = (id: number, kind: 'holiday' | 'task') => ({
      id,
      slug: `t${id}`,
      name: `T${id}`,
      kind,
      houseId: null,
    });
    const { holiday, other } = splitHolidayTags([
      tag(1, 'task'),
      tag(2, 'holiday'),
      tag(3, 'task'),
      tag(4, 'holiday'),
    ]);
    expect(holiday.map((t) => t.id)).toEqual([2, 4]);
    expect(other.map((t) => t.id)).toEqual([1, 3]);
  });
});
