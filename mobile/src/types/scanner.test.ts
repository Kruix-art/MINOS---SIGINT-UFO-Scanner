import assert from 'node:assert/strict';
import test from 'node:test';

import { DEFAULT_SCANNER_SETTINGS } from '@/types/scanner';

test('handheld scanning starts with haptics disabled', () => {
  assert.equal(DEFAULT_SCANNER_SETTINGS.hapticsEnabled, false);
});
