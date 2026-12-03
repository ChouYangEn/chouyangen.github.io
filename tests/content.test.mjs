import test from 'node:test';
import assert from 'node:assert/strict';
import { read, format, validate, hostable, newEntry } from '../tools/content.mjs';

const fresh = () => [read('site'), read('projects')];

test('current config is valid and formatting keeps the data', () => {
  const [site, data] = fresh();
  assert.deepEqual(validate(site, data), []);
  assert.deepEqual(JSON.parse(format('projects', data)), data);
});
test('custom page blocks are validated', () => {
  const [site, data] = fresh();
  const page = { id: 'talks', file: 'page.html?id=talks', label: { zh: '分享', en: 'Talks' }, show: true, blocks: [
    { type: 'text', text: { zh: '一', en: 'one' } }, { type: 'projects', slugs: ['synox'] },
    { type: 'links', items: [{ label: { zh: '站', en: 'Site' }, url: 'https://example.com' }] }, { type: 'embed', url: 'apps/guitar/' }] };
  site.pages.push(page);
  assert.deepEqual(validate(site, data), []);
  page.blocks.push({ type: 'projects', slugs: ['nope'] }, { type: 'embed', url: 'javascript:alert(1)' }, { type: 'image', url: '../x.png', alt: { zh: 'a', en: 'a' } });
  assert.equal(validate(site, data).length, 3);
});
test('pages are kept verbatim apart from the platform wrapper', () => {
  const page = '<!DOCTYPE html>\n<html><body>hi</body></html>\n';
  assert.equal(hostable(page), page);
  assert.equal(hostable('<!doctype html><html><head><!-- frame-runtime --><script>x</script>\n' + page + '\n</body></html>'), page);
  assert.ok(hostable('<title>t</title>').endsWith('<title>t</title>'));
});
test('importing again keeps the existing entry', () => {
  const [, data] = fresh();
  assert.equal(newEntry(data, 'synox', '<title>x</title>'), null);
  assert.equal(newEntry(data, 'new-one', '<title>Hello</title>').title.zh, 'Hello');
});
