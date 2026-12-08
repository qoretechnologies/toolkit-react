import { CancelledError, QueryClient, isCancelledError } from '@tanstack/react-query';
import { ReqraftQueryClient } from '../providers/ReqraftProvider';

/**
 * What the server said with a 401, for `unauthorizedRedirect` to decide where to go.
 *
 * Not every 401 is an expired sign-in. Qorus names why in the body's `err`: an
 * interactive support session that has ended answers `SUPPORT-SESSION-ENDED`
 * (qorus#770), and the first request after a reload can be the one that says so,
 * before the app knows from anything else that it ran in such a session.
 */
export interface IReqraftUnauthorizedInfo {
  /** the response's JSON body (`{ err, desc }` from Qorus); absent when it was not JSON */
  errorBody?: Record<string, any>;
}

/** A request reqraft is about to send, as `requestGuard` sees it. */
export interface IReqraftRequest {
  /** the HTTP method */
  method: string;
  /** the path below `api/latest/`, without a leading slash; the whole url when `noApiPrefix` */
  url: string;
  /** the caller owns the whole url: another service, not this instance's API */
  noApiPrefix: boolean;
  /** the instance the request goes to */
  instance: string;
}

/** The answer a `requestGuard` gives in place of the server's; the request is not sent. */
export interface IReqraftRequestRefusal {
  /** an HTTP error status, as the server would answer (403, …) */
  status: number;
  /** the JSON body, as the server would send it (`{ err, desc, … }` from Qorus) */
  body: Record<string, any>;
}

export interface IReqraftFetchConfig {
  instance: string;
  instanceToken?: string;
  instanceRbacDisabled?: boolean;
  unauthorizedRedirect?: (
    location: Window['location'],
    unauthorized?: IReqraftUnauthorizedInfo
  ) => string;
  /**
   * Asked before every request `query` and `queryRaw` send (a `noApiPrefix` one included),
   * and so before every `useFetch`. A refusal answers the request locally, as the server
   * would, and nothing is sent: for a request the app knows the server refuses — an
   * interactive support session asks for nothing its read surface refuses (qorus#770) — so
   * the server is not asked only to say no, and the caller meets the same answer either way.
   *
   * Ticket attachments are asked too: their bytes go through `queryRaw`, as a `noApiPrefix`
   * request. Not asked for reqraft's sockets, or for tracking, which sends to a url the app
   * hands it: the app decides those where it opens or makes them.
   */
  requestGuard?: (request: IReqraftRequest) => IReqraftRequestRefusal | undefined;
}

export interface IReqraftFetchResponse<T> {
  data: T;
  ok: boolean;
  code?: number;
  /**
   * Set on every non-ok response: the HTTP reason phrase, or `HTTP <status>`
   * when there is none (always the case over HTTP/2).
   */
  error?: any;
  /**
   * The parsed error body on a non-ok response, when the server sent JSON.
   *
   * Qorus errors carry `{ err, desc }`; `error` above is only the HTTP reason
   * phrase, which is why a caller that wanted the sentence had to reach into
   * `data`. Consumers that need the code (`err`) or the message (`desc`) should
   * read this rather than re-parsing.
   */
  errorBody?: Record<string, any>;
  /**
   * The response text when the body was NOT valid JSON. A non-JSON error would
   * otherwise arrive as `{}` with only a reason phrase, discarding whatever the
   * server actually said.
   */
  rawText?: string;
  response: Response;
}

export const fetchConfig: IReqraftFetchConfig = {
  instance: window.location.origin + '/',
  instanceToken: '',
  unauthorizedRedirect: (location: Window['location']) => `/?next=${location.pathname}`,
};

const CACHE_EXPIRATION_TIME = 5 * 60 * 1000; // 5 minutes

export const setupFetch = ({
  instance,
  instanceToken,
  instanceRbacDisabled,
  unauthorizedRedirect,
  requestGuard,
}: IReqraftFetchConfig) => {
  fetchConfig.instance = instance;
  fetchConfig.instanceToken = instanceToken;
  fetchConfig.instanceRbacDisabled = instanceRbacDisabled;

  if (unauthorizedRedirect) {
    fetchConfig.unauthorizedRedirect = unauthorizedRedirect;
  }
  if (requestGuard) {
    fetchConfig.requestGuard = requestGuard;
  }
};

/**
 * The API path a caller asked for, without the leading slash the prefix already
 * carries.
 *
 * `doFetchData` builds `${instance}api/latest/${url}`, and that prefix ENDS in a
 * slash — so a caller writing `/dataprovider/arg_schemas/x` produced
 * `api/latest//dataprovider/arg_schemas/x`. Qorus serves it, which is how both
 * spellings survived side by side (`useArgSchema` writes one, `CompactRow` and
 * `AutoFormField` the other), but it is not harmless: the query cache is keyed
 * on the url, so `/x` and `x` were two cache entries and two requests for one
 * resource.
 *
 * Normalised here, once, rather than at each call site — the convention is
 * invisible from a caller's point of view and the next one would get it wrong
 * again. Only applied when the prefix is added: a caller that opts out of the
 * prefix owns its whole path, leading slash included.
 */
export const reqraftApiPath = (url: string, noApiPrefix: boolean = false): string =>
  noApiPrefix ? url : url.replace(/^\/+/, '');

/**
 * A cheap, stable, non-reversible marker for a bearer token.
 *
 * Two callers holding DIFFERENT tokens are two identities and must not share a
 * cached response, so the token has to take part in the cache key — but a raw
 * token in a key is a credential sitting in devtools' query inspector. djb2 is
 * enough to tell two tokens apart, which is all the key needs.
 */
const tokenMarker = (token?: string): string => {
  if (!token) {
    return '';
  }
  let hash = 5381;
  for (let index = 0; index < token.length; index++) {
    hash = ((hash << 5) + hash + token.charCodeAt(index)) | 0;
  }
  return `:t${(hash >>> 0).toString(36)}`;
};

/**
 * The one cache key for a request, used by every caller in every downstream
 * project so that one resource is one entry and one in-flight request.
 *
 * `instance` and the token take part because both change WHICH server and WHOSE
 * data answers: a call that overrides the instance, or that carries an explicit
 * token, is a different resource that happens to share a path.
 */
export const reqraftCacheKey = ({
  url,
  method = 'GET',
  body,
  noApiPrefix,
  instance,
  token,
}: Pick<IReqraftQueryConfig, 'url' | 'method' | 'body' | 'noApiPrefix' | 'instance' | 'token'>) =>
  `${reqraftApiPath(url, noApiPrefix)}:${method}:${JSON.stringify(body || {})}${
    instance && instance !== fetchConfig.instance ? `:@${instance}` : ''
  }${tokenMarker(token)}`;

/**
 * The URL `query()` requests for `url` on `instance` — the single definition.
 * Story mocks build their URLs with it too, so they cannot drift from what the
 * code actually dials.
 *
 * `noApiPrefix` means the caller owns the WHOLE url — an absolute address for
 * another service, which is the only thing reqraft itself uses it for
 * (`useExpressions` sets it exactly when `expressionsUrl` is `http(s)://…`).
 * Prepending the instance there built `https://instance:8011/https://other/…`.
 */
export const buildReqraftApiUrl = (instance: string, url: string, noApiPrefix = false): string =>
  noApiPrefix ? url : `${instance}api/latest/${reqraftApiPath(url)}`;

async function doFetchData(
  url: string,
  method = 'GET',
  body?: { [key: string]: any },
  noApiPrefix = false,
  instance = fetchConfig.instance,
  headers?: Record<string, string>,
  token?: string,
  signal?: AbortSignal
): Promise<Response> {
  // A request the app's guard refuses is answered here, as the server would answer it,
  // and never sent. Every request `query` and `queryRaw` send passes this point; what
  // does not is listed at `requestGuard`.
  const refusal = fetchConfig.requestGuard?.({
    method,
    url: reqraftApiPath(url, noApiPrefix),
    noApiPrefix,
    instance,
  });
  if (refusal) {
    return new Response(JSON.stringify(refusal.body), {
      status: refusal.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // We do not check for token because Qorus now handles auth automatically via cookies
  // token is only supplied in a dev environment
  const finalHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers ?? {}),
  };

  const finalToken =
    token ?? (fetchConfig.instanceRbacDisabled ? undefined : fetchConfig.instanceToken);

  if (finalToken && !finalHeaders['Authorization']) {
    finalHeaders['Authorization'] = `Bearer ${finalToken}`;
  }

  return fetch(buildReqraftApiUrl(instance, url, noApiPrefix), {
    method,
    headers: finalHeaders,
    body: JSON.stringify(body),
    credentials: 'include',
    signal,
  }).catch((error) => {
    return new Response(JSON.stringify({}), {
      status: 500,
      statusText: `Request failed ${error.message}`,
    });
  });
}

export interface IReqraftQueryConfig {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: Record<string | number, any>;
  cache?: boolean;
  queryClient?: QueryClient;
  /**
   * The `url` is a complete address and is used verbatim — neither the instance
   * nor `api/latest/` is prepended, and its leading slash is left alone. For
   * reaching a service that is not this Qorus instance.
   */
  noApiPrefix?: boolean;
  /** Override the global instance URL for this single call (e.g. to target a different port). */
  instance?: string;
  /** Extra request headers, merged over the default `Content-Type`. */
  headers?: Record<string, string>;
  /**
   * A bearer token for THIS call, instead of the configured instance token —
   * for a route that is authenticated as somebody other than the current app
   * session. Takes part in the cache key.
   */
  token?: string;
  /**
   * An explicit cache key, for a caller that must group or separate requests
   * differently from the default `path:method:body` identity.
   */
  cacheKey?: string;
  /**
   * How long a cached response counts as fresh, in ms. Defaults to 5 minutes
   * when `cache` is on. `Infinity` keeps it for the life of the page — what a
   * caller wants for a catalogue that cannot change without a server restart.
   */
  staleTime?: number;
  /**
   * Whether a 401 on this request should send the page to
   * `fetchConfig.unauthorizedRedirect`. Defaults to `true`.
   *
   * A 401 only means "this app's session expired" when the request actually
   * carried this app's credential. A call that targets another service, or that
   * hands over an explicit token, proves nothing about the session — signing the
   * user out because an unrelated credential was refused is wrong. Callers that
   * own their own auth policy (or that must never navigate, such as a test
   * runner or a Storybook preview) pass `false`.
   */
  redirectOnUnauthorized?: boolean;
  /**
   * Abandons the request when it aborts: the request is cancelled, and the call is answered as a
   * request that failed (`ok: false`). For a caller that must not wait on a server that does not
   * answer, such as `ReqraftWebSocket`'s server-status probe. A call that joins an identical
   * request already in flight shares that request, which this signal does not cancel.
   */
  signal?: AbortSignal;
}

/**
 * Reads a response body without consuming it, and says whether it was JSON.
 *
 * `data` stays `{}` for a body that is empty or not JSON, which is the contract
 * reqraft's consumers have always been given. The text is handed back separately
 * as `rawText` so an error that was not JSON still carries whatever the server
 * said, instead of being flattened to a bare reason phrase.
 */
const readBody = async (response: Response): Promise<{ data: any; rawText?: string }> => {
  const rawText = await response.clone().text();

  try {
    return { data: JSON.parse(rawText) };
  } catch (_error) {
    return { data: {}, rawText };
  }
};

/**
 * Leaves the page for `fetchConfig.unauthorizedRedirect`, telling it what the 401
 * said. `replace`, not an assignment: the page being left is dead, and a history
 * entry for it means Back lands on a view that can only 401 again.
 */
const redirectUnauthorized = (errorBody: Record<string, any> | undefined): void => {
  if (fetchConfig.unauthorizedRedirect) {
    window.location.replace(fetchConfig.unauthorizedRedirect(window.location, { errorBody }));
  }
};

/**
 * The single request mechanism.
 *
 * Every request in reqraft AND in the projects built on it goes through here,
 * so that one resource has one cache entry and one in-flight request no matter
 * which library, hook or component asked for it. A downstream project that
 * keeps its own fetch helper (qorus-ide's `fetchData` is the one this was
 * written for) should adapt onto this rather than hold a second cache: two
 * caches over one API cannot see each other's in-flight requests, so any
 * resource both libraries want is fetched twice by construction.
 */
/**
 * Put a resource the HOST already has into the cache `query` reads.
 *
 * The comment on `query` states the problem: two caches over one API cannot see
 * each other's in-flight requests, so any resource both libraries want is
 * fetched twice by construction. This is the seam that lets a host settle it
 * without either side giving up its own loader.
 *
 * The case it was written for: the Qorus IDE warm-starts
 * `/system/qorus-type-info` from `index.html`, before the bundle has even
 * parsed, because its whole boot gates on it — and then reqraft's own
 * `useQorusTypes` asked for it again on the first form's mount. Measured on the
 * live IDE at 419ms and 2777ms, the same URL, the same answer.
 *
 * Seeding is enough to stop the second request: `query` goes through
 * `fetchQuery` with a `staleTime`, and a fresh entry is returned without the
 * query function ever running. `useFetch` reads the same cache directly, so it
 * also skips its loading state and renders the answer on its first paint.
 *
 * Only for a resource the host has genuinely FETCHED. Seeding a guess would
 * make every consumer believe a request had succeeded.
 */
export const seedQueryCache = <T>({
  url,
  method = 'GET',
  body,
  noApiPrefix,
  instance,
  token,
  data,
  queryClient = ReqraftQueryClient,
}: Pick<
  IReqraftQueryConfig,
  'url' | 'method' | 'body' | 'noApiPrefix' | 'instance' | 'token' | 'queryClient'
> & { data: T }): void => {
  const key = reqraftCacheKey({ url, method, body, noApiPrefix, instance, token });

  queryClient.setQueryData([key], {
    data,
    rawText: undefined,
    ok: true,
    status: 200,
    statusText: 'OK',
    response: undefined,
  });
};

/**
 * Whether `query` rejected because its request was ABANDONED, not because it failed.
 *
 * `query` answers every request the server answered — a 401 or a 500 included —
 * with `{ ok: false }`, and rejects for almost nothing else. The one rejection a
 * page meets in normal use is react-query's `CancelledError`: the query was
 * removed from the cache while its request was in flight (`clear()`,
 * `removeQueries()`; a story runner clears it between stories), so nobody will
 * hear the answer. That is not a resource that could not be loaded: the server
 * refused nothing, and the component that asked is usually already unmounted.
 * react-query itself neither logs a cancel nor, for a removal (`silent`), puts the
 * query into its error state; a caller should not do either.
 */
export const isQueryCancelled = (error: unknown): error is CancelledError =>
  isCancelledError(error);

/**
 * How long `query` counts a cached answer as fresh, in ms: none for a write or a call
 * with `cache: false`, the caller's `staleTime`, or five minutes.
 */
export const queryStaleTime = ({
  method = 'GET',
  cache = true,
  staleTime,
}: Pick<IReqraftQueryConfig, 'method' | 'cache' | 'staleTime'>): number =>
  method === 'DELETE' || method === 'POST' || !cache ? 0 : (staleTime ?? CACHE_EXPIRATION_TIME);

/**
 * Whether the cache holds a successful answer under `key` that `query` would hand back
 * WITHOUT a request: one that is not stale within `staleTime` (see `queryStaleTime`).
 *
 * A caller that only wants the answer can skip asking for it - board f61:
 * `useFetch` asked the `FetchContext` on mount for a resource it had already rendered
 * from this cache, and with no reqraft provider above it that request was a throw.
 */
export const hasFreshAnswer = (
  queryClient: QueryClient,
  key: string,
  staleTime: number
): boolean => {
  const entry = queryClient.getQueryCache().find([key]);
  const answer = entry?.state.data as { ok?: boolean; data?: unknown } | undefined;

  return (
    !!entry &&
    !!answer &&
    answer.ok !== false &&
    answer.data !== undefined &&
    !entry.isStaleByTime(staleTime)
  );
};

export async function query<T>({
  url,
  method = 'GET',
  body,
  cache = true,
  queryClient = ReqraftQueryClient,
  noApiPrefix = false,
  instance,
  headers,
  token,
  cacheKey,
  staleTime,
  redirectOnUnauthorized = true,
  signal,
}: IReqraftQueryConfig): Promise<IReqraftFetchResponse<T>> {
  const key = cacheKey ?? reqraftCacheKey({ url, method, body, noApiPrefix, instance, token });

  const requestData = await queryClient.fetchQuery({
    queryKey: [key],
    queryFn: async () => {
      const response = await doFetchData(
        url,
        method,
        body,
        noApiPrefix,
        instance,
        headers,
        token,
        signal
      );

      const { data, rawText } = await readBody(response);

      if (response.status === 401 && redirectOnUnauthorized) {
        redirectUnauthorized(rawText === undefined ? data : undefined);
      }

      return {
        data,
        rawText,
        ok: response.ok,
        status: response.status,
        statusText: response.statusText,
        response,
      };
    },
    staleTime: queryStaleTime({ method, cache, staleTime }),
  });

  if (!requestData.ok) {
    queryClient.invalidateQueries({ queryKey: [key] });

    return {
      data: requestData.data,
      ok: false,
      code: requestData.status,
      // Never empty: HTTP/2 has no reason phrase, so `statusText` is always ''
      // there, and an empty `error` reads as "no error" to every caller that
      // tests it for truthiness - `useFetch` consumers then saw a failed request
      // as one still loading, forever (a 403 left a dashboard panel on its
      // skeleton).
      error: requestData.statusText || `HTTP ${requestData.status}`,
      // Only when the body really was JSON: `data` is `{}` for a non-JSON body,
      // and an empty object masquerading as a parsed error tells a caller
      // nothing while looking like it did.
      errorBody: requestData.rawText === undefined ? requestData.data : undefined,
      rawText: requestData.rawText,
      response: requestData.response,
    };
  }

  return {
    data: requestData.data,
    ok: true,
    code: requestData.status,
    rawText: requestData.rawText,
    response: requestData.response,
  };
}

export interface IReqraftRawResponse {
  ok: boolean;
  code?: number;
  error?: string;
  /** The response bytes. Undefined on a non-ok response. */
  blob?: Blob;
  /** The `Content-Type` the bytes were served with, without parameters. */
  mime?: string;
}

/**
 * Fetch a resource whose body is NOT JSON — a file, an export, a log.
 *
 * Shares `doFetchData` with `query`, which owns the API prefix, the bearer token
 * and `credentials: 'include'`. The point is that raw responses do not become a
 * second, drifting copy of that auth handling.
 *
 * Nothing is cached: these payloads are large and read once.
 *
 * @param accept the `Accept` header. Endpoints that negotiate on the file's own
 *   MIME type answer **406** unless the caller accepts that type, and the caller
 *   usually cannot know it ahead of time, so this accepts anything by default.
 */
export async function queryRaw({
  url,
  method = 'GET',
  body,
  noApiPrefix = false,
  instance,
  headers,
  token,
  accept = '*/*',
  redirectOnUnauthorized = true,
  signal,
}: Omit<IReqraftQueryConfig, 'cache' | 'queryClient' | 'cacheKey' | 'staleTime'> & {
  accept?: string;
}): Promise<IReqraftRawResponse> {
  try {
    const response = await doFetchData(
      url,
      method,
      body,
      noApiPrefix,
      instance,
      {
        Accept: accept,
        ...(headers ?? {}),
      },
      token,
      signal
    );

    if (response.status === 401 && redirectOnUnauthorized) {
      const { data, rawText } = await readBody(response);
      redirectUnauthorized(rawText === undefined ? data : undefined);
    }

    if (!response.ok) {
      let error: string;
      try {
        // an error body is still JSON even when the success body is not
        error = (await response.json()).desc ?? response.statusText;
      } catch (_error) {
        error = response.statusText;
      }

      return { ok: false, code: response.status, error };
    }

    return {
      ok: true,
      code: response.status,
      blob: await response.blob(),
      mime: (response.headers.get('content-type') ?? '').split(';')[0].trim() || undefined,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
