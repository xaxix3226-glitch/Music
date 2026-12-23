/**
 * Shared client-side network throttle and retry queue for iTunes & LRCLIB APIs.
 * Spaces outgoing requests to prevent rate limiting (429), honors Retry-After headers,
 * and retries transient 429/503 responses with exponential backoff.
 */

const MIN_SPACING_MS = 350;
let lastRequestAt = 0;
let tail: Promise<void> = Promise.resolve();

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function acquireSlot(signal?: AbortSignal): Promise<void> {
  const previous = tail;
  let release!: () => void;
  tail = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous.catch(() => {});
  try {
    const now = Date.now();
    const wait = Math.max(0, lastRequestAt + MIN_SPACING_MS - now);
    if (wait > 0) {
      await delay(wait, signal);
    }
    lastRequestAt = Date.now();
  } finally {
    release();
  }
}

export async function throttledFetch(
  input: string,
  init: RequestInit = {},
  maxRetries = 2
): Promise<Response> {
  let attempt = 0;
  while (true) {
    await acquireSlot(init.signal ?? undefined);
    const res = await fetch(input, init);
    if (res.status !== 429 && res.status !== 503) {
      return res;
    }
    if (attempt >= maxRetries) {
      return res;
    }
    const retryAfterHeader = res.headers.get('retry-after');
    let backoffMs = 800 * Math.pow(2, attempt);
    if (retryAfterHeader) {
      const secs = Number(retryAfterHeader);
      if (Number.isFinite(secs) && secs > 0) {
        backoffMs = Math.min(10_000, secs * 1000);
      }
    }
    attempt++;
    await delay(backoffMs, init.signal ?? undefined);
  }
}
