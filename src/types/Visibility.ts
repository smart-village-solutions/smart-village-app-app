export type Visibility = {
  enabled?: boolean;
  dateStart?: string;
  dateEnd?: string;
  weekdays?: number[];
  timeStart?: string;
  timeEnd?: string;
  platforms?: ('ios' | 'android')[];
  authentication?: 'all' | 'loggedIn' | 'loggedOut';
  minAppVersion?: string;
};
