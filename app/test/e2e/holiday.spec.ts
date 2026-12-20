/** Holiday decorations: decorations mode in the 3D house, and the Search quick-pick. */
import { expect, test, type Page } from '@playwright/test';
import type { Kysely } from 'kysely';
import type { Database } from '../../src/db/schema.js';
import type { HouseDetail } from '../../src/houses/service.js';
import {
  ADMIN,
  addVideo,
  api,
  BASE_URL,
  catalogId,
  resetContent,
  signIn,
  testDb,
  watchErrors,
} from './harness.js';

const OWNER = 'owner@example.com';

let db: Kysely<Database>;
let house: HouseDetail;

const panel = (page: Page) => page.getByRole('region', { name: 'Videos for the selected area' });
const menuItem = (page: Page, name: RegExp) =>
  page.getByRole('navigation', { name: 'Areas' }).getByRole('button', { name });

test.beforeAll(async () => {
  db = testDb();
  await resetContent(db);
  const created = await api<{ id: number }>(ADMIN, 'POST', '/api/houses', {
    name: 'Elm St',
    ownerEmail: OWNER,
  });
  house = await api<HouseDetail>(OWNER, 'GET', `/api/houses/${created.id}`);

  const lights = await addVideo(db, 'lllllllllll', 'Hanging Christmas lights on the roof');
  const gutters = await addVideo(db, 'uuuuuuuuuuu', 'Cleaning gutters');
  const pumpkins = await addVideo(db, 'ppppppppppp', 'Porch pumpkin display');
  const roof = await catalogId(db, 'area_types', 'roof-gutters');
  await db
    .insertInto('video_area_types')
    .values([
      { video_id: lights, area_type_id: roof },
      { video_id: gutters, area_type_id: roof },
      { video_id: pumpkins, area_type_id: await catalogId(db, 'area_types', 'deck-porch') },
    ])
    .execute();
  await db
    .insertInto('video_tags')
    .values([
      { video_id: lights, tag_id: await catalogId(db, 'tags', 'christmas') },
      { video_id: pumpkins, tag_id: await catalogId(db, 'tags', 'halloween') },
    ])
    .execute();
});

test.afterAll(async () => {
  await db?.destroy();
});

test('decorations mode shows only holiday videos for the same house', async ({ page, context }) => {
  const errors = watchErrors(page);
  await signIn(context, OWNER);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const roofId = house.areas.find((a) => a.areaTypeSlug === 'roof-gutters')!.id;
  await page.goto(`${BASE_URL}/model.html?house=${house.id}&select=area:${roofId}`);

  // Off by default here: the test server has no holiday season.
  const toggle = page.getByRole('button', { name: 'Holiday decorations' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(panel(page).getByRole('heading', { name: 'Cleaning gutters' })).toBeVisible();
  await expect(
    panel(page).getByRole('heading', { name: 'Hanging Christmas lights on the roof' }),
  ).toBeVisible();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(page).getByText('1 holiday video')).toBeVisible();
  await expect(
    panel(page).getByRole('heading', { name: 'Hanging Christmas lights on the roof' }),
  ).toBeVisible();
  await expect(panel(page).getByRole('heading', { name: 'Cleaning gutters' })).toHaveCount(0);
  expect(page.url()).toContain('decor=on');

  // "Open in Search" keeps the holiday filter for the same room.
  await panel(page).getByRole('link', { name: 'Open in Search' }).click();
  await expect(page.getByText('1 video found')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Hanging Christmas lights on the roof' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cleaning gutters' })).toHaveCount(0);
  await expect(
    page.getByRole('group', { name: 'Holidays' }).getByRole('button', { name: 'Any holiday' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.goBack();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  // Rooms show how many holiday videos they have.
  await expect(menuItem(page, /^Deck\/porch\s*1$/)).toBeVisible();
  await expect(menuItem(page, /^Kitchen\s*0$/)).toBeVisible();
  await menuItem(page, /^Kitchen/).click();
  await expect(panel(page).getByText('No holiday videos here yet.')).toBeVisible();

  // A link keeps the mode; switching it off brings everything back.
  await page.goto(`${BASE_URL}/model.html?house=${house.id}&select=area:${roofId}&decor=on`);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(panel(page).getByText('2 videos')).toBeVisible();
  expect(page.url()).toContain('decor=off');
  expect(errors).toEqual([]);
});

test('Search has an "Any holiday" quick-pick', async ({ page, context }) => {
  const errors = watchErrors(page);
  await signIn(context, OWNER);
  await page.goto(`${BASE_URL}/?house=${house.id}`);
  await expect(page.getByText('3 videos found')).toBeVisible();

  const holidays = page.getByRole('group', { name: 'Holidays' });
  await holidays.getByRole('button', { name: 'Any holiday' }).click();
  await expect(page.getByText('2 videos found')).toBeVisible();
  expect(page.url()).toContain('holiday=1');
  await holidays.getByRole('button', { name: 'Halloween' }).click();
  await expect(page.getByText('1 video found')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Porch pumpkin display' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('List can filter to any holiday', async ({ page, context }) => {
  const errors = watchErrors(page);
  await signIn(context, OWNER);
  await page.goto(`${BASE_URL}/list.html?house=${house.id}`);
  await expect(page.getByRole('button', { name: 'Cleaning gutters' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Tag' }).selectOption({ label: 'Any holiday' });
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('button', { name: 'Cleaning gutters' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Porch pumpkin display' })).toBeVisible();
  expect(errors).toEqual([]);
});
