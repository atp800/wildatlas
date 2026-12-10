const BASE = 'https://developers.cjdropshipping.com/api2.0/v1/';
const AUTH_ERRORS = new Set([1600001, 1600003, 1600004]);

export class CJError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

// All requests stay on the trusted API origin. The injected cache must be private.
export function createCJClient({ apiKey, cache, fetcher = fetch, now = Date.now,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) }) {
  if (!apiKey?.trim()) throw new Error('Set CJ_API_KEY in .env.cj.local before connecting to CJ.');
  let nextRequest = 0;
  let queue = Promise.resolve();
  function serial(task) {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  }
  async function call(endpoint, { token, body, params, retry = true, emptyOk = false } = {}) {
    const url = new URL(endpoint, BASE);
    for (const [key, value] of Object.entries(params ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      await sleep(Math.max(0, nextRequest - now()));
      nextRequest = now() + 1100;
      let response;
      try {
        response = await fetcher(url, {
          // Older Pages compatibility dates accept manual redirects only.
          // A 3xx fails validation without forwarding credentials.
          method: body ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(20000),
          headers: { 'Content-Type': 'application/json', ...(token ? { 'CJ-Access-Token': token } : {}) },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
      } catch { throw new CJError('CJ could not be reached. Check your connection and retry.'); }
      if (retry && (response.status === 429 || response.status >= 500) && attempt < 2) {
        const retry = Number(response.headers.get('retry-after'));
        await sleep(Math.min(30000, Math.max(2000 * (attempt + 1), Number.isFinite(retry) ? retry * 1000 : 0)));
        continue;
      }
      const result = await response.json().catch(() => null);
      const accepted = (result?.result === true && result.code === 200) ||
        (result?.result === undefined && result?.success === true && (result.code === 200 || result.code === undefined));
      if (!response.ok || !accepted || (!emptyOk && result.data == null)) {
        // Never echo upstream bodies/messages: they may include credentials.
        const code = Number.isInteger(result?.code) ? result.code : response.status;
        throw new CJError(`CJ request failed (code ${code}). Check API access, quota and credentials in CJ.`, code);
      }
      return result.data;
    }
  }
  function valid(tokens, field, expiry) {
    return typeof tokens?.[field] === 'string' && tokens[field].length > 0 &&
      Date.parse(tokens[expiry]) > now() + 60000;
  }
  async function token(force = false) {
    const saved = await cache.read();
    if (!force && valid(saved, 'accessToken', 'accessTokenExpiryDate')) return saved.accessToken;
    let tokens;
    if (!force && valid(saved, 'refreshToken', 'refreshTokenExpiryDate')) {
      try { tokens = await call('authentication/refreshAccessToken', { body: { refreshToken: saved.refreshToken } }); }
      catch (error) { if (!AUTH_ERRORS.has(error.code)) throw error; }
    }
    tokens ??= await call('authentication/getAccessToken', { body: { apiKey: apiKey.trim() } });
    if (!valid(tokens, 'accessToken', 'accessTokenExpiryDate')) throw new CJError('CJ returned an invalid or expired token. Try again later.');
    await cache.write(tokens);
    return tokens.accessToken;
  }
  function get(endpoint, params) {
    return serial(async () => {
      let accessToken = await token();
      try { return await call(endpoint, { token: accessToken, params }); }
      catch (error) {
        if (!AUTH_ERRORS.has(error.code)) throw error;
        accessToken = await token(true);
        return call(endpoint, { token: accessToken, params });
      }
    });
  }
  return {
    connect: () => serial(async () => { await token(); return { connected: true }; }),
    search: (keyword, page = 1, countryCode) => get('product/listV2', { keyWord: keyword, page, size: 20, countryCode }),
    product: pid => get('product/query', { pid }),
    stock: vid => get('product/stock/queryByVid', { vid }),
    freight: body => serial(async () => call('logistic/freightCalculate', { token: await token(), body })),
    order: orderId => get('shopping/order/getOrderDetail', { orderId }),
    shipmentOrders: shipmentOrderId => get('shopping/order/list', { shipmentOrderId, status: 'UNPAID', pageNum: 1, pageSize: 10 }),
    createOrder: body => serial(async () => call('shopping/order/createOrderV2', { token: await token(), body, retry: false })),
    addCart: cjOrderId => serial(async () => call('shopping/order/addCart', {
      token: await token(), body: { cjOrderIdList: [cjOrderId] }, retry: false,
    })),
    confirmCart: cjOrderId => serial(async () => call('shopping/order/addCartConfirm', {
      token: await token(), body: { cjOrderIdList: [cjOrderId] }, retry: false,
    })),
    quote: shipmentOrderId => serial(async () => call('shopping/order/saveGenerateParentOrder', {
      token: await token(), body: { shipmentOrderId }, retry: false,
    })),
    pay: (shipmentOrderId, payId) => serial(async () => call('shopping/pay/payBalanceV2', {
      token: await token(), body: { shipmentOrderId, payId }, retry: false, emptyOk: true,
    })),
  };
}
