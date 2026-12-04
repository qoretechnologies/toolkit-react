// Copyright 2026 Qore Technologies, s.r.o.

/** The names the logo is read by. A host that translates its interface passes its own. */
export interface IReqraftQorusLogoLabels {
  /** The Qorus.Cloud lockup's name, and its symbol's. */
  cloud: string;
  /** The Qorus wordmark's name, and its symbol's. */
  qorus: string;
}

/** The English names: what a host gets for any it does not give (`setReqraftLabels`, `qorusLogo`). */
export const DEFAULT_QORUS_LOGO_LABELS: IReqraftQorusLogoLabels = {
  cloud: 'Qorus.Cloud',
  qorus: 'Qorus',
};
