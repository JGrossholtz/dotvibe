import assert from 'node:assert/strict';
import { connectViewer, message } from './conversation.mjs';

export async function connectTakeover(lab, daemon) {
  const route = '/v1/tickets/' + lab.id + '/takeover';
  const viewer = await connectViewer(lab, daemon);
  const request = async (data, view, expected = 200, key, caller = viewer) => {
    const response = await caller(route, data && message(data, view.revision, key));
    const body = await response.json();
    assert.equal(response.status, expected, JSON.stringify(body));
    return body;
  };
  const cli = () => lab.invoke(['ticket', 'takeover', lab.id]);
  const check = async () => {
    const current = await request();
    assert.deepEqual(cli(), current);
    return current;
  };
  return { request, viewer, cli, check, route };
}
