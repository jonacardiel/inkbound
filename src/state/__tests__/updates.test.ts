import { Platform } from 'react-native';

import { checkForAppUpdate, isNewer, parseVersion, releaseNotes, useUpdates } from '../updates';

jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.3.0' }));

test('parses release tags', () => {
  expect(parseVersion('v1.2.0')).toEqual([1, 2, 0, 1]);
  expect(parseVersion('v1.2.0-2')).toEqual([1, 2, 0, 2]);
  expect(parseVersion('1.10.3')).toEqual([1, 10, 3, 1]);
  expect(parseVersion('nightly')).toBeUndefined();
});

test.each([
  ['v1.4.0', '1.3.0', true],
  ['v1.3.1', '1.3.0', true],
  ['v1.3.0-2', '1.3.0', true],
  ['v1.10.0', '1.9.0', true],
  ['v1.3.0', '1.3.0', false],
  ['v1.2.9', '1.3.0', false],
  ['garbage', '1.3.0', false],
])('isNewer(%s, %s) is %s', (tag, current, expected) => {
  expect(isNewer(tag, current)).toBe(expected);
});

test('release notes drop the install instructions and markdown bold', () => {
  expect(releaseNotes('Conditions now **affect** rolls.\n\n**Install:** download Inkbound.apk below.')).toBe('Conditions now affect rolls.');
  expect(releaseNotes(null)).toBe('');
});

describe('checking GitHub (Android)', () => {
  const release = (tag: string) =>
    jest.fn().mockResolvedValue({ ok: true, json: async () => ({ tag_name: tag, body: 'New stuff.\n\n**Install:** ...' }) });

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
    useUpdates.setState({ notice: undefined, dismissedVersion: undefined, lastCheck: undefined });
  });
  afterEach(() => jest.restoreAllMocks());

  test('a newer release shows the update screen with its notes', async () => {
    global.fetch = release('v1.4.0');
    expect(await checkForAppUpdate()).toBe('available');
    expect(useUpdates.getState().notice).toEqual({ kind: 'apk', version: '1.4.0', current: '1.3.0', notes: 'New stuff.' });
  });

  test('the same version shows nothing', async () => {
    global.fetch = release('v1.3.0');
    expect(await checkForAppUpdate()).toBe('up-to-date');
    expect(useUpdates.getState().notice).toBeUndefined();
  });

  test('"Not now" hides that version from automatic checks, but a manual check still shows it', async () => {
    global.fetch = release('v1.4.0');
    await checkForAppUpdate();
    useUpdates.getState().dismiss();
    expect(useUpdates.getState().dismissedVersion).toBe('1.4.0');
    useUpdates.setState({ lastCheck: undefined });
    await checkForAppUpdate();
    expect(useUpdates.getState().notice).toBeUndefined();
    await checkForAppUpdate({ manual: true });
    expect(useUpdates.getState().notice).toMatchObject({ version: '1.4.0' });
  });

  test('automatic checks run at most once a day', async () => {
    global.fetch = release('v1.4.0');
    useUpdates.setState({ lastCheck: Date.now() - 60_000 });
    await checkForAppUpdate();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('no connection is quiet', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
    expect(await checkForAppUpdate()).toBe('offline');
    expect(useUpdates.getState().notice).toBeUndefined();
  });

  test('web and iOS never ask GitHub', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    global.fetch = release('v9.0.0');
    expect(await checkForAppUpdate()).toBe('unsupported');
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
