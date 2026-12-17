const origin = 'https://www.inkthreadable.co.uk';
const encoder = new TextEncoder();

export class InkthreadableApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.status = status;
  }
}

function numericId(value) {
  return /^[1-9]\d*$/.test(String(value ?? '')) ? String(value) : null;
}

function orderResponse(result) {
  const entry = Array.isArray(result) && result.length === 1 ? result[0] : result;
  return entry?.order ?? entry;
}

export function createInkthreadableClient({ appId, secretKey, fetchImpl = fetch }) {
  if (!appId?.trim() || !secretKey?.trim()) {
    throw new Error('Set INKTHREADABLE_APP_ID and INKTHREADABLE_SECRET_KEY in .env.inkthreadable.local.');
  }

  async function request(endpoint, params = {}, payload = undefined) {
    const body = payload === undefined ? undefined : JSON.stringify(payload);
    const query = new URLSearchParams({ AppId: appId.trim(), ...params });
    // Inkthreadable signs the exact encoded query for GET and the raw body for POST.
    const digest = await crypto.subtle.digest('SHA-1', encoder.encode((body ?? query.toString()) + secretKey.trim()));
    const signature = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
    query.set('Signature', signature);
    const url = new URL(endpoint, origin);
    url.search = query.toString();
    let response;
    try {
      response = await fetchImpl(url, {
        method: body === undefined ? 'GET' : 'POST', body,
        headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        redirect: 'error', signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new InkthreadableApiError('Could not reach the Inkthreadable API.');
    }
    if (response.status === 401 || response.status === 403) {
      throw new InkthreadableApiError('Inkthreadable rejected the request. Check the App ID and secret key.');
    }
    if (!response.ok) throw new InkthreadableApiError(`Inkthreadable API returned HTTP ${response.status} for ${endpoint}.`, response.status);
    try {
      return await response.json();
    } catch {
      throw new InkthreadableApiError('Inkthreadable API did not return JSON.');
    }
  }

  async function listOrders(params) {
    const result = await request('/api/orders.php', params);
    const orders = result?.orders ?? result;
    if (!Array.isArray(orders)) throw new InkthreadableApiError('Inkthreadable did not return an order list.');
    return orders.map(orderResponse);
  }

  async function orderDetails(id) {
    if (!numericId(id)) throw new Error('Use the numeric Inkthreadable order ID.');
    const order = orderResponse(await request('/api/order.php', { id }));
    if (numericId(order?.id) !== String(id) || typeof order.status !== 'string') {
      throw new InkthreadableApiError('Inkthreadable did not return that order. Check the order ID and credentials.');
    }
    return order;
  }

  return {
    async connect() {
      let result;
      try {
        result = await request('/api/orders/count.php');
      } catch (error) {
        if (!(error instanceof InkthreadableApiError) || error.status < 500) throw error;
        await listOrders({ limit: 1 });
        return;
      }
      const count = result?.count ?? result;
      if (!['number', 'string'].includes(typeof count) || !/^\d+$/.test(String(count)) || !Number.isSafeInteger(Number(count))) {
        throw new Error('Inkthreadable did not return an order count. Check the API credentials.');
      }
    },
    async createOrder(payload) {
      const order = orderResponse(await request('/api/orders.php', {}, payload));
      const id = numericId(order?.id);
      if (!id || (order.external_id != null && order.external_id !== payload.external_id)) {
        throw new InkthreadableApiError('Inkthreadable did not confirm the submitted order.');
      }
      return id;
    },
    async findOrder(reference, createdAfter) {
      const limit = 50;
      const ids = new Set();
      for (let page = 1; page <= 2; page++) {
        const orders = await listOrders({ created_at_min: createdAfter, limit, page });
        for (const order of orders) {
          const id = numericId(order?.id);
          if (id && order.external_id === reference) ids.add(id);
        }
        if (orders.length < limit) break;
      }
      return [...ids];
    },
    orderDetails,
    async order(id) {
      const order = await orderDetails(id);
      // Only return fields needed to check fulfilment. Order responses can contain customer addresses.
      const shippedAt = order.shipping?.shiped_at || order.shipping?.shipped_at;
      return {
        id, status: order.status, cancelled: order.deleted === true || order.deleted === 'true',
        paidAt: typeof order.payment?.paid_at === 'string' ? order.payment.paid_at : null,
        shippedAt: typeof shippedAt === 'string' ? shippedAt : null,
        trackingNumber: typeof order.shipping?.trackingNumber === 'string' ? order.shipping.trackingNumber : null,
      };
    },
  };
}
