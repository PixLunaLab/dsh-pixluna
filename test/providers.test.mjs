import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { NativeToolRegistry } from '@deepseek-ai/dsh-tools/pipeline'
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from 'undici'
import * as pixluna from '../lib/index.js'

async function setup(t, credentials = {}) {
  const ctx = new Context()
  const tools = new NativeToolRegistry()
  ctx.provide('tools', tools)
  ctx.provide('credentials', {
    async resolve(ref) {
      if (credentials[ref]) return { value: credentials[ref] }
    }
  })
  const previous = getGlobalDispatcher()
  const http = new MockAgent()
  http.disableNetConnect()
  setGlobalDispatcher(http)
  t.after(async () => {
    setGlobalDispatcher(previous)
    await http.close()
    await ctx.fiber.dispose()
  })
  await ctx.plugin(pixluna)
  const tool = tools.get('pixluna_get')
  const get = (source) => tool.execute({ source, tag: 'sky，cloud' }, { signal: t.signal })
  return { http, get, tool }
}

await test('e621 v2 preserves flat tags, selects a sample and falls back to the original', async (t) => {
  const credentials = { PIXLUNA_E621_KEY_PAIRS: '[{"login":"user","apiKey":"key"}]' }
  const { http, get, tool } = await setup(t, credentials)
  const original = { url: 'https://images.example/original.png' }
  const tags = ['sky', 'cloud']
  for (const sample of [
    { jpg: 'https://images.example/sample.jpg' },
    { webp: 'https://images.example/sample.webp' },
    null
  ]) {
    http
      .get('https://e621.net')
      .intercept({
        path: '/posts.json?tags=sky+cloud+order%3Arandom+rating%3As&limit=1',
        headers: { authorization: 'Basic ' + Buffer.from('user:key').toString('base64') }
      })
      .reply(200, [{ id: 42, files: { original, sample }, tags, rating: 's' }])
    const result = await get('e621')
    const [image] = result.images
    assert.equal(image.url, sample?.jpg ?? sample?.webp ?? original.url)
    assert.equal(image.originalUrl, original.url)
    assert.deepEqual(image.tags, tags)
    assert.match(tool.output.render({}, result)[0].text, /#sky #cloud/)
  }
})

await test('e621 rejects missing originals and restricted results on safe requests', async (t) => {
  const { http, get } = await setup(t)
  for (const posts of [
    [],
    [{ rating: 's', files: { original: null } }],
    [{ rating: 'e', files: { original: { url: 'https://images.example/a.jpg' } } }]
  ]) {
    http
      .get('https://e621.net')
      .intercept({ path: /\/posts.json/ })
      .reply(200, posts)
    await assert.rejects(get('e621'), /E621 没有返回图片/)
  }
})

await test('Sankaku uses the default page, skips unusable posts and recognizes rating s', async (t) => {
  const credentials = {}
  const { http, get } = await setup(t, credentials)
  const api = http.get('https://sankakuapi.com')
  const path = '/posts?tags=sky+cloud+order%3Arandom+rating%3Asafe'
  const post = {
    id: 'abc',
    rating: 's',
    tags: [{ name: 'sky' }],
    file_url: 'https://images.example/a.png'
  }
  api.intercept({ path }).reply(200, [{ ...post, rating: 'e' }, { ...post, file_url: null }, post])
  const [image] = (await get('sankaku')).images
  assert.equal(image.r18, false)
  assert.deepEqual(image.tags, ['sky'])
  assert.equal(image.url, post.file_url)

  credentials.PIXLUNA_SANKAKU_KEY_PAIRS = '[{"login":"user","password":"pass"}]'
  api
    .intercept({ path: '/auth/token', method: 'POST', body: '{"login":"user","password":"pass"}' })
    .reply(200, { access_token: 'test-token' })
  api.intercept({ path, headers: { authorization: 'Bearer test-token' } }).reply(200, [])
  await assert.rejects(get('sankaku'), /Sankaku 没有返回图片/)
  api.intercept({ path: '/auth/token', method: 'POST' }).reply(200, {})
  await assert.rejects(get('sankaku'), /未返回访问令牌/)
})
