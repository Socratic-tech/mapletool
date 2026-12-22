const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');

test('service worker precaches only the field log and falls back without network', async () => {
  const handlers = {};
  const cached = new Map();
  const base = 'https://example.test/mapletool/';
  let fetches = 0;
  const cache = {
    addAll: async urls => urls.forEach(url => cached.set(url, {url, fromCache: true})),
    match: async url => cached.get(url)
  };
  runInNewContext(readFileSync(require.resolve('../field-log-sw.js'), 'utf8'), {
    URL, Response, self: {
      registration: {scope:base},
      addEventListener: (event, callback)=>{handlers[event]=callback;},
      skipWaiting: async()=>{}, clients:{claim:async()=>{}}
    },
    caches: {open:async()=>cache},
    fetch: async()=>{fetches++; throw new Error('Offline');}
  });
  let promise;
  handlers.install({waitUntil:p=>{promise=p;}});
  await promise;
  assert.deepEqual([...cached.keys()], ['field-log.html','field-log.js','model.js'].map(x=>base+x));
  handlers.fetch({request:{method:'GET',url:base+'field-log.html?source=bookmark'},respondWith:p=>{promise=p;}});
  assert.equal((await promise).fromCache,true);
  handlers.fetch({request:{method:'GET',url:'https://api.weather.gov/forecast'},respondWith:()=>assert.fail('Weather must not be intercepted')});
  assert.equal(fetches,1);
});
