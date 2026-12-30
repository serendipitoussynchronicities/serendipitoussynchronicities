// Loads Susan's first blog post ("The horse who taught me...") into the editor so she can
// edit it like any other post. Safe to run again: it skips a post that already exists.
//   npm run editor:seed
import fs from 'node:fs';
import { loadEnv, describeStore } from './_env.js';
import { setup } from '../lib/setup.js';
import { sanitize } from '../lib/sanitize.js';

loadEnv();
const { config, adapter, kind, target } = await setup();
describeStore({ kind, target }, process.argv.slice(2));
await adapter.ensureSite(config.siteId, config.siteName);

const slug = 'daisy-and-worth';
const html = fs.readFileSync('blog-daisy-and-worth.html', 'utf8');
const prose = /<div class="prose wrap">([\s\S]*?)<\/div>\s*<\/article>/.exec(html)[1];
const body = sanitize.body(prose.replace(/<aside[\s\S]*?<\/aside>/, ''));

const post = {
  title: 'The horse who taught me I am worth more than what I do',
  category: 'Soul wisdom',
  date: '2026-12-27',
  readMin: 3,
  excerpt: "Daisy could never be ridden. By the world's measure, she had no use at all. She taught me what twenty years of science never could.",
  image: 'assets/photos/susan-and-daisy.jpg',
  imageAlt: 'Susan Parker with Daisy, a silver palomino sanctuary horse',
  caption: 'Daisy and me at the sanctuary.',
  body,
};

const existing = await adapter.getPublished(config.siteId, `post-${slug}`);
if (existing) {
  console.log('The first post is already loaded. Nothing to do.');
} else {
  await adapter.publish(config.siteId, `post-${slug}`, post, { note: 'First post', by: 'seed' });
  const entry = { slug, title: post.title, category: post.category, date: post.date, readMin: post.readMin, excerpt: post.excerpt, image: post.image, imageAlt: post.imageAlt, published: true };
  await adapter.publish(config.siteId, 'blog-index', { posts: [entry] }, { note: 'Blog list', by: 'seed' });
  await adapter.saveDraft(config.siteId, 'blog-index', { posts: [entry] });
  console.log('Loaded the first blog post.');
}
