import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { BackHandler } from 'react-native';
import { createBack } from './back';

const send = jest.fn();
let exitApp: jest.Spied<typeof BackHandler.exitApp>;

beforeEach(() => {
  jest.useFakeTimers();
  send.mockClear();
  exitApp = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => {});
});

afterEach(() => {
  exitApp.mockRestore();
  jest.useRealTimers();
});

const press = (down: boolean) => ({ type: 'press', button: 'menu', down, back: true });

describe('Back on the player', () => {
  test('sends a press of Menu, down and up, that says it is Back', () => {
    createBack(send).press();
    expect(send.mock.calls).toEqual([[press(true)], [press(false)]]);
    expect(exitApp).not.toHaveBeenCalled();
  });

  test('leaves the app when the page says atHome', () => {
    const back = createBack(send);
    back.press();
    back.hear({ type: 'atHome' });
    expect(exitApp).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(5000);
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  test('stays when the page answers with something else', () => {
    const back = createBack(send);
    back.press();
    back.hear({ type: 'noise', name: 'menuDown', heard: true, felt: true });
    jest.advanceTimersByTime(5000);
    expect(exitApp).not.toHaveBeenCalled();
  });

  test('leaves on atHome that comes after another message of the page', () => {
    const back = createBack(send);
    back.press();
    back.hear({ type: 'noise', name: 'click', heard: true, felt: false });
    back.hear({ type: 'atHome' });
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  test('leaves the app when the page has not answered within a second', () => {
    createBack(send).press();
    jest.advanceTimersByTime(999);
    expect(exitApp).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  test('pressed again and again, a page that hangs gets one second from the first', () => {
    const back = createBack(send);
    back.press();
    jest.advanceTimersByTime(600);
    back.press();
    jest.advanceTimersByTime(400);
    expect(exitApp).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(5000);
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  test('after an answer, the next press has a second of its own', () => {
    const back = createBack(send);
    back.press();
    back.hear({ type: 'said', text: 'Music' });
    jest.advanceTimersByTime(600);
    back.press();
    jest.advanceTimersByTime(999);
    expect(exitApp).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  test('an atHome that comes too late does not leave a second time', () => {
    const back = createBack(send);
    back.press();
    jest.advanceTimersByTime(1000);
    back.hear({ type: 'atHome' });
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  test('atHome without a Back leaves nothing', () => {
    createBack(send).hear({ type: 'atHome' });
    expect(exitApp).not.toHaveBeenCalled();
  });

  test('once stopped, waits for no answer', () => {
    const back = createBack(send);
    back.press();
    back.stop();
    jest.advanceTimersByTime(5000);
    back.hear({ type: 'atHome' });
    expect(exitApp).not.toHaveBeenCalled();
  });
});
