import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { requestNotificationPermissionsAsync } from 'expo-audio';
import { Platform } from 'react-native';
import { disk } from '../library/fakeFiles';
import { reportProblem } from '../report';
import { askToNotify } from './notify';

jest.mock('expo-file-system', () => jest.requireActual('../library/fakeFiles'));
jest.mock('expo-audio', () => ({ requestNotificationPermissionsAsync: jest.fn() }));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));

const request = jest.mocked(requestNotificationPermissionsAsync);
const answer = (granted: boolean) => ({ granted }) as never;

beforeEach(() => {
  jest.clearAllMocks();
  disk.reset();
  request.mockResolvedValue(answer(true));
  jest.replaceProperty(Platform, 'OS', 'android');
});

describe('asking to show the music’s controls', () => {
  test.each([true, false])(
    'on Android the question is put once, whatever the answer (granted: %s)',
    async (granted) => {
      request.mockResolvedValue(answer(granted));
      await askToNotify();
      await askToNotify();
      expect(request).toHaveBeenCalledTimes(1);
      expect(reportProblem).not.toHaveBeenCalled();
    },
  );

  test('iPhone needs no permission for it', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await askToNotify();
    expect(request).not.toHaveBeenCalled();
    expect(disk.steps).toEqual([]);
  });

  test('a question that could not be put is put again', async () => {
    request.mockRejectedValueOnce(new Error('no activity'));
    await expect(askToNotify()).rejects.toThrow('no activity');
    await askToNotify();
    expect(request).toHaveBeenCalledTimes(2);
  });

  test('that it was put but not written down is reported by a code', async () => {
    disk.before = (operation) => {
      if (operation !== 'read') throw new Error('No space left');
    };
    await askToNotify();
    expect(reportProblem).toHaveBeenCalledWith({ code: 'write-failed', format: 'other' });
  });
});
