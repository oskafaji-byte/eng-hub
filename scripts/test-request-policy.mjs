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
  let status=200;
  const mock=t.mock.method(globalThis,'fetch',async (_,options)=>{
    assert.equal(options.redirect,'manual');
    return new Response(null,{status,headers:{Location:'https://elsewhere.invalid'}});
  });
  assert.equal((await serviceFetch('https://service.invalid',{})).status,200);
  for(status of [301,302,303,307,308]){
    await assert.rejects(serviceFetch('https://service.invalid',{redirect:'follow'}),/redirect refused/);
  }
  assert.equal(mock.mock.callCount(),6);
  assert.throws(()=>serviceFetch('http://service.invalid'));
});
