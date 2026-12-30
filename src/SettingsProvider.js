import PropTypes from 'prop-types';
import React, { createContext, useState } from 'react';

import { createSettingsWriter } from './helpers/globalSettings';
import { storageHelper } from './helpers/storageHelper';

const missingProvider = async () => {
  throw new Error('Missing SettingsProvider');
};

export const initialContext = {
  globalSettings: {
    filter: {},
    hdvt: {},
    navigation: 'tab',
    sections: {},
    settings: {},
    waste: {},
    whistleblow: {},
    widgets: []
  },
  /** @type {ReturnType<typeof createSettingsWriter>['saveWasteSettings']} */
  saveWasteSettings: missingProvider,
  /** @type {ReturnType<typeof createSettingsWriter>['applyRemoteSettings']} */
  applyRemoteSettings: missingProvider,
  listTypesSettings: {},
  locationSettings: {},
  conversationSettings: {}
};

export const SettingsContext = createContext(initialContext);

export const SettingsProvider = ({
  initialGlobalSettings,
  initialListTypesSettings,
  initialLocationSettings,
  initialConversationSettings,
  children
}) => {
  const [globalSettings, setGlobalSettings] = useState(initialGlobalSettings);
  const [writer] = useState(() =>
    createSettingsWriter(initialGlobalSettings, storageHelper.setGlobalSettings, setGlobalSettings)
  );
  const [listTypesSettings, setListTypesSettings] = useState(initialListTypesSettings);
  const [locationSettings, setLocationSettings] = useState(initialLocationSettings);
  const [conversationSettings, setConversationSettings] = useState(initialConversationSettings);

  return (
    <SettingsContext.Provider
      value={{
        globalSettings,
        ...writer,
        listTypesSettings,
        setListTypesSettings,
        locationSettings,
        setLocationSettings,
        conversationSettings,
        setConversationSettings
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
};

SettingsProvider.propTypes = {
  initialGlobalSettings: PropTypes.object.isRequired,
  initialListTypesSettings: PropTypes.object.isRequired,
  initialLocationSettings: PropTypes.object.isRequired,
  initialConversationSettings: PropTypes.object.isRequired,
  children: PropTypes.object.isRequired
};
