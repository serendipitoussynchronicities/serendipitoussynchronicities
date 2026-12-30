// Public, cacheable read of published content. Never needs a sign-in, and
// never fails: on any problem it answers "nothing published" and the site
// shows what it was built with.
export default async function handler(req, res) {
  try {
    const { setup } = await import('../lib/setup.js');
    return await (await setup()).content(req, res);
  } catch (err) {
    console.error('content unavailable:', err);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=30');
    return res.end(JSON.stringify({ page: null, posts: [], post: null }));
  }
}
