export const forEachSequential = <T>(items: Iterable<T>, run: (item: T) => Promise<void>) => {
  let pending = Promise.resolve();
  for (const item of items) pending = pending.then(() => run(item));
  return pending;
};
