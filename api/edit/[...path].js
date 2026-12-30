// Every editor route lives in this one function: /api/edit/<route>
export default async function handler(req, res) {
  try {
    const { setup } = await import('../../lib/setup.js');
    return await (await setup()).editor(req, res);
  } catch (err) {
    console.error('editor unavailable:', err);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.end(JSON.stringify({ error: 'The editor is not available right now.' }));
  }
}
