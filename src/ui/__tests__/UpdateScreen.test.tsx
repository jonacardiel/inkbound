import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { APK_URL, RELEASES_PAGE, useUpdates } from '@/state/updates';

import { UpdateScreen } from '../UpdateScreen';

beforeEach(() => {
  useUpdates.setState({ notice: undefined, dismissedVersion: undefined });
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

test('shows nothing without an update', async () => {
  await render(<UpdateScreen />);
  expect(screen.queryByText('Update available')).toBeNull();
});

test('Android: version, notes, a download button and the written-out link', async () => {
  useUpdates.setState({ notice: { kind: 'apk', version: '1.4.0', current: '1.3.0', notes: 'Smaller download.' } });
  await render(<UpdateScreen />);
  expect(screen.getByText('Update available')).toBeTruthy();
  expect(screen.getByText('Inkbound 1.4.0 is out. You have 1.3.0.')).toBeTruthy();
  expect(screen.getByText('Smaller download.')).toBeTruthy();

  await fireEvent.press(screen.getByText('Download update'));
  expect(Linking.openURL).toHaveBeenCalledWith(APK_URL);

  await fireEvent.press(screen.getByText('github.com/jonacardiel/inkbound/releases/latest'));
  expect(Linking.openURL).toHaveBeenCalledWith(RELEASES_PAGE);

  await fireEvent.press(screen.getByText('Not now'));
  expect(useUpdates.getState()).toMatchObject({ notice: undefined, dismissedVersion: '1.4.0' });
});

test('web: Reload now applies the waiting version', async () => {
  const apply = jest.fn();
  useUpdates.setState({ notice: { kind: 'web', apply } });
  await render(<UpdateScreen />);
  await fireEvent.press(screen.getByText('Reload now'));
  expect(apply).toHaveBeenCalled();
});
