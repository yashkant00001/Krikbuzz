import { createClient } from 'redis';
import { randomUUID } from 'node:crypto';

export async function connectBus(onEvent) {
  if (!process.env.REDIS_URL) return null;
  const publisher = createClient({ url: process.env.REDIS_URL });
  const subscriber = publisher.duplicate();
  publisher.on('error', error => console.error('Redis publisher:', error.message));
  subscriber.on('error', error => console.error('Redis subscriber:', error.message));
  await Promise.all([publisher.connect(), subscriber.connect()]);
  const instance = randomUUID();
  await subscriber.subscribe('krikbuzz:events', raw => {
    try {
      const event = JSON.parse(raw);
      if (event.instance !== instance) onEvent(event.payload);
    } catch (error) { console.error('Could not read match event:', error.message); }
  });
  return {
    publish: payload => publisher.publish('krikbuzz:events', JSON.stringify({ instance, payload }))
      .catch(error => console.error('Could not publish match event:', error.message)),
    takeRateLimit: async (fanId) => {
  const key = `krikbuzz:chat:limit:${fanId}`;

  const result = await publisher.eval(`
    local count = redis.call('INCR', KEYS[1])
    if count == 1 then
      redis.call('EXPIRE', KEYS[1], 10)
    end
    return {count, redis.call('TTL', KEYS[1])}
  `, {
    keys: [key],
    arguments: []
  });

  return {
    allowed: Number(result[0]) <= 5,
    retryAfter: Math.max(1, Number(result[1]))
  };
},
close: () => Promise.all([subscriber.quit(), publisher.quit()])
  };
}
