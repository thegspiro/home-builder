import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ConfigError,
  loadConfig,
  loadDatabaseConfig,
  parseAdminEmails,
  parseHolidaySeason,
} from '../../src/config.js';

const VALID_ENV = {
  CF_ACCESS_TEAM_DOMAIN: 'myteam.cloudflareaccess.com',
  CF_ACCESS_AUD: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6',
  PUBLIC_ORIGIN: 'https://videos.example.com',
  ADMIN_EMAILS: 'Owner@Example.com, second@example.com',
  DATABASE_HOST: 'db',
  DATABASE_NAME: 'homebuilder',
  DATABASE_USER: 'homebuilder',
  DATABASE_PASSWORD: 'secret',
};

describe('loadConfig', () => {
  it('parses a complete environment with defaults', () => {
    const config = loadConfig(VALID_ENV);
    expect(config.port).toBe(8080);
    expect(config.host).toBe('0.0.0.0');
    expect(config.logLevel).toBe('info');
    expect(config.publicOrigin).toBe('https://videos.example.com');
    expect([...config.adminEmails]).toEqual(['owner@example.com', 'second@example.com']);
    expect(config.access).toEqual({
      teamDomain: 'myteam.cloudflareaccess.com',
      audience: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6',
    });
    expect(config.database).toMatchObject({ host: 'db', port: 3306, connectionLimit: 10 });
    expect(config.holidaySeason).toEqual({ start: '11-15', end: '01-05' });
  });

  it.each([
    'CF_ACCESS_TEAM_DOMAIN',
    'CF_ACCESS_AUD',
    'PUBLIC_ORIGIN',
    'DATABASE_HOST',
    'DATABASE_NAME',
    'DATABASE_USER',
    'DATABASE_PASSWORD',
  ])('fails when %s is missing', (name) => {
    const env: Record<string, string | undefined> = { ...VALID_ENV, [name]: undefined };
    expect(() => loadConfig(env)).toThrow(
      new ConfigError(`Missing required environment variable ${name}`),
    );
  });

  it.each([
    ['CF_ACCESS_TEAM_DOMAIN', 'https://myteam.cloudflareaccess.com'],
    ['CF_ACCESS_TEAM_DOMAIN', 'myteam.example.com'],
    ['CF_ACCESS_AUD', 'short'],
    ['PUBLIC_ORIGIN', 'videos.example.com'],
    ['PUBLIC_ORIGIN', 'https://videos.example.com/app'],
    ['PUBLIC_ORIGIN', 'ftp://videos.example.com'],
    ['PORT', '0'],
    ['PORT', '80a'],
    ['DATABASE_PORT', '70000'],
    ['LOG_LEVEL', 'loud'],
    ['ADMIN_EMAILS', 'not-an-email'],
  ])('rejects invalid %s=%s', (name, value) => {
    expect(() => loadConfig({ ...VALID_ENV, [name]: value })).toThrow(ConfigError);
  });

  it('normalizes PUBLIC_ORIGIN with a trailing slash', () => {
    expect(
      loadConfig({ ...VALID_ENV, PUBLIC_ORIGIN: 'https://videos.example.com/' }).publicOrigin,
    ).toBe('https://videos.example.com');
  });

  it('loads database config without Access settings', () => {
    const { DATABASE_HOST, DATABASE_NAME, DATABASE_USER, DATABASE_PASSWORD } = VALID_ENV;
    expect(
      loadDatabaseConfig({ DATABASE_HOST, DATABASE_NAME, DATABASE_USER, DATABASE_PASSWORD }),
    ).toMatchObject({ host: 'db', database: 'homebuilder' });
  });
});

describe('HOLIDAY_SEASON', () => {
  it('defaults to Nov 15 – Jan 5 when unset or empty', () => {
    expect(parseHolidaySeason(undefined)).toEqual({ start: '11-15', end: '01-05' });
    expect(parseHolidaySeason('  ')).toEqual({ start: '11-15', end: '01-05' });
  });

  it('accepts any valid window, including one inside a single year', () => {
    expect(parseHolidaySeason('10-01/10-31')).toEqual({ start: '10-01', end: '10-31' });
    expect(parseHolidaySeason('12-01/02-29')).toEqual({ start: '12-01', end: '02-29' });
  });

  it('can be turned off', () => {
    expect(parseHolidaySeason('off')).toBeNull();
    expect(parseHolidaySeason('OFF')).toBeNull();
  });

  it.each([
    '11-15',
    '11-15/01-05/02-01',
    '13-01/01-05',
    '11-31/01-05',
    '02-30/03-01',
    '1-5/2-6',
    'soon',
  ])('rejects %s', (value) => {
    expect(() => parseHolidaySeason(value)).toThrow(ConfigError);
    expect(() => loadConfig({ ...VALID_ENV, HOLIDAY_SEASON: value })).toThrow(/HOLIDAY_SEASON/);
  });
});

describe('WEB_ROOT', () => {
  it('is optional', () => {
    expect(loadConfig(VALID_ENV).webRoot).toBeNull();
  });

  it('accepts an absolute directory containing index.html', () => {
    const dir = mkdtempSync(join(tmpdir(), 'web-'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html>');
    expect(loadConfig({ ...VALID_ENV, WEB_ROOT: dir }).webRoot).toBe(dir);
  });

  it('rejects relative paths and directories without pages', () => {
    expect(() => loadConfig({ ...VALID_ENV, WEB_ROOT: 'web/dist' })).toThrow(ConfigError);
    const empty = mkdtempSync(join(tmpdir(), 'web-'));
    expect(() => loadConfig({ ...VALID_ENV, WEB_ROOT: empty })).toThrow(/no index.html/);
  });
});

describe('parseAdminEmails', () => {
  it('ignores blanks and duplicates, lowercases', () => {
    expect([...parseAdminEmails(' A@x.io,, a@X.io ,b@x.io ')]).toEqual(['a@x.io', 'b@x.io']);
  });

  it('returns an empty set for an empty string', () => {
    expect(parseAdminEmails('').size).toBe(0);
  });
});
