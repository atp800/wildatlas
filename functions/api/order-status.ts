import { liveMode, stripeClient, type ConservationEnv } from '../_lib/conservation.ts';
import { CONSERVATION_PROGRAM } from '../../src/lib/conservation.ts';

export function orderStatusHandler(makeStripe = stripeClient) {
  return async ({ request, env }: { request: Request; env: ConservationEnv }) => {
    const id = new URL(request.url).searchParams.get('session_id');
    const reply = (state: string, status = 200) => Response.json({ state }, {
      status, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
    });
    if (!id || !/^cs_(?:test|live)_[A-Za-z0-9]{10,200}$/.test(id)) return reply('unconfirmed', 400);
    try {
      const mode = liveMode(env);
      if (id.startsWith('cs_live_') !== mode) return reply('unconfirmed', 404);
      const session = await makeStripe(env).checkout.sessions.retrieve(id);
      if (session.livemode !== mode || session.mode !== 'payment' ||
        session.metadata?.conservation_program !== CONSERVATION_PROGRAM || session.status === 'expired') {
        return reply('unconfirmed', 404);
      }
      return reply(session.status === 'complete' && session.payment_status === 'paid' ? 'paid' : 'pending');
    } catch (error) {
      return (error as { code?: string }).code === 'resource_missing'
        ? reply('unconfirmed', 404) : reply('unavailable', 503);
    }
  };
}

export const onRequestGet = orderStatusHandler();
