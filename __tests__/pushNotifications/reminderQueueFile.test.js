import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import {
  readReminderQueueFile,
  writeReminderQueueFile
} from '../../src/pushNotifications/reminderQueueFile';

jest.unmock('../../src/pushNotifications/reminderQueueFile');
// Exercise the file protocol on disk, including iOS's remove-before-rename interruption point.
jest.mock('expo-file-system', () => ({
  Paths: {
    get document() {
      return mockDirectory;
    }
  },
  File: class {
    constructor(dir, name) {
      this.path = jest.requireActual('path').join(dir, name);
    }
    info() {
      return { exists: jest.requireActual('fs').existsSync(this.path) };
    }
    text() {
      return jest.requireActual('fs').promises.readFile(this.path, 'utf8');
    }
    create() {
      jest.requireActual('fs').writeFileSync(this.path, '');
    }
    write(contents) {
      jest.requireActual('fs').writeFileSync(this.path, contents);
    }
    move(destination) {
      return jest.requireActual('fs').promises.rename(this.path, destination.path);
    }
  }
}));

let mockDirectory;
beforeEach(() => {
  mockDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'reminder-queue-test-'));
});
afterEach(() => fs.rmSync(mockDirectory, { recursive: true, force: true }));

it('reopens the last completed snapshot and recovers a complete interrupted replacement', async () => {
  expect(await readReminderQueueFile()).toBeNull();
  await writeReminderQueueFile('{"version":1}');
  await writeReminderQueueFile('{"version":1,"entries":[]}');
  expect(await readReminderQueueFile()).toBe('{"version":1,"entries":[]}');
  const current = path.join(mockDirectory, 'local-reminders-v1.json');
  fs.renameSync(current, current + '.next');
  expect(await readReminderQueueFile()).toBe('{"version":1,"entries":[]}');
  expect(fs.existsSync(current)).toBe(true);
});

it('ignores an unfinished first write and keeps the committed file through a partial staging write', async () => {
  const pending = path.join(mockDirectory, 'local-reminders-v1.json.next');
  fs.writeFileSync(pending, '{');
  expect(await readReminderQueueFile()).toBeNull();
  await writeReminderQueueFile('{"version":1}');
  fs.writeFileSync(pending, '{');
  expect(await readReminderQueueFile()).toBe('{"version":1}');
});
