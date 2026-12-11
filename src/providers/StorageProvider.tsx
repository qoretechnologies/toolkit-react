import { cloneDeep, get, set } from 'lodash';
import { ReactNode, useCallback, useMemo, useState } from 'react';
import { useEffectOnce, useLatest } from 'react-use';
import type { Get } from 'type-fest';
import { ReqraftStorageContext, TReqraftStorage } from '../contexts/StorageContext';
import { useFetch } from '../hooks/useFetch/useFetch';
import { useReqraftProperty } from '../hooks/useReqraftProperty';
import { TReqraftStorageValue } from '../hooks/useStorage/useStorage';
import { currentUserStore, ICurrentUser } from '../stores/currentUser/currentUser';
import { isQueryCancelled } from '../utils/fetch';
import { IReqraftProviderProps } from './ReqraftProvider';

/**
 * Apply a single path write onto the current storage blob, seeding a fresh object
 * when the user has no storage yet.
 *
 * `?? {}` is load-bearing: a user who has never written storage has
 * `storage === undefined | null`, and `set(cloneDeep(undefined), …)` returns
 * `undefined` (lodash won't set on a nullish target). Without the seed the FIRST
 * write for such a user — e.g. accepting the cookie-consent banner — persists an
 * empty body and silently drops the value, so the flag stays unset forever and
 * the banner never closes. Exported for testing.
 */
export const applyStorageWrite = (
  storage: TReqraftStorage | undefined,
  path: string,
  value: unknown
): TReqraftStorage => set(cloneDeep(storage) ?? {}, path, value);

/**
 * Whether the current user's storage may be persisted. The server answers
 * `storage_writable: false` for an identity whose storage is not its own to keep — a
 * staff member in an interactive support session reads a customer's workspace as the
 * workspace's reader principal, and a preference they flip must not land in that
 * principal's storage (qorus#693). A write for such a user is applied in memory only,
 * so the page behaves as it always does, and nothing is sent. A user the flag is
 * absent for is writable: that is every server from before the flag existed.
 */
export const storageIsWritable = (user?: Pick<ICurrentUser, 'storage_writable'>): boolean =>
  user?.storage_writable !== false;

/** One storage request: the whole blob, or the one path to remove. */
type TStorageRequest = { storage: TReqraftStorage } | { storage_path: string };

/**
 * Sends storage requests one at a time, in the order they were made (#176).
 *
 * A blob request carries the whole storage, and the server keeps the blob of the request it
 * finishes last. Requests sent side by side can finish in any order, so an older blob could
 * land after a newer one and drop a value the page already shows. So the requests of one tick
 * go out together (sending starts a microtask after the first one), only one is in flight,
 * and a blob request that finds another blob request still waiting takes its place: it is the
 * newer blob, made from the older one. A removal keeps its place between the blobs around it.
 *
 * A request that fails does not hold back the ones after it.
 */
const createStorageSender = (send: (request: TStorageRequest) => Promise<unknown>) => {
  const waiting: TStorageRequest[] = [];
  let sending = false;

  const sendWaiting = async () => {
    // let the rest of this tick's writes join the queue first
    await Promise.resolve();

    for (let request = waiting.shift(); request; request = waiting.shift()) {
      try {
        await send(request);
      } catch (error: unknown) {
        if (!isQueryCancelled(error)) {
          console.warn('Reqraft: a storage write could not be saved', error);
        }
      }
    }

    sending = false;
  };

  return (request: TStorageRequest) => {
    const last = waiting[waiting.length - 1];

    if (last && 'storage' in last && 'storage' in request) {
      waiting[waiting.length - 1] = request;
    } else {
      waiting.push(request);
    }

    if (!sending) {
      sending = true;
      void sendWaiting();
    }
  };
};

export interface IReqraftStorageProviderProps
  extends Pick<IReqraftProviderProps, 'waitForStorage'> {
  children: ReactNode;
}

export const ReqraftUserProvider = ({ children, waitForStorage }: IReqraftStorageProviderProps) => {
  const appName = useReqraftProperty('appName');
  const {
    currentUser,
    updateStorage: updateCurrentUserStorage,
    load: loadCurrentUser,
    loading,
  } = currentUserStore();

  useEffectOnce(() => {
    /* A user that cannot be loaded - no token (401), another origin the instance
       refuses (CORS), no such endpoint (404) - is a state the store keeps
       (`error`, `errorData`), and the page renders without one. The promise was
       dropped, so the failure was an unhandled rejection: Storybook marked a story
       wrapped in this provider as errored whenever it landed first.
       A request that was abandoned (the query cache was cleared while it was in
       flight - a story runner does it between stories) is not one of those: the
       server refused nothing, so there is nothing to warn about. */
    loadCurrentUser().catch((error: unknown) => {
      if (isQueryCancelled(error)) {
        return;
      }

      console.warn('Reqraft: the current user could not be loaded', error);
    });
  });

  const { load } = useFetch({
    url: 'users/_current_/',
    method: 'PUT',
    cache: false,
  });
  // One sender for the provider's life, so its queue survives re-renders; it sends through
  // the latest `load`.
  const latestLoad = useLatest(load);
  const [sendStorage] = useState(() =>
    createStorageSender((request) => latestLoad.current({ body: request }))
  );

  const getStorage = useCallback(
    function <T extends TReqraftStorageValue>(
      path: string,
      defaultValue: T,
      includeAppPrefix: boolean = true
    ): Get<TReqraftStorage, string> {
      const _path = includeAppPrefix ? `${appName}.${path}` : path;

      return get(currentUser?.storage, _path) ?? defaultValue;
    },
    [appName, currentUser?.storage]
  );

  const updateStorage = useCallback(
    function <T extends TReqraftStorageValue>(
      path: string,
      value: T,
      includeAppPrefix: boolean = true
    ) {
      const _path = includeAppPrefix ? `${appName}.${path}` : path;
      // Base the write on the LATEST storage read straight from the store, not
      // the blob captured in this callback's closure. A caller holding a stale
      // updater — e.g. an imperative store subscription created on mount, before
      // other keys had loaded — would otherwise persist an out-of-date blob and
      // wipe every key written to storage since its closure was captured.
      const latestStorage = currentUserStore.getState().currentUser?.storage;
      const updatedStorage = applyStorageWrite(latestStorage, _path, value);

      updateCurrentUserStorage(updatedStorage);

      // in memory only for a user whose storage is not theirs to keep
      if (storageIsWritable(currentUserStore.getState().currentUser)) {
        sendStorage({ storage: updatedStorage });
      }
    },
    [appName, sendStorage, updateCurrentUserStorage]
  );

  const removeStorageValue = useCallback(
    function (path: string, includeAppPrefix: boolean = true) {
      const _path = includeAppPrefix ? `${appName}.${path}` : path;

      // Same as `updateStorage`: mutate the LATEST blob (never a stale closure
      // copy), seeding a fresh object when there's no storage yet.
      const latestStorage = currentUserStore.getState().currentUser?.storage;
      const updatedStorage = applyStorageWrite(latestStorage, _path, null);

      updateCurrentUserStorage(updatedStorage);

      if (storageIsWritable(currentUserStore.getState().currentUser)) {
        sendStorage({ storage_path: _path });
      }
    },
    [appName, sendStorage, updateCurrentUserStorage]
  );

  const contextValue = useMemo(
    () => ({ storage: currentUser?.storage, getStorage, updateStorage, removeStorageValue }),
    [currentUser?.storage, getStorage, updateStorage, removeStorageValue]
  );

  if (loading && waitForStorage) {
    return null;
  }

  return (
    <ReqraftStorageContext.Provider value={contextValue}>{children}</ReqraftStorageContext.Provider>
  );
};
