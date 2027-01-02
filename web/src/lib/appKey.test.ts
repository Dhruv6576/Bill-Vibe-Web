import { expect, test } from 'vitest';
import { deviceName } from './appKey';

test('names the device in plain words', () => {
  expect(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36')).toBe('Chrome on Windows');
  expect(deviceName('Mozilla/5.0 (Linux; Android 16; RMX5070) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36')).toBe('Chrome on Android');
  expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 20_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/20.0 Mobile Safari/604.1')).toBe('Safari on iPhone');
  expect(deviceName('')).toBe('Browser on unknown device');
});
