import assert from 'node:assert/strict';
import { message } from './conversation.mjs';
import { developer, policy, publisher } from './publication.mjs';

export async function versioned(lab, activate = true) {
  const request = await publisher(lab, lab.connection());
  let activation;
  if (activate) {
    request.instructions();
    await request.edit(policy);
    await request.edit(developer);
    activation = await request.publish(await request.preview());
  }
  const route = '/v1/tickets/' + lab.id + '/workflow-migration';
  const inspect = async (status = 200) => {
    const response = await request.viewer(route);
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data).slice(0, 170));
    return data;
  };
  const submit = async (plan, expected = 200, key, caller = request.viewer, body = { action: 'migrate' }) => {
    const response = await caller(route, message(body, plan.revision, key));
    const data = await response.json();
    assert.equal(response.status, expected, JSON.stringify(data).slice(0, 170));
    return data;
  };
  return { ...request, activation, inspect, submit, route };
}
