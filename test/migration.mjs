import assert from 'node:assert/strict';
import { message } from './conversation.mjs';
import { connectTakeover } from './takeover.mjs';

export async function connectMigration(lab, daemon) {
  const control = await connectTakeover(lab, daemon);
  const route = '/v1/tickets/' + lab.id + '/migration';
  const read = async (expected = 200) => {
    const response = await control.viewer(route);
    const data = await response.json();
    assert.equal(response.status, expected, JSON.stringify(data));
    return data;
  };
  const submit = async (plan, expected = 200, key, caller = control.viewer, body = { action: plan.action }) => {
    const response = await caller(route, message(body, plan.revision, key));
    const data = await response.json();
    assert.equal(response.status, expected, JSON.stringify(data));
    return data;
  };
  const check = async () => {
    const plan = await read();
    assert.deepEqual(lab.invoke(['ticket', 'migration', lab.id]), plan);
    return plan;
  };
  return { control, read, submit, check };
}
