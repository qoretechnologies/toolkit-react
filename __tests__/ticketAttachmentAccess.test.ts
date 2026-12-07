/**
 * Ticket attachment bytes go out the way every other reqraft request does (qorus#1796).
 *
 * The SaaS control plane reads a customer's session from its cookie. The helper used to
 * `fetch` the bytes itself with headers only, so a request to the plane from another site
 * carried no cookie and was answered 401; that 401 had no CORS headers, so the browser
 * could only report a network error. Downloads, previews and thumbnails all failed.
 *
 * These tests read the request `fetch` was actually given, for each of the helper's three
 * entry points, and what reaches the app's `onError` when the answer is not the bytes.
 */
import { afterEach, beforeEach, describe, expect, it, Mock, vi } from 'vitest';
import {
  createTicketAttachmentAccess,
  ITicketAttachmentAccess,
} from '../src/components/supportTicket/attachmentAccess';
import { fetchConfig, setupFetch } from '../src/utils/fetch';

const INSTANCE = 'https://instance.example:8011/';
const PLANE = 'https://saas.example/qorus-saas/support';
const ATTACHMENT_URL = `${PLANE}/tickets/T-1/attachments/A-1`;
const PNG_BYTES = [137, 80, 78, 71];

/** The error type an app passes, carrying the status (qorus-ide's `SupportApiError`). */
class AppApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

/** Wired as qorus-ide wires it: the SaaS plane, a Bearer header of its own, its own error. */
const customerAccess = () =>
  createTicketAttachmentAccess({
    attachmentUrl: (ticketId, attachmentId) =>
      `${PLANE}/tickets/${ticketId}/attachments/${attachmentId}`,
    headers: () => ({ Authorization: 'Bearer saas-token' }),
    onError: (message, status) => new AppApiError(message, status),
  });

/** Wired as admin-portal wires it: the staff API, a `Qorus-Token` header, no error factory. */
const staffAccess = () =>
  createTicketAttachmentAccess({
    attachmentUrl: (ticketId, attachmentId) =>
      `https://saas.example:17443/qorus-saas-admin/support/tickets/${ticketId}/attachments/${attachmentId}`,
    headers: () => ({ 'Qorus-Token': 'staff-token' }),
  });

const ENTRY_POINTS = [
  {
    name: 'fetchBlob',
    call: (access: ITicketAttachmentAccess) => access.fetchBlob('T-1', 'A-1'),
    failure: 'Could not load the attachment',
  },
  {
    name: 'fetchBlobUrl',
    call: (access: ITicketAttachmentAccess) => access.fetchBlobUrl('T-1', 'A-1'),
    failure: 'Could not load the attachment',
  },
  {
    name: 'download',
    call: (access: ITicketAttachmentAccess) => access.download('T-1', 'A-1', 'screenshot.png'),
    failure: 'Could not download the attachment',
  },
];

const pngResponse = () =>
  new Response(new Uint8Array(PNG_BYTES), {
    status: 200,
    headers: { 'Content-Type': 'image/png' },
  });

const jsonResponse = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: Mock<(url: string, init?: RequestInit) => Promise<Response>>;
let saved: { href: string; download: string }[];
let replace: Mock<(url: string) => void>;

/** The one request `fetch` was given, as the browser would have been asked to send it. */
const sentRequest = () => {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init = {}] = fetchMock.mock.calls[0];
  return { url, init, headers: init.headers as Record<string, string> };
};

beforeEach(() => {
  // the app's own session token is set, as in a build that has one: it must stay off this request
  setupFetch({ instance: INSTANCE, instanceToken: 'instance-token' });
  fetchMock = vi.fn(async () => pngResponse());
  vi.stubGlobal('fetch', fetchMock);
  // a redirect on 401 would leave the page through here
  replace = vi.fn();
  vi.stubGlobal('location', { pathname: '/ide', search: '', replace });
  URL.createObjectURL = vi.fn(() => 'blob:attachment');
  URL.revokeObjectURL = vi.fn();
  saved = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    saved.push({ href: this.href, download: this.download });
  });
});

afterEach(() => {
  fetchConfig.requestGuard = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(ENTRY_POINTS)('$name', ({ call, failure }) => {
  it("sends the browser's credentials and the app's own auth header", async () => {
    await call(customerAccess());

    const { url, init, headers } = sentRequest();
    expect(url).toBe(ATTACHMENT_URL);
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('include');
    // the app's header, not the instance token reqraft was set up with
    expect(headers.Authorization).toBe('Bearer saas-token');
    // the endpoint answers with the file's own type, whatever it is
    expect(headers.Accept).toBe('*/*');
  });

  it('adds no auth header of its own beside one the app names differently', async () => {
    await call(staffAccess());

    const { init, headers } = sentRequest();
    expect(init.credentials).toBe('include');
    expect(headers['Qorus-Token']).toBe('staff-token');
    expect(headers).not.toHaveProperty('Authorization');
  });

  it('hands a 401 to onError with its status, and the page stays where it is', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ err: 'AUTH-ERROR', desc: 'no token found' }, 401));

    const error = await call(customerAccess()).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AppApiError);
    expect(error).toMatchObject({ message: failure, status: 401 });
    expect(replace).not.toHaveBeenCalled();
    expect(saved).toEqual([]);
  });

  it('hands a network failure to onError, as a 500', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const error = await call(customerAccess()).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AppApiError);
    expect(error).toMatchObject({ message: failure, status: 500 });
  });

  it("asks the app's request guard, and hands its refusal to onError without sending", async () => {
    const guard = vi.fn(() => ({
      status: 403,
      body: { err: 'SUPPORT-SESSION-SCOPE', desc: 'Not in this support session' },
    }));
    setupFetch({ instance: INSTANCE, requestGuard: guard });

    const error = await call(customerAccess()).catch((e: unknown) => e);

    expect(guard).toHaveBeenCalledWith({
      method: 'GET',
      url: ATTACHMENT_URL,
      noApiPrefix: true,
      instance: INSTANCE,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(error).toBeInstanceOf(AppApiError);
    expect(error).toMatchObject({ message: failure, status: 403 });
  });
});

describe('what each entry point does with the bytes', () => {
  it('fetchBlob resolves with the bytes the server sent, and their type', async () => {
    const blob = await customerAccess().fetchBlob('T-1', 'A-1');

    expect(blob.type).toBe('image/png');
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual(PNG_BYTES);
  });

  it('fetchBlobUrl hands back an object URL of those bytes', async () => {
    const url = await customerAccess().fetchBlobUrl('T-1', 'A-1');

    expect(url).toBe('blob:attachment');
    const [blob] = vi.mocked(URL.createObjectURL).mock.calls[0] as [Blob];
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual(PNG_BYTES);
  });

  it('download saves the bytes under the filename, then lets go of the object URL', async () => {
    await customerAccess().download('T-1', 'A-1', 'screenshot.png');

    expect(saved).toEqual([{ href: 'blob:attachment', download: 'screenshot.png' }]);
    expect(document.querySelector('a[download]')).toBeNull();
    await vi.waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:attachment'));
  });

  it("throws a plain Error with the caller's own words when the app passes no onError", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ desc: 'no such attachment' }, 404));

    const error = await staffAccess()
      .fetchBlob('T-1', 'A-1', 'Could not open the file')
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({ message: 'Could not open the file' });
  });
});
