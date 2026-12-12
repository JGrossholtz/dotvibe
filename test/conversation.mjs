import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function connectViewer(lab, daemon) {
  const grant = new URL(lab.invoke(['view']).url);
  const code = new URLSearchParams(grant.hash.slice(1)).get('connect');
  const response = await fetch(daemon.status.url + '/v1/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code })
  });
  assert.equal(response.status, 200);
  const { token } = await response.json();
  return (path, options = {}) => daemon.request(path, {
    ...options, headers: { ...options.headers, authorization: 'Bearer ' + token }
  });
}

export function message(body, revision, requestId = randomUUID()) {
  return {
    method: 'POST', headers: {
      'content-type': 'application/json', 'If-Match': '"' + revision + '"', 'Idempotency-Key': requestId
    }, body: JSON.stringify(body)
  };
}

export function feature(lab, title = 'Choose a paper size') {
  const { id } = lab.invoke(['ticket', 'create', '--type', 'feature', '--title', title, '--branch', 'main']);
  return { id, route: '/v1/tickets/' + id + '/messages' };
}
