import AsyncStorage from '@react-native-async-storage/async-storage';

// thx to: https://stackoverflow.com/a/35629507/9956365
/** Stores a JSON-serializable value under the given AsyncStorage key. */
export const addToStore = async (key, value) =>
  await AsyncStorage.setItem(key, JSON.stringify(value));
/** Parses the stored JSON value. Returns `null` when the key is missing. */
export const readFromStore = async (key) => JSON.parse(await AsyncStorage.getItem(key));
/** Removes one entry from AsyncStorage. */
export const removeFromStore = async (key) => await AsyncStorage.removeItem(key);
/** Clears all keys from AsyncStorage. */
export const resetStore = async () => await AsyncStorage.clear();

/** Reads and writes app settings under their shared storage keys. */
export const storageHelper = {
  accessibilityUserSettings: () => readFromStore('accessibilityUserSettings'),
  setAccessibilityUserSettings: (settings) => addToStore('accessibilityUserSettings', settings),
  globalSettings: () => readFromStore('globalSettings'),
  setGlobalSettings: (globalSettings) => addToStore('globalSettings', globalSettings),
  locationSettings: () => readFromStore('locationSettings'),
  setLocationSettings: (settings) => addToStore('locationSettings', settings),
  matomoSettings: () => readFromStore('matomoSettings'),
  setMatomoSettings: (matomoSettings) => addToStore('matomoSettings', matomoSettings),
  listTypesSettings: () => readFromStore('listTypesSettings'),
  setListTypesSettings: (listTypesSettings) => addToStore('listTypesSettings', listTypesSettings),
  conversationSettings: () => readFromStore('conversationSettings'),
  setConversationSettings: (conversationSettings) =>
    addToStore('conversationSettings', conversationSettings),
  configurations: () => readFromStore('configurations'),
  setConfigurations: (configurations) => addToStore('configurations', configurations)
};

/** Logs AsyncStorage contents and can omit the persisted Apollo cache. */
export const logCurrentStorage = (withoutApollo = false) => {
  AsyncStorage.getAllKeys().then((keyArray) => {
    AsyncStorage.multiGet(keyArray).then((keyValArray) => {
      let myStorage = {};
      for (let keyVal of keyValArray) {
        if (withoutApollo && keyVal.includes('apollo-cache-persist')) {
          // ignore apollo data
        } else {
          myStorage[keyVal[0]] = keyVal[1];
        }
      }

      // this is intended to be logged if the method is called
      // eslint-disable-next-line no-console
      console.log('CURRENT STORAGE: ', myStorage);
    });
  });
};
