// Copyright 2026 Qore Technologies, s.r.o.
// Storage writes reach the server in order, so a value written stays written (#176).
//
// Every write sends the whole storage blob to `PUT users/_current_/`, and the server keeps the
// blob of the request it finishes last. When each write was its own request, writes made close
// together ran at the same time, and the server could finish an older blob after a newer one:
// the page showed the value, and the next load had lost it. So the writes of one tick go out as
// one request, only one storage request is in flight at a time, and the request sent once it
// answers carries the latest blob.
import { act, render, waitFor } from '@testing-library/react';
import { useContext } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IReqraftStorageContext, ReqraftStorageContext } from '../src/contexts/StorageContext';
import { ReqraftProvider } from '../src/providers/ReqraftProvider';
import { currentUserStore } from '../src/stores/currentUser/currentUser';

const user = {
  provider: 'qorus',
  username: 'operator',
  name: 'Operator',
  has_default: true,
  roles: [],
  permissions: [],
  workflows: [],
  services: [],
  jobs: [],
  mappers: [],
  vmaps: [],
  groups: [],
  fsms: [],
  storage: { theme: 'dark' },
};

interface IStoragePut {
  body: Record<string, unknown>;
  /** Answers the request; the server keeps what it was sent at that moment. */
  answer: (status?: number) => void;
  answered: boolean;
}

/** Every storage request the provider sent, in the order it sent them. */
let puts: IStoragePut[] = [];
/** Storage requests sent and not answered yet. */
let inFlight = 0;
let mostInFlight = 0;
/** What the server holds: the blob of the last request it answered, as a server that runs
 *  requests side by side does. */
let serverStorage: unknown;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** A server that answers the user at once and holds each storage request until the test answers it. */
const stubServer = () =>
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();

      if (method !== 'PUT') {
        return Promise.resolve(json(/users/.test(url) ? user : {}));
      }

      const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}');
      inFlight += 1;
      mostInFlight = Math.max(mostInFlight, inFlight);

      return new Promise<Response>((resolve) => {
        const put: IStoragePut = {
          body,
          answered: false,
          answer: (status = 200) => {
            put.answered = true;
            inFlight -= 1;
            if (status === 200 && 'storage' in body) {
              serverStorage = body.storage;
            }
            resolve(json({}, status));
          },
        };
        puts.push(put);
      });
    })
  );

let storage: IReqraftStorageContext;

/** Hands the test the storage context, the way a component reads it. */
const Capture = () => {
  storage = useContext(ReqraftStorageContext);
  return null;
};

const renderProvider = async () => {
  render(
    <ReqraftProvider appName='test' waitForStorage={false}>
      <Capture />
    </ReqraftProvider>
  );
  await waitFor(() => expect(currentUserStore.getState().currentUser?.storage).toEqual(user.storage));
};

const pending = () => puts.filter((put) => !put.answered);

/** Lets every timer and promise that is ready run, so a request that would be sent is sent. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

/** Answers what is in flight, newest first, until nothing is left: the order a busy server
 *  may finish requests in. */
const answerNewestFirst = async () => {
  while (pending().length) {
    for (const put of pending().reverse()) {
      await act(async () => put.answer());
    }
    await settle();
  }
};

beforeEach(() => {
  puts = [];
  inFlight = 0;
  mostInFlight = 0;
  serverStorage = undefined;
  currentUserStore.setState({ currentUser: undefined, error: undefined, errorData: undefined, loading: false });
  stubServer();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('storage writes made together', () => {
  it('go out as one request carrying every value', async () => {
    await renderProvider();

    act(() => {
      storage.updateStorage?.('onboarding', 'done', false);
      storage.updateStorage?.('hints', ['tour'], false);
      storage.updateStorage?.('prompted', true, false);
    });
    await settle();

    expect(puts.map((put) => put.body)).toEqual([
      { storage: { theme: 'dark', onboarding: 'done', hints: ['tour'], prompted: true } },
    ]);
  });
});

describe('a storage write made while one is in flight', () => {
  it('waits for it to answer and is then sent with the latest blob', async () => {
    await renderProvider();

    act(() => storage.updateStorage?.('onboarding', 'done', false));
    await settle();
    act(() => storage.updateStorage?.('hints', ['tour'], false));
    await settle();
    act(() => storage.updateStorage?.('prompted', true, false));
    await settle();

    // the first request is still out, so nothing else has been sent
    expect(puts).toHaveLength(1);

    await answerNewestFirst();

    expect(mostInFlight).toBe(1);
    expect(puts.map((put) => put.body)).toEqual([
      { storage: { theme: 'dark', onboarding: 'done' } },
      { storage: { theme: 'dark', onboarding: 'done', hints: ['tour'], prompted: true } },
    ]);
  });

  it('is what the server keeps, whatever order it finishes requests in', async () => {
    await renderProvider();

    act(() => storage.updateStorage?.('onboarding', 'done', false));
    await settle();
    act(() => storage.updateStorage?.('hints', ['tour'], false));
    await settle();
    act(() => storage.updateStorage?.('prompted', true, false));
    await settle();
    await answerNewestFirst();

    expect(serverStorage).toEqual(currentUserStore.getState().currentUser?.storage);
    expect(serverStorage).toEqual({ theme: 'dark', onboarding: 'done', hints: ['tour'], prompted: true });
  });

  it('is still sent when the request before it failed', async () => {
    await renderProvider();

    act(() => storage.updateStorage?.('onboarding', 'done', false));
    await settle();
    act(() => storage.updateStorage?.('prompted', true, false));
    await settle();

    await act(async () => pending()[0].answer(500));
    await settle();
    await answerNewestFirst();

    expect(puts).toHaveLength(2);
    expect(serverStorage).toEqual({ theme: 'dark', onboarding: 'done', prompted: true });
  });
});

describe('a removal between writes', () => {
  it('is sent in its place, one request at a time', async () => {
    await renderProvider();

    act(() => storage.updateStorage?.('onboarding', 'done', false));
    await settle();
    act(() => {
      storage.removeStorageValue('theme', false);
      storage.updateStorage?.('prompted', true, false);
    });
    await settle();
    await answerNewestFirst();

    expect(mostInFlight).toBe(1);
    expect(puts.map((put) => put.body)).toEqual([
      { storage: { theme: 'dark', onboarding: 'done' } },
      { storage_path: 'theme' },
      { storage: { theme: null, onboarding: 'done', prompted: true } },
    ]);
  });
});
