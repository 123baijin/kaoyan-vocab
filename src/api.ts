import { localDb } from './local/db';
import { localEngine } from './local/engine';
import {
  configureMemfire,
  exportBackupJson,
  getSyncState,
  importBackupJson,
  initSyncListeners,
  refreshAuthSession,
  signInMemfire,
  signOutMemfire,
  signUpMemfire,
  subscribeRemoteMerged,
  subscribeSyncState,
  syncNow,
} from './local/sync';

export const pwaBoot = {
  init: async () => {
    await localDb.ensureInitialized();
    initSyncListeners();
    await refreshAuthSession();
  },
  configureMemfire,
  signUpMemfire,
  signInMemfire,
  signOutMemfire,
  syncNow,
  getSyncState,
  subscribeSyncState,
  subscribeRemoteMerged,
  exportBackupJson,
  importBackupJson,
};

export const api = localEngine;
