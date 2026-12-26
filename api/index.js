let cachedHandlerPromise = null;

async function loadHandler() {
  if (!cachedHandlerPromise) {
    process.env.VERCEL = process.env.VERCEL || '1';
    cachedHandlerPromise = import('./_server.js').then((mod) => {
      const fn = mod?.default ?? mod?.app;
      if (typeof fn !== 'function') {
        throw new Error(
          `Server module loaded without a callable default/app export (keys: ${Object.keys(mod || {}).join(', ')})`
        );
      }
      return fn;
    });
  }
  return cachedHandlerPromise;
}

function sendJsonError(res, statusCode, payload) {
  if (res.headersSent || res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  let serverHandler;
  try {
    serverHandler = await loadHandler();
  } catch (err) {
    cachedHandlerPromise = null;
    console.error('API boot error:', err);
    sendJsonError(res, 500, {
      error: {
        code: 'API_BOOT_ERROR',
        name: err?.name ?? 'Error',
        message: err?.message ?? String(err),
        errorCode: err?.code ?? null,
        node: process.version,
        stack: typeof err?.stack === 'string' ? err.stack.split('\n').slice(0, 12) : null,
      },
    });
    return;
  }

  return new Promise((resolve) => {
    const done = () => resolve();
    res.once('finish', done);
    res.once('close', done);
    try {
      const result = serverHandler(req, res);
      if (result && typeof result.then === 'function') {
        result.catch((err) => {
          console.error('API async handler error:', err);
          sendJsonError(res, 500, {
            error: {
              code: 'API_HANDLER_ERROR',
              name: err?.name ?? 'Error',
              message: err?.message ?? String(err),
            },
          });
          resolve();
        });
      }
    } catch (err) {
      console.error('API sync handler error:', err);
      sendJsonError(res, 500, {
        error: {
          code: 'API_HANDLER_ERROR',
          name: err?.name ?? 'Error',
          message: err?.message ?? String(err),
        },
      });
      resolve();
    }
  });
}
