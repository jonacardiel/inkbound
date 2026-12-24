import AsyncStorage from '@react-native-async-storage/async-storage';

import { persistStorage, useSaveError } from '../storage';

test('a failed save is reported until that store saves again', async () => {
  const setItem = jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('QuotaExceededError'));
  await persistStorage!.setItem('characters', { state: {}, version: 1 });
  expect(useSaveError.getState().failed).toBe('characters');
  await persistStorage!.setItem('dice-settings', { state: {}, version: 1 });
  expect(useSaveError.getState().failed).toBe('characters');
  await persistStorage!.setItem('characters', { state: {}, version: 1 });
  expect(useSaveError.getState().failed).toBeUndefined();
  setItem.mockRestore();
});
