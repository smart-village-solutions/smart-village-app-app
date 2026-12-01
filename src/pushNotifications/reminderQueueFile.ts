import { File, Paths } from 'expo-file-system';

const fileName = 'local-reminders-v1.json';

export const readReminderQueueFile = async () => {
  const file = new File(Paths.document, fileName);
  if (file.info().exists) return file.text();
  // On iOS an overwrite removes the destination immediately before the rename.
  const pending = new File(Paths.document, fileName + '.next');
  if (pending.info().exists) {
    const contents = await pending.text();
    try {
      JSON.parse(contents);
    } catch (error) {
      // An interrupted first-ever write has no committed data to recover.
      if (error instanceof SyntaxError) return null;
      throw error;
    }
    await pending.move(file);
    return contents;
  }
  return null;
};

export const writeReminderQueueFile = async (contents: string) => {
  const pending = new File(Paths.document, fileName + '.next');
  pending.create({ overwrite: true });
  pending.write(contents);
  await pending.move(new File(Paths.document, fileName), { overwrite: true });
};
