import test from 'node:test';
import assert from 'node:assert/strict';
import { permittedSource, serviceFetch } from '../server/request-policy.js';
import { onRequestPost } from '../functions/topic-file.js';
import { onRequest } from '../functions/api/_middleware.js';

test('browser writes must come from this origin', async () => {
  const send = headers => new Request('https://app.invalid/topic-file', { method:'POST', headers });
  assert.ok(permittedSource(send({origin:'https://app.invalid'})));
  assert.ok(permittedSource(send({authorization:'Bearer mock'})));
  for (const headers of [{}, {origin:'null'}, {origin:'https://other.invalid'}, {'sec-fetch-site':'same-site',apikey:'mock'}]) {
    const request = send(headers);
    assert.equal((await onRequestPost({request})).status,403);
    assert.equal((await onRequest({request})).status,403);
  }
});
test('service requests require HTTPS and never follow redirects',async t=>{
  t.mock.method(globalThis,'fetch',async (_,options)=>assert.equal(options.redirect,'error'));
  await serviceFetch('https://service.invalid',{});
  assert.throws(()=>serviceFetch('http://service.invalid'));
});
