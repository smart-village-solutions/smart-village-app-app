import { createContext } from 'react';

import type { ProfileMember } from './types';

const defaultProfile = {
  currentUserData: null as ProfileMember | null,
  isError: false,
  isLoading: true,
  isLoggedIn: false,
  refresh: async () => {}
};

export const ProfileContext = createContext(defaultProfile);
