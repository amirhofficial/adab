/** مسیرهای Web Push: کلید عمومی، اشتراک دستگاه و صفحهٔ ارسال اعلان مدیر. */
import type { Hono } from 'hono';
import type { Env, SessionUser } from '../types';
import { getSettings } from '../lib/db';
import {
  broadcastPush,
  pushPublicKey,
  pushStats,
  pushToUser,
  removeSubscription,
  saveSubscription,
} from '../lib/push';
import { adminPushPage } from '../pages/push';
import { formStr } from '../pages/admin';

export function registerPush(app: Hono<{ Bindings: Env }>) {
  /* ------------------------------------------------------------ کلید و اشتراک --- */

  app.get('/api/push/key', async (c) => {
    const key = await pushPublicKey(c.env, new URL(c.req.url).origin);
    return c.json({ key, supported: !!key }, 200, { 'cache-control': 'no-store' });
  });

  app.post('/api/push/subscribe', async (c) => {
    const user = c.get('user') as SessionUser | null;
    const body = await c.req.json().catch(() => null);
    const accepted = await saveSubscription(
      c.env,
      (body || {}) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } },
      user ? user.id : null,
      c.req.header('user-agent') || '',
    );
    if (!accepted) return c.json({ ok: false, error: 'اشتراک نامعتبر است.' }, 400);
    return c.json({ ok: true });
  });

  app.post('/api/push/unsubscribe', async (c) => {
    const body = await c.req.json().catch(() => null);
    await removeSubscription(c.env, String((body as { endpoint?: string })?.endpoint || ''));
    return c.json({ ok: true });
  });

  app.post('/api/push/test', async (c) => {
    const user = c.get('user') as SessionUser | null;
    if (!user) return c.json({ ok: false }, 401);
    const result = await pushToUser(c.env, new URL(c.req.url).origin, user.id, {
      title: 'اعلان آزمایشی',
      body: 'اگر این پیام را می‌بینی، اعلان‌ها درست کار می‌کنند.',
      url: '/panel/',
      tag: 'test',
    });
    return c.json({ ok: true, ...result });
  });

  /* ------------------------------------------------------------------ مدیر --- */

  app.get('/admin/push', async (c) => {
    const settings = await getSettings(c.env);
    return c.html(
      adminPushPage({
        settings,
        user: c.get('user') as SessionUser,
        stats: await pushStats(c.env),
      }).value,
    );
  });

  app.post('/admin/push', async (c) => {
    const settings = await getSettings(c.env);
    const body = await c.req.parseBody();
    const title = formStr(body, 'title').trim();
    const audience = formStr(body, 'audience', 'all');
    const allowed = audience === 'students' || audience === 'staff' ? audience : 'all';
    if (!title) {
      return c.html(
        adminPushPage({
          settings,
          user: c.get('user') as SessionUser,
          stats: await pushStats(c.env),
          error: 'عنوان اعلان الزامی است.',
        }).value,
        400,
      );
    }
    const url = formStr(body, 'url').trim();
    const result = await broadcastPush(
      c.env,
      new URL(c.req.url).origin,
      {
        title,
        body: formStr(body, 'body'),
        url: url.startsWith('/') ? url : '/',
        tag: 'manual-' + Date.now().toString(36),
      },
      allowed,
    );
    return c.html(
      adminPushPage({
        settings,
        user: c.get('user') as SessionUser,
        stats: await pushStats(c.env),
        result,
      }).value,
    );
  });
}
