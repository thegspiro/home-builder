/**
 * Holiday decorating: videos with a tag of kind "holiday" (Christmas, Halloween, …).
 * Decorations mode in the 3D house shows only those, and is on by default during the
 * holiday season set on the server (HOLIDAY_SEASON, e.g. Nov 15 – Jan 5).
 */
import type { Catalog, HolidaySeason } from './types';

export const HOLIDAY_KIND = 'holiday';

function monthDay(date: Date): number {
  return (date.getMonth() + 1) * 100 + date.getDate();
}

function parseMonthDay(value: string): number {
  const [month, day] = value.split('-').map(Number);
  return (month ?? 0) * 100 + (day ?? 0);
}

/** True when `date` (in the viewer's own time zone) falls in the season, ends included. */
export function inHolidaySeason(season: HolidaySeason | null, date: Date): boolean {
  if (!season) return false;
  const today = monthDay(date);
  const start = parseMonthDay(season.start);
  const end = parseMonthDay(season.end);
  // A season such as Nov 15 – Jan 5 wraps past New Year.
  return start <= end ? today >= start && today <= end : today >= start || today <= end;
}

/** Decorations mode from the URL (?decor=on|off), else from the season. */
export function decorationsOn(
  fromUrl: string | null,
  season: HolidaySeason | null,
  date: Date,
): boolean {
  if (fromUrl === 'on') return true;
  if (fromUrl === 'off') return false;
  return inHolidaySeason(season, date);
}

type Tag = Catalog['tags'][number];

/** Holiday tags first (for their own chip group), then the rest, each in catalog order. */
export function splitHolidayTags(tags: Tag[]): { holiday: Tag[]; other: Tag[] } {
  return {
    holiday: tags.filter((t) => t.kind === HOLIDAY_KIND),
    other: tags.filter((t) => t.kind !== HOLIDAY_KIND),
  };
}
