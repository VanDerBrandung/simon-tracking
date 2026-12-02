// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest';
import { saveBackup } from './backupFile';
import { emptyData } from '../domain/actions';
import { getLastBackup } from '../storage/backupMeta';
import * as share from './share';

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

test('a cancelled share returns false and stamps nothing', async () => {
  vi.spyOn(share, 'shareOrDownload').mockResolvedValue('cancelled');
  await expect(saveBackup(emptyData())).resolves.toBe(false);
  expect(getLastBackup()).toBeNull();
});

test('a shared backup returns true and stamps the time', async () => {
  vi.spyOn(share, 'shareOrDownload').mockResolvedValue('shared');
  const now = new Date('2026-12-02T10:00:00.000Z');
  await expect(saveBackup(emptyData(), now)).resolves.toBe(true);
  expect(getLastBackup()).toBe(now.toISOString());
});
