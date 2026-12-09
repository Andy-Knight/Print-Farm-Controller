import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/controller-updates.js', import.meta.url), 'utf8');

test('rejected upgrades show a focused alert that survives polling and clears on retry', async () => {
  const elements = new Map();
  let focused;
  let scrolled;
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      hidden:false, disabled:false, textContent:'', handlers:{},
      addEventListener(type, handler) { this.handlers[type] = handler; },
      querySelector:() => element(`${id}-code`),
      focus:() => { focused = id; },
      scrollIntoView:() => { scrolled = id; },
      removeAttribute() {}
    });
    return elements.get(id);
  };
  const intervals = new Map();
  const target = 'ghcr.io/andy-knight/print-farm-controller:0.69.0';
  let rejectRequest = true;
  let unreadable = false;
  let job = null;
  let submissions = 0;
  const api = async (url, options = {}) => {
    if (url === '/api/controller-updates') return {
      status:'checked', installedVersion:'0.68.0', updateAvailable:true,
      latest:{version:'0.69.0', image:target}
    };
    assert.equal(url, '/api/controller-upgrade');
    if (options.method === 'POST') {
      submissions++;
      if (rejectRequest) throw new Error('Upgrade when the farm is idle. U1-1: active print.');
      job = { id:'accepted', phase:'requested' };
    } else if (unreadable) throw new Error('Status unavailable');
    return { enabled:true, job };
  };
  runInNewContext(`${source.replace('export function', 'function')}\ninitControllerUpdates(api);`, {
    api,
    document:{body:{dataset:{authRole:'administrator'}}, hidden:false,
      getElementById:element, addEventListener() {}},
    window:{confirm:() => true},
    MutationObserver:class { observe() {} },
    setInterval:(callback, delay) => intervals.set(delay, callback)
  });
  await new Promise(setImmediate);
  assert.equal(element('controllerUpgradeStart').disabled, false);
  await element('controllerUpgradeStart').handlers.click();
  const alert = element('controllerUpgradeError');
  assert.equal(alert.hidden, false);
  assert.match(alert.textContent, /Controller upgrade was not started.*U1-1: active print/);
  assert.equal(focused, 'controllerUpgradeError');
  assert.equal(scrolled, 'controllerUpgradeError');
  assert.equal(element('controllerUpgradeStart').disabled, false);

  job = {id:'older', phase:'succeeded'};
  await intervals.get(5000)();
  assert.equal(alert.hidden, false, 'a changed rollout status must not erase a rejected attempt');
  unreadable = true;
  await intervals.get(5000)();
  assert.match(alert.textContent, /U1-1: active print/);
  assert.match(element('controllerUpgradeStatus').textContent, /Cannot read container upgrade status/);
  unreadable = false;
  await intervals.get(5000)();
  rejectRequest = false;
  await element('controllerUpgradeStart').handlers.click();
  assert.equal(alert.hidden, true);
  assert.equal(alert.textContent, '');
  assert.match(element('controllerUpgradeStatus').textContent, /Upgrade requested/);
  assert.equal(element('controllerUpgradeStart').disabled, true);
  assert.equal(submissions, 2);
});
