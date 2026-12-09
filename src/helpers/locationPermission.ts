import { requestForegroundPermissionsAsync, type LocationPermissionResponse } from 'expo-location';
import { DeviceEventEmitter } from 'react-native';

export const LOCATION_PERMISSION_CHANGED_EVENT = 'locationPermissionChanged';

export const publishLocationPermission = (permission: LocationPermissionResponse) => {
  DeviceEventEmitter.emit(LOCATION_PERMISSION_CHANGED_EVENT, permission);
};

export const requestLocationPermission = async () => {
  const permission = await requestForegroundPermissionsAsync();
  publishLocationPermission(permission);
  return permission;
};
