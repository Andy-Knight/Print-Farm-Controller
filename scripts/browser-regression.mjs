// Chromium smoke regression; npm run test:browser (not part of node --test).
// npm install --include=dev && npx playwright install chromium
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const controllerVersion = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8')).version;
const routes = [
  ['/',null],['/printer-map','printerMapPage'],['/queue','queueDialog'],['/library','libraryDialog'],
  ['/maintenance','maintenanceDialog'],['/groups','printerGroupsDialog'],
  ['/reports','reportingDialog'],['/alerts','alertsDialog'],
  ['/backup','backupRecoveryDialog'],['/diagnostics','diagnosticsDialog'],
  ['/licence','licenseDialog']
];

async function portNumber() {
  const server = net.createServer();
  await new Promise((resolve,reject) => server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const result = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return result;
}

async function waitForController(url, processHandle, logs) {
  for (let i = 0; i < 120; i++) {
    if (processHandle.exitCode !== null) throw new Error('Controller exited:\n'+logs.join('').slice(-4000));
    try { if ((await fetch(url, {signal:AbortSignal.timeout(1200)})).ok) return; } catch {}
    await new Promise((resolve) => setTimeout(resolve,250));
  }
  throw new Error('Controller startup timed out:\n'+logs.join('').slice(-4000));
}

async function preactReady(page) {
  await page.waitForFunction(() => {
    const s = window.__PFC_FRONTEND_RENDERER_STATUS__;
    return window.__PFC_FRONTEND_BOOTED__ === true && s && s.bundleLoaded === true
      && s.preactCount === 13 && s.fallbackCount === 0;
  },null,{timeout:15000});
  // Authenticated bootstrap loads auxiliary modules and route data asynchronously.
  // Synthetic Library fixtures must not race the initial server response.
  if(await page.evaluate(()=>document.body.dataset.route==='/library')){
    await page.waitForFunction(()=>
      Boolean(window.__PFC_LIBRARY_UI_STATE__)
      && !(document.querySelector('#libraryStatus')?.textContent||'').includes('Loading')
    ,null,{timeout:15000});
  }
}

async function reportsLoaded(page,where) {
  await page.waitForFunction(() =>
    document.querySelectorAll('#reportingKpis .reporting-kpi').length >= 5
    && document.querySelector('#reportingStatus')?.textContent?.includes('Reporting period:')
  ,null,{timeout:20000});
  const kpis = await page.locator('#reportingKpis .reporting-kpi').allTextContents();
  assert.ok(kpis.some((s)=>s.includes('Total print jobs')),where+' must show report results');
  assert.ok(await page.locator('#reportingRange option').count()>0,where+' range choices');
  assert.ok(await page.locator('#reportingPrinter option').count()>0,where+' printer choices');
}

/**
 * Phase-1 visual contract: computed design tokens, semantic filter states,
 * keyboard focus, reduced motion and responsive cards in BOTH themes.
 * Optional full-page captures are written only if PFC_VISUAL_CAPTURE_DIR is set;
 * the test never compares screenshots against brittle machine-specific pixels.
 */
async function a1ArtworkSmoke(browser,url) {
  const context=await browser.newContext({viewport:{width:1365,height:900},reducedMotion:'reduce'});
  const page=await context.newPage();
  await context.route('**/api/events',route=>route.fulfill({status:200,headers:{'content-type':'text/event-stream'},body:': artwork fixture\n\n'}));
  try {
    await page.goto(url+'/');await preactReady(page);
    await page.waitForTimeout(250);
    await page.evaluate(()=>{
      const printer={id:'a1-artwork',name:'Simulated Bambu Lab A1',hostText:'127.0.0.1 · A1',visible:true,
        state:'IDLE',stateClass:'idle',maintenance:{state:'none',actionText:'Maintenance'},progress:0,progressText:'0%',
        jobName:'No active print job',nozzleLabel:'Nozzle',nozzle:'25 / 0°C',bed:'25 / 0°C',layer:'0 / 100',remaining:'—',
        lastSeen:'just now',latency:'4 ms',image:{key:'a1',label:'Bambu Lab A1'}};
      window.dispatchEvent(new CustomEvent('pfc:dashboard-fleet-state',{detail:{printers:[printer]}}));
      document.querySelector('#fleetViewport')?.classList.remove('hidden');
      document.querySelector('#fleet')?.classList.remove('hidden');document.querySelector('#empty')?.classList.add('hidden');
    });
    const card=page.locator('[data-printer-card="a1-artwork"]');
    await card.locator('img').waitFor();
    const alpha=await card.locator('img').evaluate(async image=>{
      await image.decode();const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;
      const ctx=c.getContext('2d');ctx.drawImage(image,0,0);
      const maximumAlpha=(x,y)=>Math.max(...Array.from(ctx.getImageData(x,y,8,8).data).filter((_,i)=>i%4===3));
      const pixels=ctx.getImageData(0,0,c.width,c.height).data;
      return {width:c.width,height:c.height,frame:maximumAlpha(197,104),loop:maximumAlpha(208,22),opaque:Array.from(pixels).filter((v,i)=>i%4===3&&v>128).length};
    });
    assert.equal(alpha.width,400);assert.equal(alpha.height,190);
    assert.ok(alpha.frame<10,'A1 frame opening must show the card background, not a white fill');
    assert.ok(alpha.loop<10,'A1 filament-tube loop must be transparent');
    assert.ok(alpha.opaque>2000,'the printer itself remains visible');
    for(const theme of ['dark','light']){
      await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
      for(const width of [1365,390]){
        await page.setViewportSize({width,height:900});
        await page.waitForTimeout(300); // Allow the dashboard resize observer to settle.
        assert.equal(await card.locator('img').isVisible(),true);
        if(process.env.PFC_VISUAL_CAPTURE_DIR){
          await fs.mkdir(process.env.PFC_VISUAL_CAPTURE_DIR,{recursive:true});
          await card.screenshot({path:path.join(process.env.PFC_VISUAL_CAPTURE_DIR,'a1-artwork-'+theme+'-'+width+'.png')});
        }
      }
    }
    console.log('Chromium: A1 artwork enclosed openings are transparent in dark/light desktop/mobile cards PASS');
  } finally {await context.close();}
}

async function designSystemSmoke(browser,url) {
  console.log('Chromium: SaaS design-system light/dark + desktop/mobile visual contract');
  const context=await browser.newContext({viewport:{width:1365,height:900}});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',(event)=>errors.push(event.message));
  await context.route('**/api/events',(route)=>route.fulfill({
    status:200,headers:{'content-type':'text/event-stream'},
    body:': design-system fixture\\n\\n'
  }));
  const captureDir=process.env.PFC_VISUAL_CAPTURE_DIR
    ? path.resolve(process.env.PFC_VISUAL_CAPTURE_DIR) : null;
  if(captureDir)await fs.mkdir(captureDir,{recursive:true});
  try {
    await page.goto(url+'/',{waitUntil:'load'});
    await preactReady(page);
    assert.equal(await page.locator('link[href="/design-system.css"]').count(),1,
      'the design-system stylesheet must load after existing styles');
    await page.waitForFunction(()=>document.querySelectorAll('#summary .ui-stat-card').length===4);
    const css=await page.evaluate(()=>({
      tokens:getComputedStyle(document.documentElement).getPropertyValue('--ds-surface').trim(),
      source:[...document.styleSheets].some(s=>s.href?.endsWith('/design-system.css'))
    }));
    assert.ok(css.tokens,'tokens resolve from the loaded design system');
    assert.equal(css.source,true,'design system must be a real stylesheet, not a route fallback');
    // The Preact fleet subscription uses useEffect; wait for it to attach
    // before firing the isolated synthetic telemetry fixture.
    await page.waitForTimeout(250);
    // Mixed-length names and model descriptions recreate the user's screenshot.
    // Synthetic presentation only; no hardware or printer APIs are modified.
    await page.evaluate(()=>{
      const printers=[
        ['design-system-example','A5M-Pro1','192.168.4.114 · Adventurer 5M Pro'],
        ['long-model','A5M-Pro2','192.168.4.116 · Adventurer 5M Pro'],
        ['short-model','U1-1','192.168.4.187 · Snapmaker U1'],
        ['short-model-2','FF1-Virt','127.0.0.1 · Adventurer 5M Pro'],
        ['short-model-3','A1-Mini','127.0.0.1 · A1 Mini']
      ].map(([id,name,hostText])=>({
        id,name,hostText,visible:true,
        state:id==='design-system-example' ? 'OFFLINE' : 'Idle',
        stateClass:id==='design-system-example' ? 'offline' : 'idle',
        maintenance:{state:id==='design-system-example' ? 'due' : 'none',actionText:'Maintenance'},
        progress:25,progressText:'25%',jobName:'demo.gcode',nozzleLabel:'Nozzle',
        nozzle:'210°C',bed:'60°C',layer:'10',remaining:'01:25',
        lastSeen:'just now',latency:'2 ms',image:{label:'Synthetic'}
      }));
      window.dispatchEvent(new CustomEvent('pfc:dashboard-fleet-state',{detail:{printers}}));
      // The no-printers backend response hides the fleet container; reveal
      // our in-memory Preact fixture to measure the real layout geometry.
      document.querySelector('#fleetViewport')?.classList.remove('hidden');
      document.querySelector('#fleet')?.classList.remove('hidden');
      document.querySelector('#empty')?.classList.add('hidden');
    });
    // The original empty-farm controller can keep #fleet hidden while a
    // synthetic Preact state is mounted; verify the component and computed
    // token styling without pretending the controller registered hardware.
    await page.locator('[data-printer-card="design-system-example"] .ui-metric').first()
      .waitFor({state:'attached',timeout:12000});
    // Measure rendered Chromium geometry rather than inspecting CSS source.
    // Cards sharing a grid row must always share one image baseline.
    for(const width of [1365,1800]){
      await page.setViewportSize({width,height:980});
      const groups=await page.evaluate(()=>{
        const cards=[...document.querySelectorAll('#fleet:not(.table-view) > .card.ui-printer-surface')]
          .filter(card=>getComputedStyle(card).display!=='none');
        const rows=new Map();
        for(const card of cards){
          const cardBox=card.getBoundingClientRect();
          const imageBox=card.querySelector('[data-printer-image-slot]').getBoundingClientRect();
          const head=card.querySelector('.card-head');
          const headBox=head.getBoundingClientRect();
          const key=Math.round(cardBox.top);
          if(!rows.has(key))rows.set(key,[]);
          const body=card.querySelector('.card-body');
          const bodyRect=body.getBoundingClientRect();
          const image=card.querySelector('.printer-model-image');
          const imageStyle=image&&getComputedStyle(image);
          const invisibleStrips=[...card.querySelectorAll('.bed-level-strip,.license-strip,.preheat-strip,.bed-clearance-strip')]
            .every(strip=>getComputedStyle(strip).display==='none');
          rows.get(key).push({
            name:card.querySelector('[data-name]')?.textContent,
            imageTop:imageBox.top,imageBottom:imageBox.bottom,
            bodyTop:bodyRect.top,
            hiddenStrips:invisibleStrips,
            photoFit:imageStyle?.objectFit,
            photoBottomPadding:imageStyle?Number.parseFloat(imageStyle.paddingBottom):null,
            imageHeight:imageBox.height,
            cardMarginBottom:Number.parseFloat(getComputedStyle(card).marginBottom),
            headBottom:headBox.bottom,headScroll:head.scrollHeight,headHeight:head.clientHeight
          });
        }
        return [...rows.values()];
      });
      assert.equal(groups.flat().length,5,'all five synthetic printers must be rendered');
      assert.ok(groups.some(group=>group.length>=3),'desktop layout should show 3+ cards per row');
      for(const group of groups){
        const y=group.map(item=>item.imageTop);
        assert.ok(Math.max(...y)-Math.min(...y)<=1.5,
          'images must align for wrapped and short names at '+width+'px: '+JSON.stringify(group));
        for(const card of group) {
          assert.ok(card.headScroll<=card.headHeight+1,
            'long printer headings must grow rather than clip: '+JSON.stringify(card));
          assert.ok(card.headBottom<=card.imageTop+1.5,
            'card heading must not overlap its image');
          if(card.hiddenStrips) {
            assert.ok(Math.abs(card.bodyTop-card.imageBottom)<=2.5,
              'hidden activity strips must not leave a blank band below printer images: '+JSON.stringify(card));
          }
          assert.ok(card.cardMarginBottom>=10,
            'printer cards still need their own outer row spacing');
          if(card.photoFit) {
            assert.equal(card.photoFit,'contain',
              'printer photos should stay contained rather than cropped');
            assert.ok(card.photoBottomPadding>=18,
              'printer images need room above lower slot border: '+JSON.stringify(card));
            assert.ok(card.imageHeight>=150,
              'printer model image slot must retain a useful visible height');
          }
        }
      }
    }
    await page.setViewportSize({width:1365,height:900});
    // Regression: table status pills must show the entire OFFLINE label
    // alongside the maintenance icon, including the coloured dot.
    await page.evaluate(()=>{
      document.querySelector('#fleetViewport')?.classList.add('table-view');
      document.querySelector('#fleet')?.classList.add('table-view');
    });
    for(const theme of ['dark','light']){
      await page.evaluate((name)=>{
        if(document.documentElement.dataset.theme!==name)
          document.querySelector('#themeToggle')?.click();
      },theme);
      const pill=await page.evaluate(()=>{
        const row=document.querySelector('[data-printer-card="design-system-example"]');
        const badge=row.querySelector('[data-printer-state]');
        const actions=row.querySelector('.card-head-actions');
        const maintenance=row.querySelector('[data-maintenance-status-icon]');
        const r=badge.getBoundingClientRect(), a=actions.getBoundingClientRect();
        const m=maintenance.getBoundingClientRect();
        const pseudo=getComputedStyle(badge,'::before');
        return {
          label:badge.textContent.trim(),
          textWidth:badge.scrollWidth,badgeWidth:badge.clientWidth,
          badgeRight:r.right,actionsRight:a.right,
          badgeLeft:r.left,maintenanceRight:m.right,
          dotWidth:pseudo.width,
          overflow:getComputedStyle(badge).textOverflow
        };
      });
      assert.equal(pill.label,'OFFLINE');
      assert.ok(pill.textWidth<=pill.badgeWidth+1,
        theme+' OFFLINE text should fit inside the coloured badge: '+JSON.stringify(pill));
      assert.ok(pill.badgeRight<=pill.actionsRight+1,
        theme+' OFFLINE badge should fit in its table column: '+JSON.stringify(pill));
      assert.ok(Number.parseFloat(pill.dotWidth)>=6,
        theme+' OFFLINE status dot should remain visible: '+JSON.stringify(pill));
      assert.ok(pill.badgeLeft>=pill.maintenanceRight,
        theme+' OFFLINE status should not overlap maintenance icon: '+JSON.stringify(pill));
    }
    await page.evaluate(()=>{
      document.querySelector('#fleetViewport')?.classList.remove('table-view');
      document.querySelector('#fleet')?.classList.remove('table-view');
    });
    for(const theme of ['dark','light']){
      // Use the real controller theme action: app.js also updates the inline
      // colorScheme style and accessible toggle, not only data-theme.
      await page.evaluate((name)=>{
        if(document.documentElement.dataset.theme!==name)
          document.querySelector('#themeToggle')?.click();
      },theme);
      const result=await page.evaluate(()=>{
        const root=document.documentElement;
        const cards=[...document.querySelectorAll('#summary .ui-stat-card')];
        const printer=document.querySelector('[data-printer-card="design-system-example"]');
        const metric=printer?.querySelector('.ui-metric');
        const sheet=getComputedStyle(root);
        return {
          theme:root.dataset.theme,
          scheme:sheet.colorScheme,
          surface:sheet.getPropertyValue('--ds-surface').trim(),
          text:sheet.getPropertyValue('--ds-text').trim(),
          cards:cards.map(x=>({
            tone:x.dataset.tone,
            label:x.querySelector('.summary-card-label')?.textContent?.trim(),
            count:x.querySelector('b')?.textContent?.trim(),
            background:getComputedStyle(x).backgroundImage,
            bounds:x.getBoundingClientRect().toJSON()
          })),
          printer:printer?.getBoundingClientRect().toJSON(),
          metricBackground:metric&&getComputedStyle(metric).backgroundColor,
          metricText:metric&&getComputedStyle(metric.querySelector('b')).color
        };
      });
      assert.equal(result.theme,theme,'controller has switched to '+theme+' theme');
      assert.equal(result.scheme,theme,'browser computes '+theme+' colour scheme');
      assert.ok(result.surface&&result.text,'theme tokens resolve');
      assert.deepEqual(result.cards.map(x=>x.tone),['neutral','success','working','warning']);
      assert.ok(result.cards.every(x=>x.label&&x.count),
        'summary status labels remain above counts');
      assert.ok(result.printer,'synthetic Preact printer card remains mounted on the dashboard');
      assert.ok(result.metricBackground&&result.metricText,
        'printer metrics have readable themed foreground/background');
      if(captureDir)await page.screenshot({
        path:path.join(captureDir,`dashboard-${theme}-desktop.png`),fullPage:true,
        animations:'disabled'
      });
    }
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>{
      if(document.documentElement.dataset.theme!=='light')
        document.querySelector('#themeToggle')?.click();
    });
    const mobile=await page.evaluate(()=>{
      const cards=[...document.querySelectorAll('#summary .ui-stat-card')];
      return cards.map(x=>x.getBoundingClientRect().toJSON());
    });
    assert.equal(mobile.length,4,'mobile summary retains all four actionable filters');
    assert.ok(mobile.every(b=>b.left>=0&&b.right<=390.5),
      'summary cards do not overflow phone viewport: '+JSON.stringify(mobile));
    if(captureDir)await page.screenshot({
      path:path.join(captureDir,'dashboard-light-mobile.png'),fullPage:true,
      animations:'disabled'
    });
    await page.emulateMedia({reducedMotion:'reduce'});
    const motion=await page.evaluate(()=>{
      const target=document.querySelector('#summary .ui-stat-card');
      const styles=getComputedStyle(target);
      return {animation:styles.animationDuration,transition:styles.transitionDuration};
    });
    assert.ok(motion.transition.split(',').every(s=>Number.parseFloat(s)===0),
      'reduced-motion mode disables decorative card transitions');
    assert.deepEqual(errors,[],'design-system browser interactions must not throw');
  }finally{await context.close();}
}


async function dashboardProductionQueueSmoke(browser, url) {
  const queuedAt = new Date(Date.now() - 47 * 60_000).toISOString();
  const fleet = {
    printers:[
      { id:'room-p1', name:'Room printer', online:true, status:{ status:'idle' } },
      { id:'other-p1', name:'Other printer', online:false }
    ],
    queue:{
      jobs:[
        { id:'room-job', printerId:'room-p1', status:'queued', fileName:'Room job.gcode', queuedAt, waitingReason:'Bed not cleared' },
        { id:'room-review', groupId:'room', status:'needs_review', fileName:'Review job.gcode', waitingReason:'Needs review' },
        { id:'unassigned', status:'queued', fileName:'Unassigned job.gcode' },
        { id:'finished', printerId:'room-p1', status:'completed', fileName:'Finished job.gcode' }
      ],
      bedClearance:[
        { printerId:'room-p1', printerName:'Room printer', finishedAt:queuedAt },
        { printerId:'removed-p1', printerName:'Removed printer', finishedAt:queuedAt }
      ]
    }
  };
  for (const fallback of [false, true]) {
    const context = await browser.newContext({ viewport:{ width:1365, height:900 } });
    try {
      await context.route('**/api/fleet', route => route.fulfill({ json:fleet }));
      await context.route('**/api/queue', route => route.fulfill({ json:fleet.queue }));
      await context.route('**/api/printer-groups', route => route.fulfill({
        json:{ groups:[
          { id:'room', name:'Print room', printerIds:['room-p1'] },
          { id:'empty', name:'Empty room', printerIds:[] }
        ] }
      }));
      await context.route('**/api/events', route => route.fulfill({ contentType:'text/event-stream', body:': fixture\n\n' }));
      if (fallback) await context.route('**/dashboard-preact.js', route => route.abort());
      const page = await context.newPage();
      await page.goto(url + '/');
      if (!fallback) await preactReady(page);
      const panel = page.getByRole('region', { name:'Production queue' });
      const tile = name => panel.getByRole('link', { name:new RegExp(`^${name}`) });
      const group = page.locator('#dashboardGroupFilter');
      await group.waitFor();
      assert.equal(await page.locator('#summary').count(), 1, 'only one Farm overview grid contributes spacing');
      const values = panel.locator('.dashboard-stat-body > b');
      assert.deepEqual(await values.allTextContents(), ['3', '47m', '2', '1']);
      const blockedMeter = tile('Jobs blocked').getByRole('meter', { name:'Share of queued jobs blocked' });
      const bedsMeter = tile('Beds to clear').getByRole('meter', { name:'Share of printers with beds to clear' });
      const assertShare = async (meter, percent, description) => {
        assert.equal(await meter.getAttribute('aria-valuenow'), String(percent));
        assert.equal(await meter.getAttribute('aria-valuetext'), description);
        assert.equal(await meter.locator('span').evaluate(node => node.style.width), percent + '%');
        if (meter === bedsMeter) {
          const ring = tile('Beds to clear').locator('.dashboard-stat-gauge');
          assert.equal(await ring.evaluate(node => Number.parseFloat(node.style.getPropertyValue('--dashboard-stat-angle'))), percent * 3.6);
          assert.match(await ring.evaluate(node => getComputedStyle(node).backgroundImage), /conic-gradient/);
        }
      };
      await assertShare(blockedMeter, 66.7, '2 of 3 queued jobs blocked (66.7%)');
      await assertShare(bedsMeter, 50, '1 of 2 printers with beds to clear (50%)');
      await group.selectOption('empty');
      await assertShare(blockedMeter, 0, 'No queued jobs');
      await assertShare(bedsMeter, 0, 'No printers');
      await group.selectOption('room');
      assert.deepEqual(await values.allTextContents(), ['2', '47m', '2', '1']);
      await assertShare(blockedMeter, 100, '2 of 2 queued jobs blocked (100%)');
      await assertShare(bedsMeter, 100, '1 of 1 printers with beds to clear (100%)');
      await page.locator('#summary [data-dashboard-filter="printing"]').click();
      await page.locator('#dashboardViewToggle').click();
      assert.deepEqual(await values.allTextContents(), ['2', '47m', '2', '1']);
      await assertShare(bedsMeter, 100, '1 of 1 printers with beds to clear (100%)');
      for (const theme of ['dark', 'light']) {
        await page.evaluate(name => {
          if (document.documentElement.dataset.theme !== name) document.querySelector('#themeToggle').click();
        }, theme);
        for (const width of [1365, 390, 320]) {
          await page.setViewportSize({ width, height:900 });
          const gap = await page.evaluate(() =>
            document.querySelector('#dashboardProductionQueueTitle').getBoundingClientRect().top
            - document.querySelector('#summary').getBoundingClientRect().bottom);
          assert.ok(Math.abs(gap - 12) < 1, `Farm overview and Production queue heading are 12px apart at ${width}px`);
          const measureCards = selector => page.locator(selector).evaluateAll(cards => cards.map(card => {
            const gauge = card.querySelector('.dashboard-stat-gauge');
            const icon = gauge.querySelector('svg');
            const value = card.querySelector('.dashboard-stat-body > b');
            const rect = card.getBoundingClientRect();
            const skin = getComputedStyle(card);
            return { background:skin.backgroundImage, geometry:{
              x:rect.x, width:rect.width, minHeight:skin.minHeight, padding:skin.padding, radius:skin.borderRadius,
              ringWidth:gauge.getBoundingClientRect().width, iconWidth:icon?.getBoundingClientRect().width,
              valueSize:getComputedStyle(value).fontSize
            } };
          }));
          const overview = await measureCards('#summary .dashboard-summary-kpi');
          const queue = await measureCards('#dashboardProductionMetrics .dashboard-summary-kpi');
          assert.equal(queue.length, 4);
          for (let index = 0; index < queue.length; index++) {
            assert.deepEqual(queue[index].geometry, overview[index].geometry, `dashboard card geometry in ${theme} at ${width}px`);
            assert.equal(queue[index].background, overview[0].background, 'queue links share the unselected overview gradient');
          }
        }
      }
      await page.setViewportSize({ width:1365, height:900 });
      const rows = () => panel.getByRole('link').evaluateAll(nodes => new Set(nodes.map(node => node.offsetTop)).size);
      assert.equal(await rows(), 1, 'the four production tiles share one desktop row');
      await page.setViewportSize({ width:390, height:900 });
      assert.equal(await rows(), 2, 'the production tiles wrap into two mobile rows');
      const active = page.locator('#queueActiveList');
      for (const [label, jobs, beds] of [
        ['Queued jobs', ['room-job', 'room-review'], 0],
        ['Oldest queued job', ['room-job'], 0],
        ['Jobs blocked', ['room-job', 'room-review'], 0],
        ['Beds to clear', [], 1]
      ]) {
        await tile(label).click();
        await page.locator('#queuePrinterScope').getByText('Print room').waitFor();
        await page.locator('#queueSummary').getByText(label, { exact:true }).waitFor();
        assert.deepEqual((await active.locator('[data-queue-job]').evaluateAll(nodes => nodes.map(node => node.dataset.queueJob))).sort(), jobs);
        assert.equal(await active.locator('[data-bed-clearance-printer]').count(), beds);
        await page.goBack();
        await panel.waitFor();
      }
    } finally {
      await context.close();
    }
  }
  console.log('Chromium: production queue tiles, group scope and filtered links PASS');
}

async function dashboardBedClearanceLayoutSmoke(browser,url) {
  for (const fallback of [false,true]) {
    const context=await browser.newContext({viewport:{width:2000,height:1000}});
    const fileName='Screen Mounts x4 FF ASA '+ 'long-filename-'.repeat(12) + '.gcode';
    const queue={jobs:[],bedClearance:[{printerId:'clearance-p1',fileName,jobStatus:'completed'}]};
    const printers=Array.from({length:5},(_,index)=>({
      id:`clearance-p${index+1}`,name:`A5M-Pro${index+1}`,host:'127.0.0.1',
      model:'Adventurer 5M Pro',adapterType:'flashforge-ad5m',online:index!==0,
      status:{status:'idle',fileName:index===0 ? fileName : '',progress:index===0 ? 100 : 0,
        nozzle:{actual:49,target:0},bed:{actual:49,target:0}}
    }));
    let confirmations=0;
    try {
      await context.route('**/api/fleet',route=>route.fulfill({json:{printers,queue}}));
      await context.route('**/api/queue',route=>route.fulfill({json:queue}));
      await context.route('**/api/events',route=>route.fulfill({contentType:'text/event-stream',body:': fixture\n\n'}));
      await context.route('**/api/queue/bed-clearance/clearance-p1',route=>{
        assert.equal(route.request().method(),'POST');
        confirmations++;
        queue.bedClearance=[];
        return route.fulfill({json:{queue}});
      });
      if(fallback)await context.route('**/dashboard-preact.js',route=>route.abort());
      const page=await context.newPage();
      await page.goto(url+'/');
      if(!fallback)await preactReady(page);
      const card=page.locator('[data-printer-card="clearance-p1"]');
      await card.locator('.bed-clearance-strip').waitFor({state:'visible'});
      await card.locator('[data-bed-clearance-summary]').getByText(fileName+' finished · queue paused',{exact:true}).waitFor();
      const measure=()=>card.evaluate(node=>{
        const box=node.getBoundingClientRect();
        return {left:box.left,width:box.width,right:box.right,children:[...node.querySelectorAll(
          '.card-head,.printer-image-slot,.bed-clearance-strip,.card-body,.card-footer,.metric,.progress,[data-open],[data-bed-cleared-card]'
        )].filter(child=>child.getClientRects().length).map(child=>{
          const bounds=child.getBoundingClientRect();
          return {element:child.className || child.tagName,left:bounds.left,right:bounds.right};
        })};
      });
      const assertContained=async label=>{
        const bounds=await measure();
        for(const child of bounds.children) {
          assert.ok(child.left>=bounds.left-1 && child.right<=bounds.right+1,
            `${label}: ${JSON.stringify({card:bounds,child})}`);
        }
        return bounds;
      };
      for(const theme of ['dark','light']) {
        await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
        for(const width of [2000,1800,1365,760,390,320]) {
          await page.setViewportSize({width,height:1000});
          await assertContained(`bed clearance ${fallback ? 'fallback' : 'Preact'} ${theme} ${width}px`);
        }
      }
      await page.setViewportSize({width:2000,height:1000});
      const before=await assertContained('before clearing bed');
      page.once('dialog',dialog=>dialog.accept());
      await card.locator('[data-bed-cleared-card]').click();
      await card.locator('.bed-clearance-strip').waitFor({state:'hidden'});
      const after=await assertContained('after clearing bed');
      assert.equal(confirmations,1);
      assert.ok(Math.abs(before.width-after.width)<1,'clearing a bed must not change card width');
      assert.ok(Math.abs(before.left-after.left)<1,'clearing a bed must not move the card horizontally');
    } finally {
      await context.close();
    }
  }
  console.log('Chromium: long bed-clearance banners stay within cards in both renderers PASS');
}

async function dashboardPhase3Smoke(browser,url) {
  console.log('Chromium: Phase 3 dashboard hierarchy, filters, card/table and mobile layout');
  const context=await browser.newContext({viewport:{width:1365,height:900}});
  await context.route('**/api/fleet/history', (route) => {
    const endAt = Date.now();
    return route.fulfill({json:{endAt,samples:[
      {at:endAt - 300000, all:12, online:9, printing:3, attention:3},
      {at:endAt, all:12, online:10, printing:5, attention:2}
    ]}});
  });
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',(error)=>errors.push(error.message));
  await context.route('**/api/events',(route)=>route.fulfill({
    status:200,headers:{'content-type':'text/event-stream'},
    body:': dashboard visual fixture\\n\\n'
  }));
  const captureDir=process.env.PFC_VISUAL_CAPTURE_DIR
    ? path.resolve(process.env.PFC_VISUAL_CAPTURE_DIR) : null;
  if(captureDir)await fs.mkdir(captureDir,{recursive:true});
  try{
    await page.goto(url+'/',{waitUntil:'load'});
    await preactReady(page);
    await page.locator('.dashboard-hero-copy h2').getByText('Farm overview').waitFor();
    await page.waitForFunction(()=>document.querySelectorAll('#summary .dashboard-stat-detail').length===4);
    assert.equal(await page.locator('#dashboardFleetHeadingRoot h2').innerText(),'Printers');
    const initial=await page.evaluate(()=>({
      stats:[...document.querySelectorAll('#summary [data-dashboard-filter]')].map(n=>n.dataset.dashboardFilter),
      hero:document.querySelector('.dashboard-hero').getBoundingClientRect().toJSON(),
      cards:[...document.querySelectorAll('#summary [data-dashboard-filter]')].map(n=>n.getBoundingClientRect().toJSON()),
      summaries:[...document.querySelectorAll('#summary .dashboard-stat-detail')].map(n=>n.textContent)
    }));
    assert.deepEqual(initial.stats,['all','online','printing','attention']);
    const trends = page.locator('#summary .dashboard-stat-trend');
    await page.setViewportSize({width:1680,height:900});
    await trends.last().waitFor({state:'visible'});
    assert.equal(await trends.count(),3);
    assert.ok(await trends.evaluateAll(nodes => nodes.every(trend => {
      const text = trend.previousElementSibling;
      return trend.getBoundingClientRect().left >= text.querySelector('b').getBoundingClientRect().right;
    })), 'sparklines appear beside the live text on wide tiles');
    await page.setViewportSize({width:500,height:900});
    await trends.last().waitFor({state:'hidden'});
    assert.equal(await page.locator('#summary').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length),2);
    await page.setViewportSize({width:1680,height:900});
    await trends.last().waitFor({state:'visible'});
    await page.setViewportSize({width:1365,height:900});
    assert.equal(initial.summaries.length,4,'every operational metric has useful supporting context');
    assert.ok(initial.hero.width>600,'hero fills the available workspace');
    assert.ok(Math.max(...initial.cards.map(n=>n.top))-Math.min(...initial.cards.map(n=>n.top))<=1,
      'all four summary cards align on desktop');
    await page.evaluate(()=>{
      const state={counts:{all:12,online:10,printing:1,attention:2},
        activeFilter:'all',groups:[],groupId:'',viewMode:'cards'};
      window.__PFC_DASHBOARD_STATE__=state;
      window.dispatchEvent(new CustomEvent('pfc:dashboard-state',{detail:state}));
    });
    await page.waitForFunction(()=>document.querySelector('#summary [data-dashboard-filter="all"] b')?.textContent==='12'
      &&document.querySelector('#dashboardFleetHeadingRoot [data-dashboard-fleet-summary]')?.textContent?.includes('12'));
    // Dashboard summary cards match Analytics outline ring styling, using
    // measured group ratios rather than arbitrary fill amounts or fake trends.
    const measurements=await page.evaluate(()=>{
      const cards=[...document.querySelectorAll('#summary .dashboard-summary-kpi')];
      return cards.map(card=>({
        key:card.dataset.dashboardFilter,
        count:card.querySelector('.dashboard-stat-body > b')?.textContent,
        svg:card.querySelector('.dashboard-stat-icon svg'),
        gauge:card.querySelector('.dashboard-stat-gauge'),
        meter:card.querySelector('.dashboard-stat-meter'),
        accent:card.querySelector('.dashboard-stat-accent')
      })).map(row=>({
        key:row.key,count:row.count,
        hasSvg:!!row.svg,
        stroke:row.svg?.getAttribute('stroke'),
        size:row.gauge?.getBoundingClientRect().width,
        gaugeColor:row.gauge && getComputedStyle(row.gauge).backgroundImage,
        gaugeBackground:row.gauge && getComputedStyle(row.gauge).backgroundColor,
        meter:row.meter?.getAttribute('aria-valuenow') ?? null,
        hasAccent:!!row.accent
      }));
    });
    assert.deepEqual(measurements.map(row=>row.key),['all','online','printing','attention']);
    assert.ok(measurements.every(row=>row.hasSvg&&row.stroke==='currentColor'&&row.size>=50),
      'four Analytics-style outlined circular icons must be visible');
    assert.equal(measurements[0].meter,null,'total printers is a count, not fake 100% progress');
    assert.equal(measurements[1].meter,'83.3');
    assert.equal(measurements[2].meter,'8.3');
    assert.equal(measurements[3].meter,'16.7');
    assert.ok(measurements[0].gaugeBackground &&
      measurements.slice(1).every(row=>row.gaugeColor?.includes('conic-gradient')),
      'decorative total-printer ring and measured status rings must both render');
    // A zero-attention state is a success (green check), not a warning.
    await page.evaluate(()=>{
      const state={counts:{all:12,online:10,printing:1,attention:0},
        activeFilter:'all',groups:[],groupId:'',viewMode:'cards'};
      window.__PFC_DASHBOARD_STATE__=state;
      window.dispatchEvent(new CustomEvent('pfc:dashboard-state',{detail:state}));
    });
    await page.waitForFunction(()=>document.querySelector('#summary [data-dashboard-filter="attention"]')?.dataset.tone==='success');
    assert.equal(await page.locator('#summary [data-dashboard-filter="attention"] .dashboard-stat-meter').getAttribute('aria-valuenow'),'0');
    // Empty fleet: show neutral decorative circles and no invented percentages.
    await page.evaluate(()=>{
      const state={counts:{all:0,online:0,printing:0,attention:0},
        activeFilter:'all',groups:[],groupId:'',viewMode:'cards'};
      window.__PFC_DASHBOARD_STATE__=state;
      window.dispatchEvent(new CustomEvent('pfc:dashboard-state',{detail:state}));
    });
    await page.waitForFunction(()=>document.querySelectorAll('#summary .dashboard-stat-gauge-neutral').length===4);
    assert.equal(await page.locator('#summary .dashboard-stat-meter').count(),0);
    // Restore the real-count fixture for click and theme regression checks.
    await page.evaluate(()=>{
      const state={counts:{all:12,online:10,printing:1,attention:2},
        activeFilter:'all',groups:[],groupId:'',viewMode:'cards'};
      window.__PFC_DASHBOARD_STATE__=state;
      window.dispatchEvent(new CustomEvent('pfc:dashboard-state',{detail:state}));
    });
    await page.waitForFunction(()=>document.querySelector('#summary [data-dashboard-filter="attention"]')?.dataset.tone==='warning');
    // The dashboard summary text always remains beside its ring, including
    // narrow two-column layouts. This checks real rendered positions rather
    // than assuming a flex/grid declaration alone prevents stacking.
    for(const width of [1365,900,620,390,320]){
      await page.setViewportSize({width,height:900});
      const layout=await page.evaluate(()=>{
        const rect=(node)=>node.getBoundingClientRect();
        return [...document.querySelectorAll('#summary .dashboard-summary-kpi')].map(card=>{
          const icon=rect(card.querySelector('.dashboard-stat-gauge'));
          const text=rect(card.querySelector('.dashboard-stat-body'));
          const outer=rect(card);
          return {
            key:card.dataset.dashboardFilter,
            icon:{left:icon.left,right:icon.right,top:icon.top,bottom:icon.bottom},
            text:{left:text.left,right:text.right,top:text.top,bottom:text.bottom},
            card:{left:outer.left,right:outer.right,top:outer.top,bottom:outer.bottom},
            grid:getComputedStyle(card).gridTemplateColumns,
            number:card.querySelector('.dashboard-stat-body > b')?.textContent
          };
        });
      });
      assert.equal(layout.length,4,'all four dashboard filters render at '+width+'px');
      for(const row of layout){
        assert.ok(row.text.left>=row.icon.right+3,
          'label, count and bar must stay to the RIGHT of icon at '+width+'px: '+JSON.stringify(row));
        assert.ok(row.icon.top<row.text.bottom && row.icon.bottom>row.text.top,
          'summary text must remain beside (not below) icon at '+width+'px: '+JSON.stringify(row));
        assert.ok(row.text.right<=row.card.right-6,
          'summary text must fit within its card at '+width+'px: '+JSON.stringify(row));
        assert.ok(row.card.left>=-1 && row.card.right<=width+1,
          'summary cards must not overflow '+width+'px viewport: '+JSON.stringify(row));
        assert.ok(row.grid.includes('px'),'status card must use explicit column geometry');
      }
    }
    await page.setViewportSize({width:1365,height:900});
    await page.evaluate(()=>{
      window.__PFC_PHASE3_ACTIONS__=[];
      window.addEventListener('pfc:dashboard-action',(event)=>{
        window.__PFC_PHASE3_ACTIONS__.push(event.detail);
      });
    });
    await page.locator('#summary [data-dashboard-filter="attention"]').click();
    assert.ok((await page.evaluate(()=>window.__PFC_PHASE3_ACTIONS__))
      .some(event=>event.type==='filter'&&event.value==='attention'),
      'summary stat uses controller filter event');
    // A legacy bottom margin on the group filter previously raised both the
    // "Printer group" heading and its select above the two switch controls.
    // Exercise a visible printer group, not the default hidden filter.
    await page.evaluate(()=>{
      const state={...window.__PFC_DASHBOARD_STATE__,
        groups:[{id:'alignment-fixture',name:'Alignment fixture',printerCount:2}],
        groupId:''};
      window.__PFC_DASHBOARD_STATE__=state;
      window.dispatchEvent(new CustomEvent('pfc:dashboard-state',{detail:state}));
    });
    await page.locator('#dashboardGroupFilterBar:not(.hidden) #dashboardGroupFilter').waitFor();
    for (const width of [1920,1512,1365,1280]) {
      await page.setViewportSize({width,height:900});
      const controls=await page.evaluate(()=>{
        const rect=selector=>{
          const r=document.querySelector(selector).getBoundingClientRect();
          return {top:r.top,left:r.left,right:r.right,height:r.height};
        };
        return {
          labels:[
            rect('#dashboardGroupFilterBar label'),
            rect('.dashboard-hero .dashboard-view-control:not(.dashboard-operations-control) .dashboard-view-label'),
            rect('.dashboard-hero .dashboard-operations-control .dashboard-view-label')
          ],
          fields:[
            rect('#dashboardGroupFilter'),
            rect('#dashboardViewToggle'),
            rect('#farmOperationsToggle')
          ],
          groupMargin:getComputedStyle(document.querySelector('#dashboardGroupFilterBar')).marginBottom
        };
      });
      assert.equal(controls.groupMargin,'0px','legacy group-filter bottom spacing must not shift the Dashboard row');
      assert.ok(Math.max(...controls.labels.map(r=>r.top))-Math.min(...controls.labels.map(r=>r.top))<=2,
        'all three Dashboard field headings must align at '+width+'px: '+JSON.stringify(controls));
      assert.ok(Math.max(...controls.fields.map(r=>r.top))-Math.min(...controls.fields.map(r=>r.top))<=2,
        'group dropdown and both switches must align vertically at '+width+'px: '+JSON.stringify(controls));
    }
    await page.setViewportSize({width:1365,height:900});
    // Farm operations must live on the Dashboard, never in shell navigation.
    assert.equal(await page.locator('#batchModeBtn, #batchModeMenuBtn, #topbarOverflow').count(), 0);
    const operations=page.locator('#farmOperationsToggle');
    assert.equal(await operations.getAttribute('role'),'switch');
    assert.equal(await operations.getAttribute('aria-checked'),'false');
    await operations.click();
    await page.waitForFunction(()=>document.querySelector('#farmOperationsToggle')?.getAttribute('aria-checked')==='true'
      && !document.querySelector('#batchToolbar')?.classList.contains('hidden')
      && document.querySelector('#fleet')?.classList.contains('selection-mode'));
    await operations.click();
    await page.waitForFunction(()=>document.querySelector('#farmOperationsToggle')?.getAttribute('aria-checked')==='false'
      && document.querySelector('#batchToolbar')?.classList.contains('hidden')
      && !document.querySelector('#fleet')?.classList.contains('selection-mode'));
    const toggle=page.locator('#dashboardViewToggle');
    await toggle.click();
    await page.waitForFunction(()=>document.querySelector('#fleetViewport')?.classList.contains('table-view')
      &&document.querySelector('#dashboardFleetHeadingRoot [data-dashboard-current-view]')?.textContent==='Table view');
    await toggle.click();
    await page.waitForFunction(()=>!document.querySelector('#fleetViewport')?.classList.contains('table-view')
      &&document.querySelector('#dashboardFleetHeadingRoot [data-dashboard-current-view]')?.textContent==='Card view');
    for(const theme of ['dark','light']){
      await page.evaluate((name)=>{
        if(document.documentElement.dataset.theme!==name)
          document.querySelector('#themeToggle')?.click();
      },theme);
      const info=await page.evaluate(()=>{
        const card=document.querySelector('#summary .ui-stat-card');
        const head=document.querySelector('.dashboard-hero-copy h2');
        return {
          colorScheme:getComputedStyle(document.documentElement).colorScheme,
          statBackground:getComputedStyle(card).backgroundImage,
          statBorder:getComputedStyle(card).borderTopColor,
          headColor:getComputedStyle(head).color,
          detailColor:getComputedStyle(document.querySelector('#summary .dashboard-stat-detail')).color,
          switches:['#themeToggle', '#dashboardViewToggle', '#farmOperationsToggle'].map(selector => {
            const control = document.querySelector(selector);
            const style = getComputedStyle(control);
            const track = control.querySelector('.ui-switch-track');
            return [style.borderRadius, style.backgroundColor, style.borderColor, track.offsetWidth, track.offsetHeight];
          })
        };
      });
      assert.equal(info.colorScheme,theme);
      assert.ok(info.statBackground!=='none'&&info.statBorder&&info.headColor&&info.detailColor);
      assert.deepEqual(info.switches.slice(1), [info.switches[0], info.switches[0]],
        'both Dashboard switches use the Light/Dark pill in each theme');
      if(captureDir)await page.screenshot({path:path.join(captureDir,`dashboard-phase3-${theme}-desktop.png`),
        animations:'disabled',fullPage:true});
    }
    await page.setViewportSize({width:390,height:844});
    const mobile=await page.evaluate(()=>({
      hero:document.querySelector('.dashboard-hero').getBoundingClientRect().toJSON(),
      cards:[...document.querySelectorAll('#summary [data-dashboard-filter]')].map(n=>n.getBoundingClientRect().toJSON()),
      view:document.querySelector('#dashboardViewToggle').getBoundingClientRect().toJSON(),
      ops:document.querySelector('#farmOperationsToggle').getBoundingClientRect().toJSON(),
      heading:document.querySelector('#dashboardFleetHeadingRoot').getBoundingClientRect().toJSON()
    }));
    assert.ok(mobile.cards.every(r=>r.left>=-1&&r.right<=391),
      'summary cards remain inside a 390px phone viewport');
    assert.ok(mobile.view.left>=0&&mobile.view.right<=391,'dashboard view switch stays visible on mobile');
    assert.ok(mobile.ops.left>=0&&mobile.ops.right<=391,'Farm operations switch stays visible on mobile');
    assert.ok(mobile.heading.left>=0&&mobile.heading.right<=391);
    if(captureDir)await page.screenshot({path:path.join(captureDir,'dashboard-phase3-light-mobile.png'),
      animations:'disabled',fullPage:true});
    assert.deepEqual(errors,[]);
  }finally{await context.close();}
}

// Validate actual compact Dashboard table geometry on MacBook CSS viewports.
// Use a standalone DOM fixture so telemetry/Preact cannot replace the row
// while viewport measurements run; all selectors are the production classes.
async function dashboardCompactTableSmoke(browser,url) {
  console.log('Chromium: Dashboard table fits laptop widths with visible Actions');
  const context=await browser.newContext({viewport:{width:1512,height:900}});
  const page=await context.newPage();
  try {
    await page.goto(url+'/',{waitUntil:'load'});
    await preactReady(page);
    await page.evaluate(()=>{
      const fixture=document.createElement('div');
      fixture.id='pfcDashboardTableWidthFixture';
      fixture.className='fleet-viewport table-view';
      const headers=['Printer','Status','Current job','Progress','Nozzle','Bed',
        'Layer','Remaining','Filament','Last seen','Actions'];
      fixture.innerHTML=`
        <div class="fleet-table-header">
          ${headers.map(title=>'<span>'+title+'</span>').join('')}
        </div>
        <section class="fleet table-view"><article class="card">
          <div class="card-head">
            <div class="card-title-area"><h3>Production printer 001</h3></div>
            <div class="card-head-actions">
              <button class="maintenance-status-icon-button" aria-label="Maintenance">⚙</button>
              <span class="badge">OFFLINE</span>
            </div>
          </div>
          <div class="printer-image-slot"><div class="dashboard-filament-overlay">ASA</div></div>
          <div class="card-body">
            <div class="job"><span class="job-name">Large production batch</span></div>
            <div class="progress"><span></span></div>
            <div class="metrics">
              <div class="metric"><span>Nozzle</span><b>250°C</b></div>
              <div class="metric"><span>Bed</span><b>95°C</b></div>
              <div class="metric"><span>Layer</span><b>120/250</b></div>
              <div class="metric"><span>Remaining</span><b>1h 42m</b></div>
            </div>
            <div class="health-line"><span>Seen 2s ago</span></div>
          </div>
          <div class="card-footer"><div class="card-footer-actions">
            <button type="button">Pause</button>
            <button type="button">Open printer</button>
          </div></div>
        </article></section>`;
      document.querySelector('#fleetViewport').before(fixture);
    });
    const scenarios=[
      {width:1920,cols:11},{width:1512,cols:11},{width:1440,cols:9},
      {width:1365,cols:9},{width:1280,cols:9},{width:1200,cols:8},
      {width:1100,cols:6},{width:900,cols:6},{width:760,cols:5},
      {width:560,cols:3},{width:390,cols:3},{width:320,cols:2}
    ];
    for (const {width,cols} of scenarios){
      await page.setViewportSize({width,height:900});
      const layout=await page.evaluate(()=>{
        const container=document.querySelector('#pfcDashboardTableWidthFixture');
        const header=container.querySelector('.fleet-table-header');
        const row=container.querySelector('.fleet.table-view .card');
        const actions=row.querySelector('.card-footer-actions');
        const rect=(el)=>el.getBoundingClientRect();
        const heads=[...header.children].filter(el=>getComputedStyle(el).display!=='none');
        const cells=[
          row.querySelector('.card-title-area'),row.querySelector('.card-head-actions'),
          row.querySelector('.job'),row.querySelector('.progress'),
          ...row.querySelectorAll('.metric'),
          row.querySelector('.printer-image-slot'),row.querySelector('.health-line'),
          actions
        ].filter(el=>getComputedStyle(el).display!=='none');
        return {container:rect(container).toJSON(),header:rect(header).toJSON(),
          row:rect(row).toJSON(),actions:rect(actions).toJSON(),
          clientWidth:container.clientWidth,scrollWidth:container.scrollWidth,
          visibleHeaders:heads.map(el=>el.textContent),
          headerColumns:heads.map(el=>rect(el).toJSON()),
          cellColumns:cells.map(el=>rect(el).toJSON()),
          buttonWidths:[...actions.querySelectorAll('button')].map(el=>({
            scroll:el.scrollWidth,client:el.clientWidth
          }))
        };
      });
      assert.equal(layout.visibleHeaders.length,cols,'expected column density at '+width+'px');
      assert.equal(layout.visibleHeaders.at(-1),'Actions','Actions must remain in final visible column');
      assert.ok(layout.scrollWidth<=layout.clientWidth+2,
        'Dashboard table must fit viewport at '+width+'px: '+JSON.stringify(layout));
      assert.ok(layout.actions.right<=layout.container.right+2 &&
        layout.actions.left>=layout.container.left-2,
        'Action buttons must stay onscreen at '+width+'px: '+JSON.stringify(layout));
      assert.equal(layout.headerColumns.length,layout.cellColumns.length,
        'heading and cell visibility must match at '+width+'px: '+JSON.stringify(layout));
      for(let col=0;col<layout.headerColumns.length;col++){
        const h=layout.headerColumns[col],cell=layout.cellColumns[col];
        // Progress is intentionally an inset bar (7px side margins) rather
        // than an edge-aligned text cell. Test that it fits its grid track.
        if(layout.visibleHeaders[col]==='Progress'){
          assert.ok(cell.left>=h.left-1&&cell.right<=h.right+1,
            'progress bar stays inside its grid track at '+width+'px: '+JSON.stringify(layout));
        }else{
          assert.ok(Math.abs(h.left-cell.left)<=2,
            'header/data cell column alignment '+col+' at '+width+'px: '+JSON.stringify(layout));
        }
      }
      assert.ok(layout.buttonWidths.every(({scroll,client})=>scroll<=client+2),
        'both action buttons must fit their labels at '+width+'px: '+JSON.stringify(layout));
    }
    console.log('Chromium: compact Dashboard table widths and Actions PASS');
  } finally { await context.close(); }
}

async function workspaceShellSmoke(browser,url) {
  console.log('Chromium: breadcrumb-free workspace, sidebar and mobile navigation');
  const context=await browser.newContext({viewport:{width:1365,height:900}});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',(error)=>errors.push(error.message));
  const captureDir=process.env.PFC_VISUAL_CAPTURE_DIR
    ? path.resolve(process.env.PFC_VISUAL_CAPTURE_DIR) : null;
  if(captureDir)await fs.mkdir(captureDir,{recursive:true});
  await context.route('**/api/events',(route)=>route.fulfill({
    status:200,headers:{'content-type':'text/event-stream'},
    body:': shell fixture\\n\\n'
  }));
  try {
    await page.goto(url+'/reports',{waitUntil:'load'});
    await preactReady(page);
    assert.equal(await page.locator('#workspaceTrailRoot, .workspace-trail-root, [aria-label="Breadcrumb"]').count(),0,
      'breadcrumb elements must be absent in all route states');
    const reportContext=await page.evaluate(()=>({
      title:document.querySelector('#topbarContextTitle')?.textContent,
      subtitle:document.querySelector('#topbarContextSubtitle')?.textContent,
      pageTitle:document.querySelector('#reportingDialog .ui-page-title')?.textContent
    }));
    assert.equal(reportContext.title,'Farm management');
    assert.equal(reportContext.subtitle,'Review farm performance, material costs and selling prices');
    assert.equal(reportContext.pageTitle,'Reports & finance');
    assert.equal(await page.locator('#reportsBtn').getAttribute('aria-current'),'page',
      'active navigation item has current-page semantics');
    assert.equal(await page.locator('.sidebar-section-label').count(),2,
      'operations and farm management are visually grouped');
    assert.ok(await page.locator('.sidebar-nav .sidebar-icon svg').count()>=9,
      'main sidebar uses consistently sized SVG navigation icons');
    assert.equal(await page.locator('#controllerSidebar').evaluate(n=>n.inert),false,
      'desktop navigation is always available');
    await page.locator('[data-dashboard-home]').click();
    await page.waitForFunction(()=>location.pathname==='/'&&document.body.dataset.route==='/' &&
      document.querySelector('#topbarContextTitle')?.textContent==='Dashboard');
    assert.equal(await page.locator('[data-dashboard-home]').getAttribute('aria-current'),'page',
      'sidebar routes users back to Dashboard');
    assert.equal(await page.locator('#topbarContextSubtitle').textContent(),
      'Monitor and manage your print farm');
    assert.equal(await page.locator('#workspaceTrailRoot, .workspace-trail-root').count(),0);
    await page.goBack();
    await page.waitForFunction(()=>location.pathname==='/reports'&&document.body.dataset.route==='/reports' &&
      document.querySelector('#topbarContextTitle')?.textContent==='Farm management');
    assert.equal(await page.locator('#reportsBtn').getAttribute('aria-current'),'page',
      'browser back preserves current sidebar state');
    await page.goForward();
    await page.waitForFunction(()=>location.pathname==='/'&&document.body.dataset.route==='/');
    assert.equal(await page.locator('#topbarContextTitle').textContent(),'Dashboard');
    assert.equal(await page.locator('#workspaceTrailRoot, .workspace-trail-root').count(),0);
    const compactTopbar=await page.evaluate(()=>({
      height:document.querySelector('.modern-topbar').getBoundingClientRect().height,
      mainTopGap:Number.parseFloat(getComputedStyle(document.querySelector('body > main')).paddingTop)
    }));
    assert.ok(compactTopbar.height>=60&&compactTopbar.height<=76,
      'topbar height must stay compact when breadcrumbs are removed');
    assert.equal(compactTopbar.mainTopGap,18,'every desktop route uses the same topbar-to-heading spacing');
    const desktop=await page.evaluate(()=>({
      sidebar:document.querySelector('#controllerSidebar').getBoundingClientRect().toJSON(),
      header:document.querySelector('.modern-topbar').getBoundingClientRect().toJSON(),
      main:document.querySelector('body > main').getBoundingClientRect().toJSON()
    }));
    assert.ok(desktop.sidebar.width>=215&&desktop.sidebar.width<=275,
      'desktop sidebar retains practical width');
    assert.ok(desktop.main.left>=desktop.sidebar.right-2,'workspace does not overlap fixed sidebar');
    assert.ok(desktop.header.left>=desktop.sidebar.right-2,'header aligns with workspace');
    // Queue and Library badges must retain identical pill geometry for one,
    // two and three digits, including when both counters appear together.
    const verifySidebarBadges=async (where) => page.evaluate((where) => {
      const queue=document.querySelector('#queueButtonCount');
      const library=document.querySelector('#libraryButtonCount');
      if (!queue || !library) throw new Error('Missing sidebar counters');
      const initial=[queue,library].map(el=>({
        text:el.textContent,hidden:el.classList.contains('hidden'),title:el.title
      }));
      const oldTheme=document.documentElement.dataset.theme;
      const measurements=[];
      for (const theme of ['dark','light']) {
        document.documentElement.dataset.theme=theme;
        for(const counts of [['3','19'],['125','7'],['999','999+']]) {
          [queue,library].forEach((el,i)=>{
            el.classList.remove('hidden');
            el.textContent=counts[i];
          });
          measurements.push({where,theme,counts,items:[queue,library].map(el=>{
            const rect=el.getBoundingClientRect();
            const css=getComputedStyle(el);
            return {width:rect.width,height:rect.height,right:rect.right,
              clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,
              radius:css.borderRadius,numerals:css.fontVariantNumeric};
          })});
        }
      }
      [queue,library].forEach((el,i)=>{
        el.textContent=initial[i].text;
        el.title=initial[i].title;
        el.classList.toggle('hidden',initial[i].hidden);
      });
      if (oldTheme) document.documentElement.dataset.theme=oldTheme;
      else delete document.documentElement.dataset.theme;
      return measurements;
    },where);
    const assertSidebarBadges=(measurements)=>{
      for(const scenario of measurements){
        for(const item of scenario.items){
          assert.equal(item.width,48,scenario.where+' '+scenario.theme+' badge width '+scenario.counts);
          assert.equal(item.height,24,scenario.where+' '+scenario.theme+' badge height '+scenario.counts);
          assert.equal(item.radius,'999px','sidebar uses standard pill rounding');
          assert.match(item.numerals,/tabular-nums/,'counts should use tabular numerals');
          assert.ok(item.scrollWidth<=item.clientWidth+1,
            'badge text must fit inside 48px: '+JSON.stringify(scenario));
        }
        assert.ok(Math.abs(scenario.items[0].right-scenario.items[1].right)<=1,
          'Queue and Library badges must align vertically: '+JSON.stringify(scenario));
      }
    };
    assertSidebarBadges(await verifySidebarBadges('desktop'));
    if(captureDir){
      await page.screenshot({path:path.join(captureDir,'workspace-dark-desktop.png'),
        animations:'disabled',fullPage:true});
      await page.locator('#themeToggle').click();
      await page.screenshot({path:path.join(captureDir,'workspace-light-desktop.png'),
        animations:'disabled',fullPage:true});
    }
    await page.setViewportSize({width:390,height:844});
    await page.reload({waitUntil:'load'});
    await preactReady(page);
    const toggle=page.locator('#sidebarToggle');
    assert.ok(await toggle.isVisible(),'mobile navigation toggle is available');
    assert.equal(await page.locator('#controllerSidebar').evaluate(n=>n.inert),true,
      'closed offscreen mobile navigation is inert');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    assert.equal(await page.locator('body').evaluate(n=>n.classList.contains('sidebar-open')),true);
    assert.equal(await page.locator('#controllerSidebar').evaluate(n=>n.inert),false);
    assert.ok(await page.locator('.sidebar-item.active').evaluate(el=>document.activeElement===el),
      'drawer autofocuses active navigation for keyboard users');
    assertSidebarBadges(await verifySidebarBadges('mobile drawer'));
    if(captureDir)await page.screenshot({path:path.join(captureDir,'workspace-light-mobile-drawer.png'),
      animations:'disabled',fullPage:true});
    await page.locator('#reportsBtn').click();
    await page.waitForFunction(()=>location.pathname==='/reports'
      &&document.body.dataset.route==='/reports');
    assert.equal(await toggle.getAttribute('aria-expanded'),'false',
      'navigation selection closes drawer');
    assert.equal(await page.locator('#controllerSidebar').evaluate(n=>n.inert),true);
    await toggle.click();
    await page.keyboard.press('Escape');
    assert.equal(await toggle.getAttribute('aria-expanded'),'false','Escape closes drawer');
    assert.ok(await toggle.evaluate(el=>document.activeElement===el),'Escape returns focus to menu toggle');
    await toggle.click();
    // Wait for the real painted backdrop before a pointer dismissal. Forcing
    // clicks through the opening transition can target underlying content.
    await page.waitForFunction(()=>{
      const backdrop=document.querySelector('#sidebarBackdrop');
      return backdrop && Number.parseFloat(getComputedStyle(backdrop).opacity)>=.98
        && getComputedStyle(backdrop).visibility==='visible';
    });
    await page.mouse.click(370,430);
    await page.waitForFunction(()=>document.querySelector('#sidebarToggle')?.getAttribute('aria-expanded')==='false');
    assert.equal(await toggle.getAttribute('aria-expanded'),'false','backdrop closes drawer');
    await toggle.click();
    await page.locator('.sidebar-quick-add').click();
    await page.locator('#addPrinterDialog[open]').waitFor({state:'visible'});
    assert.equal(await toggle.getAttribute('aria-expanded'),'false',
      'quick add uses existing add printer dialog and closes navigation');
    await page.keyboard.press('Escape');
    assert.deepEqual(errors,[],'new shell interactions must not produce page errors');
  }finally {await context.close();}
}

async function workspaceHeadingSmoke(page,url) {
  console.log('Chromium: shared page heading visual contract across all main routes');
  const headingStyle=async(selector)=>page.evaluate((selector)=>{
    const wrapper=document.querySelector(selector);
    if(!wrapper)throw new Error('Missing page heading: '+selector);
    const eyebrow=wrapper.querySelector('.ui-page-eyebrow');
    const title=wrapper.querySelector('.ui-page-title');
    const description=wrapper.querySelector('.ui-page-description');
    if(!eyebrow||!title||!description)throw new Error('Incomplete page heading '+selector);
    function metrics(el){
      const css=getComputedStyle(el);
      return {
        fontFamily:css.fontFamily,
        fontSize:css.fontSize,
        fontWeight:css.fontWeight,
        lineHeight:css.lineHeight,
        letterSpacing:css.letterSpacing,
        color:css.color,
        marginTop:css.marginTop,
        marginBottom:css.marginBottom
      };
    }
    return {
      eyebrow:metrics(eyebrow),title:metrics(title),description:metrics(description),
      eyebrowText:eyebrow.textContent.trim(),
      headingText:title.textContent.trim()
    };
  },selector);
  for(const theme of ['dark','light']){
    await page.goto(url+'/',{waitUntil:'load'});
    await preactReady(page);
    await page.evaluate((name)=>{
      if(document.documentElement.dataset.theme!==name)
        document.querySelector('#themeToggle')?.click();
    },theme);
    const expected=await headingStyle('.dashboard-hero.ui-page-heading');
    assert.equal(expected.headingText,'Farm overview');
    for(const [route,id] of routes.filter(([route,id])=>Boolean(id))){
      await page.goto(url+route,{waitUntil:'load'});
      await preactReady(page);
      await page.waitForFunction((id)=>document.getElementById(id)?.hidden===false,id);
      const actual=await headingStyle('#'+id+' .dialog-head.ui-page-heading');
      for(const part of ['eyebrow','title','description']){
        assert.deepEqual(actual[part],expected[part],
          theme+' '+route+' '+part+' style must match Dashboard heading');
      }
      assert.ok(actual.headingText,'route page must retain its own title: '+route);
      assert.ok(actual.eyebrowText,'route page must retain its category: '+route);
      const groupRoutes=['/maintenance','/groups','/reports','/alerts','/backup','/diagnostics'];
      const workspaceTitles={'/printer-map':'Printer map','/queue':'Queue & history','/library':'Print library','/licence':'Licence'};
      const topbarTitle=(await page.locator('#topbarContextTitle').textContent()).trim();
      const subtitle=(await page.locator('#topbarContextSubtitle').textContent()).trim();
      if(groupRoutes.includes(route)){
        assert.equal(topbarTitle,'Farm management',
          'Farm management sections retain their common topbar title: '+route);
        assert.notEqual(topbarTitle,actual.headingText,'the topbar must not duplicate the page title');
      } else {
        assert.equal(topbarTitle,workspaceTitles[route],'non-management route keeps its own topbar title');
      }
      assert.ok(subtitle.length>0,'route retains its unique descriptive topbar subtitle: '+route);
      const requestedEyebrows={
        '/library':'FARM FILE LIBRARY',
        '/backup':'FARM PROTECTION',
        '/diagnostics':'FARM CONTROLLER DIAGNOSTICS'
      };
      if(Object.hasOwn(requestedEyebrows,route)) {
        assert.equal(actual.eyebrowText,requestedEyebrows[route],
          'blue page eyebrow must use the farm-specific label: '+route);
      }
    }
    // Queue and library own reactive summary elements; they must not
    // disappear when styles are standardised.
    await page.goto(url+'/queue',{waitUntil:'load'});
    await preactReady(page);
    assert.equal(await page.locator('#queueSummary.ui-page-description').count(),1);
    await page.goto(url+'/library',{waitUntil:'load'});
    await preactReady(page);
    assert.equal(await page.locator('#librarySummary.ui-page-description').count(),1);
  }
  // Mobile heading typography must be the same on each page as well.
  await page.setViewportSize({width:390,height:844});
  await page.goto(url+'/',{waitUntil:'load'});
  await preactReady(page);
  const mobile=await headingStyle('.dashboard-hero.ui-page-heading');
  await page.goto(url+'/queue',{waitUntil:'load'});
  await preactReady(page);
  const queueMobile=await headingStyle('#queueDialog .dialog-head.ui-page-heading');
  for(const part of ['eyebrow','title','description'])
    assert.deepEqual(queueMobile[part],mobile[part],
      'mobile queue page '+part+' must match Dashboard');
  await page.setViewportSize({width:1365,height:900});
}

// Phase 4.1: verify that the same real Preact icon-tab treatment is applied
// on all five route pages, rather than just the Printer Details modal.
async function sharedTabNavigationSmoke(page,url) {
  const views=[
    ['/maintenance','maintenanceDialog'],
    ['/groups','printerGroupsDialog'],
    ['/reports','reportingDialog'],
    ['/alerts','alertsDialog'],
    ['/backup','backupRecoveryDialog']
  ];
  const captureDir=process.env.PFC_VISUAL_CAPTURE_DIR
    ? path.resolve(process.env.PFC_VISUAL_CAPTURE_DIR) : null;
  if(captureDir)await fs.mkdir(captureDir,{recursive:true});
  for(const theme of ['dark','light']){
    for(const [route,id] of views){
      await page.setViewportSize({width:1365,height:900});
      await page.goto(url+route,{waitUntil:'load'});
      await preactReady(page);
      await page.waitForFunction((id)=>document.getElementById(id)?.hidden===false,id);
      await page.evaluate((theme)=>{document.documentElement.dataset.theme=theme;},theme);
      const selector='#'+id+' [data-pfc-tabs][role="tablist"]';
      await page.locator(selector+' [role="tab"]').first().waitFor({state:'visible'});
      const state=await page.evaluate((id)=>{
        const nav=document.querySelector('#'+id+' [data-pfc-tabs]');
        const items=[...nav.querySelectorAll('[role="tab"]')];
        const selected=items.filter(tab=>tab.getAttribute('aria-selected')==='true');
        const style=selected[0]?getComputedStyle(selected[0]):null;
        return {
          count:items.length,
          missingIcons:items.filter(tab=>
            !String(getComputedStyle(tab,'::before').maskImage||'').includes('data:image/svg+xml')).length,
          selected:selected.length,
          background:getComputedStyle(nav).backgroundColor,
          activeBackground:style?.backgroundColor,
          textColor:style?.color,
          underlineColor:style?.borderBottomColor,
          underlineWidth:style?.borderBottomWidth
        };
      },id);
      assert.ok(state.count>=2,route+' must have multiple real tabs');
      assert.equal(state.missingIcons,0,route+' all tabs must display local monochrome icons');
      assert.equal(state.selected,1,route+' must have one selected tab');
      assert.equal(state.background,'rgba(0, 0, 0, 0)',route+' navigation rail should be transparent');
      assert.equal(state.activeBackground,'rgba(0, 0, 0, 0)',route+' selected tab should not be filled');
      assert.equal(state.textColor,state.underlineColor,route+' active blue underline should match label');
      assert.ok(parseFloat(state.underlineWidth)>=2,route+' active underline must be visible');
      if(captureDir && (route==='/maintenance'||route==='/backup')){
        await page.screenshot({path:path.join(captureDir,
          'phase4-1-'+id+'-'+theme+'-desktop.png')});
      }
      // Existing page-specific keyboard navigation remains authoritative.
      await page.locator(selector+' [role="tab"]').last().focus();
      await page.keyboard.press('Home');
      await page.waitForFunction((id)=>{
        const tabs=[...document.querySelectorAll('#'+id+' [data-pfc-tabs] [role="tab"]')];
        return tabs[0]?.getAttribute('aria-selected')==='true';
      },id);
    }
  }
  // The longest rail is Backup: one row with horizontal scrolling on Android.
  await page.setViewportSize({width:390,height:844});
  await page.goto(url+'/backup',{waitUntil:'load'});
  await preactReady(page);
  await page.waitForFunction(()=>document.querySelector('#backupRecoveryDialog')?.hidden===false);
  const mobile=await page.evaluate(()=>{
    const rail=document.querySelector('#backupRecoveryDialog [data-pfc-tabs]');
    const tabs=[...rail.querySelectorAll('[role="tab"]')];
    const tops=tabs.map(x=>x.getBoundingClientRect().top);
    return {
      overflow:getComputedStyle(rail).overflowX,
      scrollWidth:rail.scrollWidth,
      clientWidth:rail.clientWidth,
      rows:Math.max(...tops)-Math.min(...tops)
    };
  });
  assert.equal(mobile.overflow,'auto','mobile backup tab rail must scroll');
  assert.ok(mobile.scrollWidth>mobile.clientWidth,'mobile backup tabs must overflow on one scrollable row');
  assert.ok(mobile.rows<=2,'mobile tabs must stay aligned on a single row');
  if(captureDir)await page.screenshot({path:path.join(captureDir,'phase4-1-backup-light-mobile.png')});
  await page.setViewportSize({width:1365,height:900});
  console.log('Chromium: Phase 4.1 shared icon tabs, themes, keyboard, mobile PASS');
}

// Print Library live Preact cost cards: current material estimate vs genuinely
// unavailable cost, visually consistent on light/dark desktop and mobile.
// Verify actual maintenance button geometry, not just CSS selectors.
async function maintenanceActionWidthSmoke(page,url) {
  console.log('Chromium: maintenance individual-task action widths across scopes');
  await page.setViewportSize({width:1365,height:900});
  await page.goto(url+'/maintenance',{waitUntil:'load'});
  await preactReady(page);
  await page.waitForFunction(()=>window.__PFC_PREACT_MAINTENANCE__===true);
  await page.evaluate(()=>{
    const task=(scope)=>({
      id:'scope-'+scope,scope,name:scope+' maintenance',description:'',
      state:'current',statusLabel:'Current',scopeLabel:scope,
      meta:['Every 200 print hours','200h remaining'],
      completionAllowed:false,completionTitle:'Not due yet',
      editText:scope==='printer'?'Edit task':'Edit '+scope+' task'
    });
    const detail={
      activeView:'printers',modelTasks:[],groupTasks:[],
      printers:[{
        id:'maintenance-layout-fixture',name:'Layout fixture',modelLabel:'AD5M Pro',
        due:0,dueSoon:0,printHours:'0h',printCount:0,
        tasks:['group','model','printer'].map(task),history:[],historyCount:0
      }]
    };
    window.dispatchEvent(new CustomEvent('pfc:maintenance-ui-state',{detail}));
  });
  await page.waitForFunction(()=>document.querySelectorAll('#maintenanceList .maintenance-task').length===3);
  for(const viewport of [{width:1365,height:900},{width:1024,height:900},{width:390,height:844}]){
    await page.setViewportSize(viewport);
    for(const theme of ['dark','light']){
      await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
      const rows=await page.locator('#maintenanceList .maintenance-task').evaluateAll(elements=>
        elements.map(row=>{
          const buttons=[...row.querySelectorAll('.maintenance-task-actions > button')];
          return buttons.map(button=>{
            const rect=button.getBoundingClientRect();
            return {text:button.textContent.trim(),x:rect.x,y:rect.y,
              width:rect.width,height:rect.height,
              scrollWidth:button.scrollWidth,clientWidth:button.clientWidth};
          });
        })
      );
      assert.equal(rows.length,3,'fixture has three printer-specific task scopes');
      assert.deepEqual(rows.map(row=>row.map(button=>button.text)),[
        ['Complete','Edit group task'],
        ['Complete','Edit model task'],
        ['Complete','Edit task','Delete task']
      ]);
      for(const row of rows)for(const button of row){
        assert.ok(button.scrollWidth<=button.clientWidth+1,
          'task action text must not be clipped: '+JSON.stringify({viewport,theme,button}));
      }
      if(viewport.width>620){
        const expected=[120,176,190];
        for(const row of rows){
          row.forEach((button,i)=>assert.ok(Math.abs(button.width-expected[i])<=1,
            'each task action column has fixed width: '+JSON.stringify({viewport,theme,row})));
        }
        for(let col=0;col<2;col++){
          assert.ok(Math.max(...rows.map(row=>row[col].x))-
            Math.min(...rows.map(row=>row[col].x))<=1,
            'corresponding action buttons align across group/model/printer tasks');
        }
      } else {
        for(const row of rows){
          assert.ok(Math.max(...row.map(button=>button.width))-
            Math.min(...row.map(button=>button.width))<=1,
            'phone layout stacks full-width buttons');
          assert.ok(row.slice(1).every((button,index)=>button.y>row[index].y),
            'phone action buttons remain fully readable in a vertical stack');
        }
      }
    }
  }
  await page.setViewportSize({width:1365,height:900});
}

async function libraryCostSmoke(page,url) {
  await page.goto(url+'/library',{waitUntil:'load'});
  await preactReady(page);
  await page.waitForFunction(()=>window.__PFC_PREACT_LIBRARY__===true);
  assert.equal(await page.locator('link[href="/print-library-polish.css"]').count(),1,
    'Print Library cost styling must load');
  const rows=[
    {id:'browser-cost-available',fileName:'Sample part.3mf',sizeText:'14 KB',description:'Sample print',
      printerTarget:'',requirements:'PLA · 1 tool',colours:[],meta:'Not printed yet',warning:'',
      previewUrl:'',deleteDisabled:false,deleteTitle:'',
      cost:{available:true,value:'£0.55',detail:'Current filament catalogue prices · 25 g sliced · Estimate only, excludes overheads.'}},
    {id:'browser-cost-unavailable',fileName:'Unknown cost.gcode',sizeText:'8 KB',description:'',
      printerTarget:'',requirements:'PLA · 1 tool',colours:[],meta:'Not printed yet',warning:'',
      previewUrl:'',deleteDisabled:false,deleteTitle:'',
      cost:{available:false,value:'Unavailable',detail:'Multiple PLA catalogue entries exist; assign one to this file'}}
  ];
  const inject=async()=>{
    await page.evaluate((files)=>{
      window.dispatchEvent(new CustomEvent('pfc:library-ui-state',{
        detail:{summary:'2 files · test fixtures',files,emptyText:'No files'}
      }));
    },rows);
    await page.locator('[data-library-file="browser-cost-available"] [data-library-cost]').waitFor();
  };
  const dir=process.env.PFC_VISUAL_CAPTURE_DIR
    ? path.resolve(process.env.PFC_VISUAL_CAPTURE_DIR) : null;
  if(dir)await fs.mkdir(dir,{recursive:true});
  for(const theme of ['dark','light']){
    await page.setViewportSize({width:1365,height:900});
    await page.evaluate(name=>{document.documentElement.dataset.theme=name;},theme);
    await inject();
    const observed=await page.evaluate(()=>{
      const complete=document.querySelector('[data-library-file="browser-cost-available"] [data-library-cost]');
      const missing=document.querySelector('[data-library-file="browser-cost-unavailable"] [data-library-cost]');
      return {
        title:complete?.querySelector('.library-print-cost-label')?.textContent,
        available:complete?.querySelector('.library-print-cost-value')?.textContent,
        unavailable:missing?.querySelector('.library-print-cost-value')?.textContent,
        note:complete?.querySelector('.library-print-cost-detail')?.textContent,
        background:complete?getComputedStyle(complete.closest('.library-list')).backgroundColor:null,
        icon:complete?getComputedStyle(complete.querySelector('.library-print-cost-icon')).maskImage:null
      };
    });
    assert.equal(observed.title,'Estimated material cost / print');
    assert.equal(observed.available,'£0.55');
    assert.equal(observed.unavailable,'Unavailable');
    assert.match(observed.note,/excludes overheads/);
    assert.notEqual(observed.background,'rgba(0, 0, 0, 0)','library table surface must be theme-aware');
    assert.ok(observed.icon?.includes('data:image/svg+xml'),'cost icon should come from local CSS');
    if(dir)await page.screenshot({path:path.join(dir,'print-library-cost-'+theme+'-desktop.png')});
  }
  await page.setViewportSize({width:390,height:844});
  await inject();
  const card=page.locator('[data-library-file="browser-cost-available"]');
  const geometry=await card.evaluate((element)=>{
    const card=element.getBoundingClientRect();
    const cost=element.querySelector('[data-library-cost]').getBoundingClientRect();
    return {cardRight:card.right,costRight:cost.right,costLeft:cost.left,cardLeft:card.left};
  });
  assert.ok(geometry.costLeft>=geometry.cardLeft-2 && geometry.costRight<=geometry.cardRight+2,
    'mobile cost card should not overflow the print library entry');
  if(dir)await page.screenshot({path:path.join(dir,'print-library-cost-light-mobile.png')});
  await page.setViewportSize({width:1365,height:900});
  console.log('Chromium: Print Library current material cost display PASS');
}

// Browser smoke against real API-backed temporary library files (never run
// mutations against an external configured controller). Verifies that the
// selected row, toolbar and existing queue/edit/delete workflows still work.
// Validate that the desktop Print Library fills the same sidebar-constrained
// workspace as other routes without oversized trailing tracks or clipped cards.
async function libraryCompactTableSmoke(page,url) {
  await page.setViewportSize({width:1920,height:900});
  await page.goto(url+'/library',{waitUntil:'load'});
  await preactReady(page);
  await page.waitForFunction(()=>window.__PFC_PREACT_LIBRARY__===true);
  // The controller may perform two overlapping Print Library refreshes on a
  // direct /library load (startup and route activation). Wait for an actual
  // controller-published state, not Preact's initial placeholder summary.
  await page.waitForFunction(()=>Boolean(window.__PFC_LIBRARY_UI_STATE__?.summary));
  const fixture=[{
    id:'compact-table-fixture',fileName:'Batch production ASA part.gcode',
    sizeText:'24 KB',description:'Production part',printerTarget:'AD5M Pro',
    requirements:'ASA · 0.4 mm nozzle',colours:[],warning:'',
    previewUrl:'',selected:false,
    cost:{available:true,value:'£0.64',detail:'20g ASA filament'},
    sale:{available:true,lots:3,perLot:'£2.44',price:'£7.32',detail:'Includes tax'},
    historyCount:'2 completed prints',historyLast:'Last printed recently',
    historyAdded:'Added recently'
  }];
  // This smoke tests presentational geometry with a synthetic row, without
  // adding files to a real/external controller. A late independent API refresh
  // must not replace the fixture before the geometry assertions execute.
  // Restore it only during this visual check, then remove the test listener.
  await page.evaluate(files=>{
    const fixtureState={summary:'1 file · compact table regression',files,emptyText:'No files'};
    const replay=(event)=>{
      if(event?.detail?.summary===fixtureState.summary)return;
      window.dispatchEvent(new CustomEvent('pfc:library-ui-state',{detail:fixtureState}));
    };
    window.__PFC_COMPACT_TABLE_REPLAY__=replay;
    window.addEventListener('pfc:library-ui-state',replay);
  },fixture);
  for(const viewport of [
    {width:1920,height:900,desktop:true},
    {width:1365,height:900,desktop:true},
    {width:1300,height:900,desktop:false},
    {width:390,height:844,desktop:false}
  ]) {
    await page.setViewportSize(viewport);
    await page.evaluate((files)=>{
      document.querySelector('#libraryTableHead').hidden=false;
      window.dispatchEvent(new CustomEvent('pfc:library-ui-state',{
        detail:{summary:'1 file · compact table regression',files,emptyText:'No files'}
      }));
    },fixture);
    await page.waitForFunction(()=>document.querySelectorAll('#libraryList .library-file-row').length===1
      && document.querySelector('#libraryList [data-library-file="compact-table-fixture"]'));
    const topControls=await page.evaluate(()=>{
      const rect=(selector)=>{
        const node=document.querySelector(selector);
        const r=node.getBoundingClientRect();
        return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width};
      };
      return {
        toolbar:rect('#libraryDialog .library-toolbar'),
        search:rect('#librarySearchInput'),
        upload:rect('#libraryUploadBtn'),
        actions:rect('#libraryDialog .library-action-toolbar'),
        buttons:['libraryQueueSelectedBtn','libraryEditSelectedBtn',
          'libraryFavouriteSelectedBtn','libraryDeleteSelectedBtn'].map(id=>rect('#'+id)),
        feedback:rect('#librarySelectionStatus')
      };
    });
    if(viewport.desktop){
      for(const action of [topControls.upload,...topControls.buttons])
        assert.ok(Math.abs(action.bottom-topControls.search.bottom)<=4,
          'desktop Print Library search, Add file and all four selected-file actions share one line: '+JSON.stringify({viewport,topControls}));
      assert.ok(topControls.feedback.top>=topControls.toolbar.bottom-2,
        'selection status stays below the shared button row');
    } else {
      assert.ok(topControls.actions.left>=topControls.toolbar.left-2 &&
        topControls.actions.right<=topControls.toolbar.right+2,
        'responsive actions must remain within their toolbar');
    }
    const geometry=await page.evaluate(()=>{
      const box=(el)=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width};};
      const header=document.querySelector('#libraryTableHead');
      const row=document.querySelector('#libraryList .library-file-row');
      const main=document.querySelector('body > main');
      const headings=Array.from(header.children).map(box);
      const cells=Array.from(row.children).filter(el=>el.classList.contains('library-cell')).map(box);
      const sale=row.querySelector('.library-sale-cell');
      const history=row.querySelector('.library-history-cell');
      return {
        main:box(main),page:box(document.querySelector('#libraryDialog')),
        workspaceWidth:main.clientWidth-parseFloat(getComputedStyle(main).paddingLeft)
          -parseFloat(getComputedStyle(main).paddingRight),
        header:box(header),row:box(row),
        visible:getComputedStyle(header).display!=='none',
        headings,cells,sale:box(sale),history:box(history),
        windowWidth:window.innerWidth,docWidth:document.documentElement.scrollWidth
      };
    });
    if(viewport.desktop){
      assert.ok(geometry.visible,'desktop Print Library retains sortable table header');
      const lotsHeading=page.locator('#libraryTableHead [data-library-sort="lots"]');
      for(const direction of ['sorted','sorted sorted-desc']){
        const fits=await lotsHeading.evaluate((node,direction)=>{
          const previous=node.className;node.className=direction;
          const text=document.createRange();text.selectNodeContents(node);
          const lines=Array.from(text.getClientRects());
          const fits=lines.length===1&&node.scrollWidth<=node.clientWidth;
          node.className=previous;return fits;
        },direction);
        assert.ok(fits,'Sale lots heading and sort indicator must fit on one line');
      }
      assert.ok(Math.abs(geometry.page.width-geometry.workspaceWidth)<=2,
        'Print Library page must use the shared sidebar-aware workspace width: '+JSON.stringify({viewport,geometry}));
      assert.ok(Math.abs(geometry.header.width-geometry.page.width)<=2,
        'Print Library table must fill its routed page, just like other workspace tables');
      assert.ok(geometry.header.right<=geometry.main.right+1,
        'table must fit within the sidebar-constrained workspace');
      if(viewport.width===1920)
        assert.ok(geometry.header.width>1400,
          'wide desktops must not inherit the obsolete 1300px library-only cap');
      assert.equal(geometry.headings.length,10);
      assert.equal(geometry.cells.length,10);
      const saleTrack=geometry.headings[8],historyTrack=geometry.headings[9];
      assert.ok(saleTrack.width<=180&&historyTrack.width<=160,
        'sale and history columns must not reserve large empty gaps: '+JSON.stringify({saleTrack,historyTrack,viewport}));
      assert.ok(Math.abs(geometry.history.left-geometry.sale.right)<=14,
        'price and history columns should be tightly adjacent');
      for(let col=0;col<10;col++){
        assert.ok(Math.abs(geometry.headings[col].left-geometry.cells[col].left)<=8,
          'table heading/body tracks must stay aligned at column '+col);
      }
    } else {
      assert.equal(geometry.visible,false,'narrow workspace should use responsive cards instead of squeezed columns');
      assert.ok(geometry.row.right<=geometry.main.right+2,
        'responsive library cards must fit the page without horizontal clipping');
    }
    assert.ok(geometry.docWidth<=geometry.windowWidth+2,
      'compact library must not introduce horizontal page scrolling');
  }
  await page.evaluate(()=>{
    window.removeEventListener('pfc:library-ui-state',window.__PFC_COMPACT_TABLE_REPLAY__);
    delete window.__PFC_COMPACT_TABLE_REPLAY__;
  });
  await page.setViewportSize({width:1365,height:900});
  console.log('Chromium: compact Print Library columns and responsive geometry PASS');
}

async function librarySelectionSmoke(page,url,{mutateFixture = true} = {}) {
  await page.setViewportSize({width:1365,height:900});
  await page.goto(url+'/library',{waitUntil:'load'});
  await preactReady(page);
  if(!mutateFixture) return;
  const names=['ui-selection-first.gcode','ui-selection-second.gcode'];
  for(const [i,name] of names.entries()){
    const response=await page.evaluate(async ({name,i})=>{
      const body='; filament_type = PLA\\n; filament used [g] = '+(10+i)+'\\nT0\\nG1 X10\\n';
      const request=await fetch('/api/library',{
        method:'POST',
        headers:{'x-file-name':name},
        body:new Blob([body],{type:'application/octet-stream'})
      });
      return {status:request.status,data:await request.json()};
    },{name,i});
    assert.ok([200,201].includes(response.status),'fixture upload must succeed');
  }
  await page.reload({waitUntil:'load'});
  await preactReady(page);
  await page.waitForFunction(()=>document.querySelectorAll('#libraryList [data-library-file]').length===2);
  assert.equal(await page.locator('#libraryQueueSelectedBtn').isDisabled(),true);
  assert.equal(await page.locator('#libraryEditSelectedBtn').isDisabled(),true);
  assert.equal(await page.locator('#libraryDeleteSelectedBtn').isDisabled(),true);
  assert.equal(await page.locator('#libraryTableHead').isVisible(),true);
  assert.ok((await page.locator('#libraryTableHead').textContent()).includes('Estimated cost'));
  assert.ok((await page.locator('#libraryTableHead').textContent()).includes('Sale lots'));
  assert.equal((await page.locator('#libraryTableHead [data-library-sort="salePrice"]').textContent()).trim(),'Min. sell price');
  assert.equal(await page.locator('#libraryTableHead [data-library-sort="salePrice"]').getAttribute('aria-label'),
    'Sort by minimum sell price per lot');
  assert.equal(await page.locator('#libraryTableHead > *').count(),10);
  assert.equal(await page.locator('#libraryList .library-file-row').first()
    .locator('.library-lots-cell').count(),1);
  assert.equal(await page.locator('#libraryList .library-file-row').first()
    .locator('.library-sale-cell').count(),1);
  const rows=page.locator('#libraryList .library-file-row');
  const firstId=await rows.nth(0).getAttribute('data-library-file');
  const secondId=await rows.nth(1).getAttribute('data-library-file');

  // Regression: selecting a row deep within a scrollable Print Library must
  // keep its position, including selection-button and keyboard activation.
  // Stretch these *real library records* inside an isolated browser fixture
  // so two files are enough to exercise the overflowing viewport reliably.
  await page.evaluate(()=>{
    const list=document.querySelector('#libraryList');
    list.style.maxHeight='250px';
    list.style.overflowY='auto';
    list.querySelectorAll('.library-file-row').forEach(row=>{row.style.minHeight='360px';});
    list.scrollTop=345;
  });
  const scrollBefore=await page.locator('#libraryList').evaluate(node=>node.scrollTop);
  assert.ok(scrollBefore>200,'fixture must be scrolled well below the top row');
  const secondRow=page.locator('[data-library-file="'+secondId+'"]');
  const stillScrolled=async label=>{
    const current=await page.locator('#libraryList').evaluate(node=>node.scrollTop);
    assert.ok(Math.abs(current-scrollBefore)<=3,label+' must not reset the Print Library scroll offset');
  };
  await secondRow.locator('.library-file-title').click();
  assert.equal(await secondRow.getAttribute('data-library-selected'),'true');
  await stillScrolled('row click');
  await secondRow.locator('[data-library-select]').click();
  assert.equal(await secondRow.getAttribute('data-library-selected'),'false');
  await stillScrolled('selection-button deselect');
  await secondRow.locator('[data-library-select]').click();
  assert.equal(await secondRow.getAttribute('data-library-selected'),'true');
  await stillScrolled('selection-button select');
  await secondRow.locator('[data-library-select]').focus();
  await page.keyboard.press('Space');
  assert.equal(await secondRow.getAttribute('data-library-selected'),'false');
  await stillScrolled('keyboard deselect');
  await page.evaluate(()=>{
    const list=document.querySelector('#libraryList');
    list.style.removeProperty('max-height');
    list.style.removeProperty('overflow-y');
    list.querySelectorAll('.library-file-row').forEach(row=>{row.style.removeProperty('min-height');});
    list.scrollTop=0;
  });

  await rows.nth(0).locator('[data-library-select]').click();
  assert.equal(await page.locator('#libraryQueueSelectedBtn').isEnabled(),true);
  assert.equal(await page.locator('#libraryEditSelectedBtn').isEnabled(),true);
  assert.equal(await page.locator('#libraryDeleteSelectedBtn').isEnabled(),true);
  assert.equal(await page.locator('[data-library-file="'+firstId+'"]').getAttribute('data-library-selected'),'true');
  await page.locator('#libraryQueueSelectedBtn').click();
  await page.waitForFunction(()=>document.querySelector('#queueAddDialog')?.open===true);
  assert.equal(await page.locator('#libraryDialog').isVisible(),true,'library route stays visible behind queue modal');
  await page.locator('[data-queue-add-close]').first().click();
  await page.locator('#libraryEditSelectedBtn').click();
  await page.waitForFunction(()=>document.querySelector('#libraryMetadataDialog')?.open===true);
  await page.locator('[data-library-metadata-close]').first().click();
  await page.locator('[data-library-file="'+secondId+'"]').click();
  assert.equal(await page.locator('[data-library-file="'+secondId+'"]').getAttribute('data-library-selected'),'true');
  assert.equal(await page.locator('[data-library-file="'+firstId+'"]').getAttribute('data-library-selected'),'false');
  // Clicking the same selection button a second time clears the selection.
  await page.locator('[data-library-file="'+secondId+'"] [data-library-select]').click();
  assert.equal(await page.locator('#libraryQueueSelectedBtn').isDisabled(),true);
  await page.locator('[data-library-file="'+firstId+'"] [data-library-select]').focus();
  await page.keyboard.press('Space');
  assert.equal(await page.locator('#libraryQueueSelectedBtn').isEnabled(),true,'keyboard activation selects the row');
  // An item hidden by search must not remain queueable or deletable.
  const otherFileName=await page.locator('[data-library-file="'+secondId+'"] .library-file-title').innerText();
  await page.locator('#librarySearchInput').fill(otherFileName.trim());
  assert.equal(await page.locator('#libraryQueueSelectedBtn').isDisabled(),true);
  assert.equal(await page.locator('#librarySelectionStatus').innerText(),'Select a file to enable actions');
  await page.locator('#librarySearchInput').fill('');
  await page.locator('[data-library-file="'+firstId+'"] [data-library-select]').click();
  await page.reload({waitUntil:'load'});
  await preactReady(page);
  await page.waitForFunction(()=>document.querySelectorAll('#libraryList [data-library-file]').length===2);
  // The initial state after a full browser reload is intentionally unselected.
  assert.equal(await page.locator('#libraryQueueSelectedBtn').isDisabled(),true);
  // Test category/tags/favourites against persisted file metadata, not just
  // synthetic DOM fixtures. All controls must keep the table and actions safe.
  const patched=await page.evaluate(async (id)=>{
    const response=await fetch('/api/library/'+encodeURIComponent(id),{
      method:'PATCH',headers:{'content-type':'application/json'},
      body:JSON.stringify({category:'Production fixtures',tags:['Test ASA','Production'],favourite:true})
    });
    return {status:response.status,data:await response.json()};
  },firstId);
  assert.equal(patched.status,200,'editing category/tag metadata should persist');
  await page.reload({waitUntil:'load'});
  await preactReady(page);
  await page.waitForFunction(()=>document.querySelectorAll('#libraryList .library-file-row').length===2);
  assert.ok(await page.locator('[data-library-file="'+firstId+'"] .library-category').count());
  assert.ok(await page.locator('[data-library-file="'+firstId+'"] .library-fav-mark').count());
  assert.ok((await page.locator('[data-library-file="'+firstId+'"] .library-tags').innerText()).includes('Production'));
  await page.locator('#libraryAdvancedFilters > summary').click();
  // The direction button is a peer of the labelled sort/batch fields. Their
  // native input boxes must share the same top and bottom in both themes:
  // global label margins previously pushed the button 12px too low.
  for (const theme of ['dark','light']) {
    await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
    const bounds=await page.evaluate(()=>{
      const rect=(id)=>{
        const box=document.getElementById(id).getBoundingClientRect();
        return {top:box.top,bottom:box.bottom,height:box.height};
      };
      return {
        sort:rect('librarySortSelect'),
        direction:rect('librarySortDirectionBtn'),
        quantity:rect('libraryEstimateQuantity')
      };
    });
    for (const [name,box] of [['direction',bounds.direction],['quantity',bounds.quantity]]) {
      assert.ok(Math.abs(box.top-bounds.sort.top)<=1,
        theme+': '+name+' should align with Sort by top edge: '+JSON.stringify(bounds));
      assert.ok(Math.abs(box.bottom-bounds.sort.bottom)<=1,
        theme+': '+name+' should align with Sort by bottom edge: '+JSON.stringify(bounds));
      assert.ok(Math.abs(box.height-42)<=1,theme+': '+name+' should use standard 42px control height');
    }
  }
  await page.locator('#libraryCategoryFilter').selectOption('Production fixtures');
  assert.equal(await page.locator('.library-file-row').count(),1,'category filter narrows rows');
  await page.locator('#libraryTagFilter').selectOption('Test ASA');
  assert.equal(await page.locator('.library-file-row').count(),1,'tag facet combines with category');
  await page.locator('#libraryFavouritesFilter').check();
  assert.equal(await page.locator('.library-file-row').count(),1,'favourites facet restricts rows');
  await page.locator('#libraryFavouritesFilter').uncheck();
  await page.locator('#libraryCategoryFilter').selectOption('');
  await page.locator('#libraryTagFilter').selectOption('');
  const materials=await page.locator('#libraryMaterialFilter option').evaluateAll((items)=>
    items.map((item)=>item.value).filter(Boolean));
  if(materials.length){
    await page.locator('#libraryMaterialFilter').selectOption(materials[0]);
    const count=await page.locator('.library-file-row').count();
    assert.ok(count>=1 && count<=2,'material filter narrows to matching sliced files');
  }
  await page.locator('#libraryClearFiltersBtn').click();
  assert.equal(await page.locator('.library-file-row').count(),2,'clear filters restores full set');
  await page.locator('[data-library-sort="name"]').click();
  assert.equal(await page.locator('[data-library-sort="name"]').getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('.library-file-row').first().locator('.library-file-title').innerText(),/ui-selection-first|ui-selection-second/);
  await page.locator('#librarySortSelect').selectOption('added');
  await page.locator('#libraryEstimateQuantity').fill('5');
  await page.locator('#libraryEstimateQuantity').dispatchEvent('change');
  assert.equal(await page.locator('#libraryEstimateQuantity').inputValue(),'5','batch quantity remains user-editable');
  await page.locator('#libraryAdvancedFilters > summary').click();
  assert.equal(await page.locator('.library-file-row').count(),2);
  for(const theme of ['dark','light']){
    await page.evaluate(x=>{document.documentElement.dataset.theme=x;},theme);
    const dimensions=await page.locator('.library-file-row').first().evaluate((node)=>{
      const tableHead=document.querySelector('#libraryTableHead');
      const root=getComputedStyle(document.documentElement);
      const heading=getComputedStyle(tableHead);
      const row=getComputedStyle(node);
      const parent=getComputedStyle(node.parentElement);
      const first=tableHead.firstElementChild;
      return {
        display:row.display,
        columns:row.gridTemplateColumns,
        headerColumns:heading.gridTemplateColumns,
        textColor:heading.color,
        headerBackground:heading.backgroundColor,
        sharedText:root.getPropertyValue('--pfc-table-header-text').trim(),
        sharedBackground:root.getPropertyValue('--pfc-table-header-background').trim(),
        sharedHover:root.getPropertyValue('--pfc-table-hover').trim(),
        sharedSelected:root.getPropertyValue('--pfc-table-selected').trim(),
        rowBackground:row.backgroundColor,
        cellBackground:getComputedStyle(node.querySelector('.library-target-cell')).backgroundColor,
        parentBackground:parent.backgroundColor,
        headingFontWeight:heading.fontWeight,
        headingTextTransform:heading.textTransform,
        headingPadding:getComputedStyle(first).padding
      };
    });
    assert.equal(dimensions.display,'grid');
    assert.equal(dimensions.columns.split(' ').length,10,'desktop library has ten aligned columns');
    const tracks=(value)=>value.split(' ').map(parseFloat);
    const headTracks=tracks(dimensions.headerColumns);
    const rowTracks=tracks(dimensions.columns);
    assert.equal(headTracks.length,rowTracks.length,'heading and body must have identical column count');
    assert.ok(headTracks.every((width,i)=>Math.abs(width-rowTracks[i])<=0.25),
      'heading and row columns must align within subpixel rendering tolerance');
    assert.equal(dimensions.headingTextTransform,'uppercase','heading follows canonical uppercase convention');
    assert.equal(dimensions.textColor,'rgb(255, 255, 255)','all table headings must stay white in both themes');
    assert.equal(dimensions.cellBackground,'rgba(0, 0, 0, 0)','table cells must not introduce individual coloured backgrounds');
    assert.ok(dimensions.sharedText && dimensions.sharedBackground && dimensions.sharedHover && dimensions.sharedSelected,
      'library should inherit existing shared table system tokens');
  }
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#libraryTableHead')).display==='none');
  const overflow=await page.evaluate(()=>{
    const list=document.querySelector('#libraryList').getBoundingClientRect();
    const card=document.querySelector('.library-file-row').getBoundingClientRect();
    return {listLeft:list.left,listRight:list.right,cardLeft:card.left,cardRight:card.right};
  });
  assert.ok(overflow.cardLeft>=overflow.listLeft-2 && overflow.cardRight<=overflow.listRight+2,
    'mobile rows must fit in the scroll-free list');
  await page.locator('[data-library-select]').first().click();
  assert.equal(await page.locator('#libraryDeleteSelectedBtn').isEnabled(),true);
  if(process.env.PFC_VISUAL_CAPTURE_DIR){
    const output=path.resolve(process.env.PFC_VISUAL_CAPTURE_DIR);
    await fs.mkdir(output,{recursive:true});
    await page.screenshot({path:path.join(output,'library-selected-mobile.png'),fullPage:true});
  }
  // Clean up fixture files, preserving other records.
  for(const id of [firstId,secondId]){
    await page.locator('#librarySearchInput').fill('');
    await page.locator('[data-library-file="'+id+'"] [data-library-select]').click();
    if(await page.locator('#libraryDeleteSelectedBtn').isDisabled()){
      await page.locator('[data-library-file="'+id+'"] [data-library-select]').click();
    }
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#libraryDeleteSelectedBtn').click();
    await page.waitForFunction((id)=>!document.querySelector('[data-library-file="'+id+'"]'),id);
  }
  assert.equal(await page.locator('#libraryQueueSelectedBtn').isDisabled(),true);
  await page.setViewportSize({width:1365,height:900});
  console.log('Chromium: Print Library table, selection, toolbar, queue/edit/delete and mobile PASS');
}

// Edit/Add modal: the label sits above its input, only the central form
// body scrolls, and header and save/cancel remain visible on small screens.
async function verifyLibraryEditorLayout(page,editor) {
  const prefix=editor==='add'?'libraryAdd':'libraryMetadata';
  assert.equal(await page.locator('#'+prefix+'SundryCurrency').count(),0,
    editor+': no manual sundry currency selection in this dialog');
  const metrics=await page.evaluate(prefix=>{
    const modal=document.getElementById(prefix+'Dialog');
    const header=modal.querySelector('.dialog-head');
    const body=modal.querySelector('.library-editor-body');
    const footer=modal.querySelector('.library-editor-footer');
    const lots=document.getElementById(prefix+'LotsPerPrint');
    const sundrySection=modal.querySelector('.library-pricing-fields');
    const sectionHeading=sundrySection.querySelector('.library-pricing-head h3');
    const config=sundrySection.querySelector('.library-pricing-config');
    const rect=node=>{
      const r=node.getBoundingClientRect();
      return {top:r.top,bottom:r.bottom,left:r.left,right:r.right};
    };
    const fields=[lots].map(control=>{
      const label=control.closest('label');
      const range=document.createRange();
      range.selectNodeContents(label.firstChild);
      return {
        text:rect(range),
        input:rect(control),
        label:rect(label),
        display:getComputedStyle(label).display,
        direction:getComputedStyle(label).flexDirection
      };
    });
    const start={head:rect(header),foot:rect(footer),body:rect(body)};
    const maxScroll=body.scrollHeight-body.clientHeight;
    body.scrollTop=maxScroll;
    const end={head:rect(header),foot:rect(footer),scrollTop:body.scrollTop};
    body.scrollTop=0;
    return {fields,start,end,maxScroll,bodyOverflow:getComputedStyle(body).overflowY,
      footerButtons:[...footer.querySelectorAll('button')].map(btn=>rect(btn)),
      dialogRect:rect(modal),
      pricingSection:rect(sundrySection),pricingHeading:rect(sectionHeading),
      pricingHeadingTag:sectionHeading.tagName,
      pricingHeadingText:sectionHeading.textContent.trim(),
      pricingConfigStyle:getComputedStyle(config).display,
      pricingColumns:getComputedStyle(config).gridTemplateColumns,
      pricingConfigLabels:[...config.querySelectorAll(':scope > label')].map(label=>rect(label)),
      pricingBackground:getComputedStyle(sundrySection).backgroundColor,
      pricingPanelBorder:getComputedStyle(sundrySection).borderTopWidth};
  },prefix);
  for (const [index,field] of metrics.fields.entries()) {
    const label='Sale lots per print';
    assert.equal(field.display,'flex',editor+': '+label+' stacks in a flex label');
    assert.equal(field.direction,'column',editor+': '+label+' uses a column');
    assert.ok(field.input.top>=field.text.bottom+3,
      editor+': '+label+' input sits underneath its heading: '+JSON.stringify(field));
    assert.ok(Math.abs(field.input.left-field.label.left)<=2,
      editor+': '+label+' input has same left alignment as its label');
  }
  assert.equal(metrics.pricingHeadingTag,'H3',editor+': pricing panel uses a semantic section heading');
  assert.equal(metrics.pricingHeadingText,'Sundry costs and sale lots');
  assert.ok(metrics.pricingHeading.top>=metrics.pricingSection.top+8,
    editor+': section title must be inside the panel, not clipped into the top border');
  assert.ok(metrics.pricingHeading.left>=metrics.pricingSection.left+8
    && metrics.pricingHeading.right<=metrics.pricingSection.right-8,
    editor+': section title should remain within the panel horizontally');
  assert.ok(metrics.pricingHeading.bottom<metrics.pricingConfigLabels[0].top,
    editor+': section title must not overlap its controls');
  assert.equal(metrics.pricingConfigStyle,'grid',editor+': sale lots retain standard layout');
  assert.equal(metrics.pricingConfigLabels.length,1,
    editor+': there must be no file-specific sundry currency selector');
  assert.ok(metrics.pricingBackground!=='rgba(0, 0, 0, 0)' && metrics.pricingPanelBorder!=='0px',
    editor+': standard panel has a surface and border');
  assert.equal(metrics.bodyOverflow,'auto',editor+': central body should scroll');
  assert.ok(metrics.maxScroll>20,editor+': fixture must have overflowing fields');
  assert.ok(metrics.end.scrollTop>20,editor+': only form fields should scroll');
  assert.ok(Math.abs(metrics.start.head.top-metrics.end.head.top)<1
    && Math.abs(metrics.start.foot.bottom-metrics.end.foot.bottom)<1,
    editor+': header and action footer must not move on body scroll');
  assert.ok(metrics.footerButtons.every(b=>b.top>=metrics.dialogRect.top-1
    && b.bottom<=metrics.dialogRect.bottom+1),
    editor+': action buttons must be visible within the dialog viewport');
}

// The add dialog must capture product metadata on first upload, while the edit
// dialog can modify sundries and sales-lot allocations for existing files.
async function libraryPricingSmoke(page,url,{mutateFixture=true}={}) {
  if(!mutateFixture) return;
  await page.setViewportSize({width:1365,height:900});
  await page.goto(url+'/reports',{waitUntil:'load'});
  await preactReady(page);
  await page.locator('[data-reporting-tab="pricing"]').click();
  await page.waitForFunction(()=>{
    const panel=document.querySelector('#reportingPanelPricing');
    return panel?.hidden===false && !document.querySelector('#reportingPricingFields')?.disabled;
  });
  assert.equal(await page.locator('#reportingPanelAnalytics').evaluate(node=>node.hidden),true);
  assert.equal(await page.locator('#reportingPanelFilament').evaluate(node=>node.hidden),true);
  await page.locator('#reportingProfitPercent').fill('30');
  await page.locator('#reportingProfitMethod').selectOption('markup');
  await page.locator('#reportingTaxRate').fill('20');
  await page.locator('#reportingLabourHourlyRate').fill('18');
  assert.equal(await page.locator('#filamentCurrency').count(),0);
  await page.locator('#reportingCurrency').selectOption('EUR');
  await page.locator('#reportingPricingSaveBtn').click();
  await page.waitForFunction(()=>document.querySelector('#reportingPricingStatus')?.textContent.includes('saved'));
  const settings=await page.evaluate(async()=> (await (await fetch('/api/library/pricing')).json()).settings);
  assert.equal(settings.profitPercent,30);
  assert.equal(settings.profitMethod,'markup');
  assert.equal(settings.taxRate,20);
  assert.equal(settings.labourHourlyRate,18);
  assert.equal(settings.currency,'EUR');
  await page.locator('[data-reporting-tab="filament"]').click();
  await page.locator('[data-reporting-tab="pricing"]').click();
  await page.waitForFunction(()=>
    document.querySelector('#reportingProfitPercent')?.value==='30' &&
    !document.querySelector('#reportingPricingFields')?.disabled);
  assert.equal(await page.locator('#reportingProfitMethod').inputValue(),'markup',
    'pricing tab must load persisted global settings after switching tabs');
  assert.equal(await page.locator('#reportingTaxRate').inputValue(),'20',
    'pricing tab must reload the persisted tax rate');
  assert.equal(await page.locator('#reportingLabourHourlyRate').inputValue(),'18');
  assert.equal(await page.locator('#reportingCurrency').inputValue(),'EUR');
  const createdCurrencyFixture=await page.evaluate(async()=>{
    const res=await fetch('/api/filaments',{method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({material:'ASA',costPerKg:20,brand:'Browser currency test'})});
    if(!res.ok)throw Error('Failed to seed global currency test filament');
    return (await res.json()).filament;
  });
  assert.equal(createdCurrencyFixture.currency,'EUR');
  await page.goto(url+'/library',{waitUntil:'load'});
  await preactReady(page);
  assert.equal(await page.locator('#libraryPricingSettingsBtn').count(),0,
    'global price settings no longer belong in the Print Library toolbar');
  await page.setViewportSize({width:1024,height:600});
  await page.locator('#libraryUploadBtn').click();
  await verifyLibraryEditorLayout(page,'add');
  const name='pricing-sundry-browser-fixture.gcode';
  const sliced='; filament_type = ASA\n; filament used [g] = 12\nT0\nG1 X20\n';
  await page.locator('#libraryFileInput').setInputFiles({
    name,mimeType:'application/octet-stream',buffer:Buffer.from(sliced)
  });
  await page.locator('#libraryAddCategory').fill('Production pricing');
  await page.locator('#libraryAddTags').fill('Hardware, Bulk lot');
  await page.locator('#libraryAddLotsPerPrint').fill('4');
  await page.locator('[data-library-add-sundry="add"]').click();
  const itemChoices=page.locator('#libraryAddSundries [data-sundry-label] option:not([disabled])');
  assert.deepEqual(await itemChoices.allTextContents(),
    ['Packaging','Postage','Hardware','Labour','Miscellaneous']);
  await page.locator('#libraryAddSundries [data-sundry-label]').selectOption('Labour');
  assert.equal(await page.locator('#libraryAddSundries [data-sundry-minutes]').isVisible(),true);
  assert.equal(await page.locator('#libraryAddSundries [data-sundry-qty]').isVisible(),false);
  assert.equal(await page.locator('#libraryAddSundries [data-sundry-cost]').isVisible(),false);
  await page.locator('#libraryAddSundries [data-sundry-minutes]').fill('15');
  await page.locator('#libraryAddSundries [data-sundry-label]').selectOption('Hardware');
  assert.equal(await page.locator('#libraryAddSundries [data-sundry-qty]').isVisible(),true);
  const addRemove=page.locator('#libraryAddSundries [data-remove-sundry]');
  const addRemoveStyle=await addRemove.evaluate(btn=>{
    const style=getComputedStyle(btn);
    return {tag:btn.tagName,colour:style.color,border:style.borderTopColor,background:style.backgroundColor,
      backgroundImage:style.backgroundImage,klass:btn.className};
  });
  assert.match(addRemoveStyle.klass,/danger/);
  assert.equal(addRemoveStyle.border,addRemoveStyle.colour,'outlined Remove uses red themed text and border');
  assert.equal(addRemoveStyle.background,'rgba(0, 0, 0, 0)','Remove must not be solid red');
  assert.equal(addRemoveStyle.backgroundImage,'none');
  await page.locator('#libraryAddSundries [data-sundry-qty]').fill('4');
  const addUnitCost=page.locator('#libraryAddSundries [data-sundry-cost]');
  assert.equal(await addUnitCost.inputValue(),'0.00','new sundry unit costs have two decimal places');
  assert.equal(await addUnitCost.getAttribute('step'),'0.01');
  await addUnitCost.fill('1');
  await addUnitCost.blur();
  assert.equal(await addUnitCost.inputValue(),'1.00','whole monetary values show two decimals on blur');
  await addUnitCost.fill('0.25');
  await addUnitCost.blur();
  assert.equal(await addUnitCost.inputValue(),'0.25');
  await page.locator('#libraryAddForm button[type="submit"]').click();
  await page.waitForFunction(()=>document.querySelector('#libraryAddDialog')?.open===false);

  const list=async()=>page.evaluate(async()=> (await (await fetch('/api/library')).json()).files);
  const files=await list();
  const added=files.find(file=>file.fileName===name);
  assert.ok(added,'file created using add-dialog metadata inputs');
  assert.equal(added.category,'Production pricing');
  assert.deepEqual(added.tags,['Hardware','Bulk lot']);
  assert.deepEqual(added.sundryCosts,[{label:'Hardware',quantity:4,unitCost:0.25}]);
  assert.equal(added.lotsPerPrint,4);
  assert.equal(added.saleEstimate.sundriesCost,1);
  assert.equal(added.saleEstimate.profitPercent,30);
  assert.equal(added.saleEstimate.taxRate,20);
  assert.equal(added.costEstimate.currency,'EUR');
  assert.equal(added.costEstimate.totalCost,0.24);
  assert.equal(added.saleEstimate.currency,'EUR');
  if (added.saleEstimate.complete) {
    assert.ok(added.saleEstimate.sellingPrice>=added.saleEstimate.sellingPriceExTax);
  }
  assert.equal(await page.locator('[data-library-file="'+added.id+'"] .library-sale-price').count(),1);

  await page.locator('[data-library-file="'+added.id+'"] [data-library-select]').click();
  await page.locator('#libraryEditSelectedBtn').click();
  await page.waitForFunction(()=>document.querySelector('#libraryMetadataDialog')?.open===true);
  await verifyLibraryEditorLayout(page,'metadata');
  const derivedCurrency=await page.locator('#libraryMetadataCostCurrency').innerText();
  const currentCost=added.costEstimate?.complete && added.costEstimate.currency
    ? added.costEstimate.currency : 'Not available until filament costing is complete';
  assert.equal(derivedCurrency,currentCost);
  assert.equal(await page.locator('#libraryMetadataLotsPerPrint').inputValue(),'4');
  assert.equal(await page.locator('#libraryMetadataSundries .library-sundry-row').count(),1);
  assert.equal(await page.locator('#libraryMetadataSundries [data-sundry-label]').inputValue(),'Hardware');
  assert.equal(await page.locator('#libraryMetadataSundries [data-sundry-cost]').inputValue(),'0.25',
    'previously saved unit cost is shown with two decimal places');
  // Unsaved Remove is only a form edit: cancelling must restore the stored row.
  const removeEdit=page.locator('#libraryMetadataSundries [data-remove-sundry]').first();
  const removeStyle=await removeEdit.evaluate(node=>{
    const style=getComputedStyle(node);
    return {colour:style.color,border:style.borderTopColor,background:style.backgroundColor};
  });
  assert.equal(removeStyle.colour,removeStyle.border,'Edit Details Remove is red outlined');
  assert.equal(removeStyle.background,'rgba(0, 0, 0, 0)');
  await removeEdit.click();
  assert.equal(await page.locator('#libraryMetadataSundries .library-sundry-row').count(),0);
  assert.equal((await list()).find(file=>file.id===added.id).sundryCosts.length,1,
    'unsaved removal must not persist');
  await page.locator('[data-library-metadata-close]').last().click();
  await page.waitForFunction(()=>document.querySelector('#libraryMetadataDialog')?.open===false);
  await page.locator('#libraryEditSelectedBtn').click();
  await page.waitForFunction(()=>document.querySelector('#libraryMetadataDialog')?.open===true);
  assert.equal(await page.locator('#libraryMetadataSundries .library-sundry-row').count(),1,
    'cancelled removal should be restored when reopening');
  await page.locator('#libraryMetadataLotsPerPrint').fill('2');
  await page.locator('[data-library-add-sundry="metadata"]').click();
  await page.locator('#libraryMetadataSundries .library-sundry-row').nth(1).locator('[data-sundry-label]').selectOption('Packaging');
  await page.locator('#libraryMetadataSundries .library-sundry-row').nth(1).locator('[data-sundry-qty]').fill('1');
  const editUnitCost=page.locator('#libraryMetadataSundries .library-sundry-row').nth(1).locator('[data-sundry-cost]');
  assert.equal(await editUnitCost.inputValue(),'0.00');
  await editUnitCost.fill('0.5');
  await editUnitCost.blur();
  assert.equal(await editUnitCost.inputValue(),'0.50','entered currency preserves trailing zero');
  await page.locator('#libraryMetadataForm button[type="submit"]').click();
  await page.waitForFunction(()=>document.querySelector('#libraryMetadataDialog')?.open===false);
  const edited=(await list()).find(file=>file.id===added.id);
  assert.equal(edited.lotsPerPrint,2);
  assert.equal(edited.sundryCosts.length,2);
  assert.equal(edited.saleEstimate.sundriesCost,1.5);
  await page.locator('#libraryEditSelectedBtn').click();
  await page.waitForFunction(()=>document.querySelector('#libraryMetadataDialog')?.open===true);
  await page.locator('[data-library-add-sundry="metadata"]').click();
  const labourRow=page.locator('#libraryMetadataSundries .library-sundry-row').last();
  await labourRow.locator('[data-sundry-label]').selectOption('Labour');
  assert.equal(await labourRow.locator('[data-sundry-minutes]').isVisible(),true);
  assert.equal(await labourRow.locator('[data-sundry-qty]').isVisible(),false);
  assert.equal(await labourRow.locator('[data-sundry-cost]').isVisible(),false);
  await labourRow.locator('[data-sundry-minutes]').fill('30');
  await page.locator('#libraryMetadataForm button[type="submit"]').click();
  await page.waitForFunction(()=>document.querySelector('#libraryMetadataDialog')?.open===false);
  const labourSaved=(await list()).find(file=>file.id===added.id);
  assert.deepEqual(labourSaved.sundryCosts.at(-1),{label:'Labour',minutes:30});
  assert.equal(labourSaved.saleEstimate.labourCost,9);
  assert.equal(labourSaved.saleEstimate.sundriesCost,10.5);
  await page.locator('#libraryEditSelectedBtn').click();
  await page.waitForFunction(()=>document.querySelector('#libraryMetadataDialog')?.open===true);
  assert.equal(await page.locator('#libraryMetadataSundries .library-sundry-row').last()
    .locator('[data-sundry-minutes]').inputValue(),'30');
  await page.locator('[data-library-metadata-close]').last().click();
  await page.waitForFunction(()=>document.querySelector('#libraryMetadataDialog')?.open===false);
  await page.evaluate(async()=>{
    const response=await fetch('/api/library/pricing',{method:'PUT',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({profitPercent:30,profitMethod:'markup',taxRate:20,labourHourlyRate:24})});
    if(!response.ok)throw Error('Unable to update labour rate');
  });
  const repriced=(await list()).find(file=>file.id===added.id);
  assert.equal(repriced.saleEstimate.labourCost,12);
  assert.equal(repriced.saleEstimate.sundriesCost,13.5);

  // The fixture is isolated. Remove it and restore default global profit.
  await page.evaluate(async id=>{
    const res=await fetch('/api/filaments/'+encodeURIComponent(id),{method:'DELETE'});
    if(!res.ok)throw Error('Could not delete currency-test filament');
  },createdCurrencyFixture.id);
  await page.locator('#libraryDeleteSelectedBtn').waitFor({state:'visible'});
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#libraryDeleteSelectedBtn').click();
  await page.waitForFunction(id=>!document.querySelector('[data-library-file="'+id+'"]'),added.id);
  await page.evaluate(async()=> {
    const response=await fetch('/api/library/pricing',{method:'PUT',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({profitPercent:null,profitMethod:'markup',taxRate:0,labourHourlyRate:null,currency:'GBP'})});
    if (!response.ok) throw Error('Unable to reset test pricing settings');
  });
  await page.setViewportSize({width:1365,height:900});
  console.log('Chromium: Print Library global profit, add/edit sundries and sale-lot pricing PASS');
}

// Only the Print Library data rows should scroll. Toolbar, search and the
// standard desktop table headings remain visible on long lists in either
// theme, and mobile keeps its action bar above a scrollable card stack.
async function libraryScrollingSmoke(page,url) {
  await page.setViewportSize({width:1365,height:900});
  await page.goto(url+'/library',{waitUntil:'load'});
  await preactReady(page);
  await page.waitForFunction(()=>window.__PFC_PREACT_LIBRARY__ === true);
  const sample=Array.from({length:65},(_,i)=>({
    id:'scroll-sample-'+i,
    fileName:'Workshop component '+String(i+1).padStart(3,'0')+'.3mf',
    sizeText:'28 KB',description:'Reusable print file',
    printerTarget:'Any supported printer',requirements:'PLA · 0.4 mm',
    colours:[],warning:'',previewUrl:'',selected:false,
    cost:{available:true,value:'£0.62',detail:'Current filament catalogue prices'},
    sale:i%2===0
      ? {available:true,lots:4,price:'£9.76',perLot:'£2.44',detail:'GBP cost plus 30% markup'}
      : {available:false,lots:1,price:'Unavailable',perLot:'',detail:'Incomplete filament costing'},
    historyCount:'2 completed prints',historyLast:'Not printed yet',historyAdded:'Added recently'
  }));
  for(const viewport of [
    {width:1365,height:900,desktop:true},
    {width:390,height:844,desktop:false}
  ]) {
    await page.setViewportSize(viewport);
    for(const theme of ['dark','light']) {
      await page.evaluate(([files,theme])=>{
        document.documentElement.dataset.theme=theme;
        // In live usage renderPrintLibrary() unhides the header when files
        // arrive from the API. Mirror that state in the synthetic UI fixture.
        document.querySelector('#libraryTableHead').hidden=false;
        window.dispatchEvent(new CustomEvent('pfc:library-ui-state',{
          detail:{summary:files.length+' files',files,emptyText:'No files'}
        }));
      },[sample,theme]);
      await page.waitForFunction(()=>document.querySelectorAll('#libraryList .library-file-row').length===65);
      const firstRow=page.locator('#libraryList .library-file-row').first();
      assert.equal(await firstRow.locator('.library-lots-value').innerText(),'4');
      assert.equal(await firstRow.locator('.library-sale-value').innerText(),'£2.44',
        'the main sell price must be per lot for a multi-lot print');
      assert.ok((await firstRow.locator('.library-sale-cell').innerText()).includes('£9.76'),
        'multi-lot rows should show the full-print selling total as context');
      const unknownRow=page.locator('#libraryList .library-file-row').nth(1);
      assert.equal(await unknownRow.locator('.library-lots-value').innerText(),'1');
      assert.equal(await unknownRow.locator('.library-sale-value').innerText(),'Unavailable',
        'unknown filament costs must never create a fabricated price');
      if(viewport.desktop) {
        assert.equal(await page.locator('#libraryTableHead > *').count(),10);
        assert.equal(await firstRow.locator('.library-cell').count(),10);
      } else {
        assert.equal(await firstRow.locator('.library-lots-cell .library-cell-label').innerText(),'Sale lots');
        assert.equal(await firstRow.locator('.library-sale-cell .library-cell-label').innerText(),'Min. sell price');
      }
      const before=await page.evaluate(()=>{
        const header=document.querySelector('#libraryTableHead');
        const list=document.querySelector('#libraryList');
        const actions=document.querySelector('#libraryQueueSelectedBtn');
        const search=document.querySelector('#librarySearchInput');
        return {
          headerTop:header.getBoundingClientRect().top,
          headerBottom:header.getBoundingClientRect().bottom,
          actionsTop:actions.getBoundingClientRect().top,
          searchTop:search.getBoundingClientRect().top,
          listTop:list.getBoundingClientRect().top,
          listBottom:list.getBoundingClientRect().bottom,
          listClient:list.clientHeight,
          listContent:list.scrollHeight,
          listOverflow:getComputedStyle(list).overflowY,
          headDisplay:getComputedStyle(header).display,
          pageScroll:window.scrollY,
          headingScrollGutter:getComputedStyle(header).scrollbarGutter,
          bodyScrollGutter:getComputedStyle(list).scrollbarGutter,
          headerCols:getComputedStyle(header).gridTemplateColumns,
          firstRowCols:getComputedStyle(list.querySelector('.library-file-row')).gridTemplateColumns
        };
      });
      assert.ok(before.listContent>before.listClient+100,'long list must scroll inside its region');
      assert.equal(before.listOverflow,'auto','only the library rows should scroll');
      console.log('LIBRARY SCROLL RESIZE DEBUG',JSON.stringify({viewport,theme,before}));
      assert.ok(before.listClient>=125,'file region must remain usable at '+viewport.width+'px');
      assert.ok(before.actionsTop>=0 && before.actionsTop<viewport.height,
        'selected-file actions remain onscreen above long lists');
      assert.ok(before.searchTop>=0 && before.searchTop<viewport.height,
        'search remains onscreen above long lists');
      assert.ok(before.listTop<viewport.height,'scrollable rows start inside viewport');
      if(viewport.desktop) {
        assert.notEqual(before.headDisplay,'none','desktop headings remain visible');
        assert.ok(before.headerTop>=0 && before.headerBottom<viewport.height,
          'desktop table headings stay visible');
        assert.equal(before.headingScrollGutter,before.bodyScrollGutter,
          'heading and list reserve matching scrollbar gutter');
        const h=before.headerCols.split(' ').map(parseFloat);
        const r=before.firstRowCols.split(' ').map(parseFloat);
        assert.ok(h.every((width,i)=>Math.abs(width-r[i])<1),
          'headers and rows remain column-aligned with native scrollbar');
      } else {
        assert.equal(before.headDisplay,'none','mobile retains labelled cards');
      }
      await page.evaluate(()=>{const list=document.querySelector('#libraryList');list.scrollTop=list.scrollHeight;});
      await page.waitForFunction(()=>document.querySelector('#libraryList')?.scrollTop>100);
      const after=await page.evaluate(()=>{
        const header=document.querySelector('#libraryTableHead');
        const list=document.querySelector('#libraryList');
        return {
          headerTop:header.getBoundingClientRect().top,
          actionsTop:document.querySelector('#libraryQueueSelectedBtn').getBoundingClientRect().top,
          searchTop:document.querySelector('#librarySearchInput').getBoundingClientRect().top,
          pageScroll:window.scrollY,
          listScroll:list.scrollTop,
          firstRowTop:list.querySelector('.library-file-row').getBoundingClientRect().top
        };
      });
      assert.equal(after.headerTop,before.headerTop,'heading must not move with rows');
      assert.equal(after.actionsTop,before.actionsTop,'toolbar must not move with rows');
      assert.equal(after.searchTop,before.searchTop,'search must not move with rows');
      assert.equal(after.pageScroll,before.pageScroll,'inner wheel should not move the page');
      assert.ok(after.firstRowTop<before.listTop,'file rows must move independently of heading');
      if(process.env.PFC_VISUAL_CAPTURE_DIR && viewport.desktop) {
        const out=path.resolve(process.env.PFC_VISUAL_CAPTURE_DIR);
        await fs.mkdir(out,{recursive:true});
        await page.screenshot({path:path.join(out,
          'library-fixed-toolbar-'+theme+'-desktop.png'),fullPage:true});
      }
    }
  }
  await page.setViewportSize({width:1365,height:900});
  console.log('Chromium: Print Library fixed headings and actions, inner scrolling PASS');
}

// The library must distinguish file problems from a printer that is merely
// offline or printing, with consistent Preact badges and facet values.
async function libraryAvailabilityBadgeSmoke(page,url) {
  await page.setViewportSize({width:1365,height:900});
  await page.goto(url+'/library',{waitUntil:'load'});
  await preactReady(page);
  // The initial /api/library response is asynchronous. Wait until the
  // controller has published it before injecting synthetic badge cases,
  // otherwise that response can overwrite the fixture during CI.
  // The initial library response can update its visible summary before
  // Preact publishes the state snapshot. Either observable state is sufficient
  // to establish that the async refresh finished before inserting fixtures.
  await page.waitForFunction(()=>{
    const summary=window.__PFC_LIBRARY_UI_STATE__?.summary
      || document.querySelector('#librarySummary')?.textContent || '';
    return window.__PFC_PREACT_LIBRARY__===true
      && summary.includes('stored on this controller');
  });
  const endpoint=await page.evaluate(async()=>{
    const result=await fetch('/api/library/readiness');
    return {status:result.status,data:await result.json()};
  });
  assert.equal(endpoint.status,200);
  assert.ok(Array.isArray(endpoint.data.files),'status-only endpoint must be available');
  const cases=[
    ['ready','Ready now'],['offline','Printer offline'],['busy','Printer busy'],
    ['attention','Needs attention'],['incompatible','Incompatible']
  ];
  const files=cases.map(([level,label],i)=>({
    id:'availability-'+level,
    fileName:'Availability '+label+'.3mf',
    sizeText:'10 KB',description:'',
    printerTarget:'Any supported printer',requirements:'ASA · 0.4 mm',
    cost:{available:false,value:'Unavailable',detail:'No price'},
    colours:[],warning:'',previewUrl:'',
    readiness:{level,label,detail:level+' printer status preview'},
    historyCount:'0 completed prints',historyLast:'Not printed yet',
    historyAdded:'Added recently'
  }));
  await page.evaluate(files=>{
    document.querySelector('#libraryTableHead').hidden=false;
    window.dispatchEvent(new CustomEvent('pfc:library-ui-state',{
      detail:{summary:'5 readiness cases',files,emptyText:'No files'}
    }));
  },files);
  await page.waitForFunction(()=>document.querySelectorAll('#libraryList .library-readiness').length===5);
  for(const [level,label] of cases){
    const badge=page.locator('[data-library-file="availability-'+level+'"] .library-readiness');
    assert.equal(await badge.innerText(),label);
    assert.ok((await badge.getAttribute('class')).includes('library-readiness-'+level));
    assert.match(await badge.getAttribute('title'),/printer status preview/);
    assert.equal(await badge.getAttribute('data-library-filter-readiness'),level);
    assert.equal(await badge.getAttribute('aria-label'),'Filter library by status: '+label);
  }
  const values=await page.locator('#libraryReadinessFilter option').evaluateAll(
    options=>options.map(option=>option.value));
  assert.ok(values.includes('offline') && values.includes('busy'),'availability filters must be offered');
  for(const theme of ['dark','light']){
    await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
    for(const level of ['busy','offline']){
      const badge=page.locator('[data-library-file="availability-'+level+'"] .library-readiness');
      const style=await badge.evaluate(element=>({
        bg:getComputedStyle(element).backgroundColor,
        color:getComputedStyle(element).color
      }));
      assert.ok(style.color && style.bg,'availability badge must use theme-aware styles');
    }
  }
  // Status chips use the same delegated facet handler as category/tag chips.
  // Real controller state may contain fewer matching files than this temporary
  // display fixture; all subsequently visible rows must match the selected
  // status, and the dropdown must expose the active filter.
  await page.locator('[data-library-file="availability-offline"] .library-readiness').click();
  assert.equal(await page.locator('#libraryReadinessFilter').inputValue(),'offline');
  assert.equal(await page.locator('#libraryAdvancedFilters').evaluate(element=>element.open),true);
  const displayed=await page.locator('#libraryList [data-library-file] .library-readiness').evaluateAll(
    items=>items.map(item=>item.dataset.libraryFilterReadiness));
  assert.ok(displayed.every(level=>level==='offline'),'click must show only matching readiness');
  await page.locator('#libraryClearFiltersBtn').click();
  assert.equal(await page.locator('#libraryReadinessFilter').inputValue(),'','clear filters must restore all statuses');

  // Also verify native keyboard activation, without selecting the file row.
  await page.evaluate(files=>window.dispatchEvent(new CustomEvent('pfc:library-ui-state',{
    detail:{summary:'5 readiness cases',files,emptyText:'No files'}
  })),files);
  const keyboardBadge=page.locator('[data-library-file="availability-attention"] .library-readiness');
  await keyboardBadge.focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#libraryReadinessFilter').inputValue(),'attention');
  assert.equal(await page.locator('#libraryQueueSelectedBtn').isDisabled(),true,
    'using status badges must not select a file');
  await page.locator('#libraryClearFiltersBtn').click();
  console.log('Chromium: Print Library readiness availability badges PASS');
}

async function printerMapSmoke(browser, url) {
  const context = await browser.newContext({ viewport:{ width:1365, height:900 } });
  const page = await context.newPage();
  const printer = { id:'map-p1', name:'Workshop Bambu Lab A1', model:'A1', adapterType:'bambu-lab',
    online:true, status:{ status:'printing' } };
  const unknownPrinter = { id:'map-unknown', name:'Unknown model', model:'Unknown', adapterType:'unknown' };
  const secondPrinter = { ...printer, id:'map-p2', name:'Second printer' };
  const fleet = { printers:[printer, unknownPrinter, secondPrinter], queue:{
    bedClearance:[{ printerId:printer.id, printerName:printer.name }],
    jobs:[
    { id:'queued-1', printerId:printer.id, printerName:printer.name, fileName:'Workshop job.gcode', status:'queued' },
    { id:'active-copy', printerId:printer.id, fileName:'Workshop production copy.gcode', productionBatchId:'batch-1', status:'printing' },
    { id:'other-queued', printerId:secondPrinter.id, fileName:'Other job.gcode', status:'queued' },
    { id:'old-job', printerId:printer.id, fileName:'Completed job.gcode', status:'completed' }
  ] },
    alerts:{ attentionPrinterIds:[printer.id] } };
  const alerts = [printer, secondPrinter].map(device => ({
    id:device.id, printer:{ id:device.id, name:device.name }, title:`Alert for ${device.name}`,
    severity:'warning', createdAt:'2026-11-01T09:00:00Z'
  }));
  const testDisplayToken = 'm'.repeat(43);
  let displayToken = '';
  let clearanceSubmissions = 0;
  const store = { version:1, maps:[{ id:'upstairs', name:'Upstairs', revision:1, placements:[], items:[
    { id:'join-h', type:'wall', axis:'horizontal', label:'', x:30, y:30, width:120, height:40 },
    { id:'join-v', type:'wall', axis:'vertical', label:'', x:150, y:30, width:40, height:120 },
    { id:'door-left', type:'wall', axis:'horizontal', label:'', x:210, y:90, width:40, height:40 },
    { id:'door-right', type:'wall', axis:'horizontal', label:'', x:410, y:90, width:80, height:40 },
    { id:'door-h', type:'door', label:'', rotation:0, x:270, y:70, width:120, height:80 },
    { id:'door-above', type:'wall', axis:'vertical', label:'', x:350, y:90, width:40, height:60 },
    { id:'door-v', type:'door', label:'', rotation:90, mirrored:true, x:330, y:170, width:80, height:100 },
    { id:'window-wall', type:'wall', axis:'vertical', label:'', x:220, y:110, width:40, height:180 },
    { id:'window-v', type:'window', label:'Old label', x:210, y:140, width:40, height:100 },
    { id:'window-left', type:'wall', axis:'horizontal', label:'', x:10, y:225, width:40, height:40 },
    { id:'window-right', type:'wall', axis:'horizontal', label:'', x:170, y:225, width:60, height:40 },
    { id:'window-h', type:'window', label:'', x:60, y:220, width:100, height:40 }
  ] }] };
  await context.route('**/dashboard-preact.js', route => route.abort());
  await context.route('**/api/fleet', route => route.fulfill({ json:fleet }));
  await context.route('**/api/queue', route => route.fulfill({ json:fleet.queue }));
  await context.route('**/api/queue/bed-clearance/map-p1', route => {
    assert.equal(route.request().method(), 'POST');
    clearanceSubmissions++;
    fleet.queue.bedClearance = [];
    return route.fulfill({ json:{ queue:fleet.queue } });
  });
  await context.route(/\/api\/alerts\?/, route => {
    const printerId = new URL(route.request().url()).searchParams.get('printerId');
    return route.fulfill({ json:{ alerts:{
      unreadCount:2, history:printerId ? alerts.filter(alert => alert.printer.id === printerId) : alerts
    } } });
  });
  await context.route('**/api/events', route => route.fulfill({
    headers:{ 'content-type':'text/event-stream' }, body:`event: fleet\ndata: ${JSON.stringify(fleet)}\n\n`
  }));
  await context.route('**/api/printer-maps', route => {
    if (route.request().method() === 'POST') {
      store.maps.push({ ...route.request().postDataJSON(), id:'workshop', revision:1 });
      return route.fulfill({ status:201, json:store });
    }
    return route.fulfill({ json:store });
  });
  await context.route('**/api/printer-maps/workshop/display-link', route => {
    const method = route.request().method();
    if (method === 'POST') displayToken = testDisplayToken;
    if (method === 'DELETE') displayToken = '';
    return route.fulfill({ json:{ token:displayToken } });
  });
  try {
    await page.goto(url + '/');
    await page.waitForFunction(() => window.__PFC_FRONTEND_BOOTED__ === true);
    const newMap = page.getByRole('button', { name:'New map', exact:true });
    await page.locator('#printerMapBtn').click();
    await newMap.click();
    const mapSelect = page.locator('#printerMapSelect');
    assert.equal(await mapSelect.isVisible(), false, 'creating a map hides the room selector');
    assert.equal(await page.getByRole('button', { name:'Full screen', exact:true }).isVisible(), false);
    await page.getByLabel('Map name').fill('Workshop');
    const picker = page.locator('#printerMapAvailable');
    const pickerToggle = picker.locator('summary');
    const placeSelected = page.getByRole('button', { name:'Place selected', exact:true });
    const columns = page.getByRole('spinbutton', { name:'Map width (steps)', exact:true });
    const rows = page.getByRole('spinbutton', { name:'Map height (steps)', exact:true });
    const [initialColumns, initialRows] = await Promise.all([columns.inputValue(), rows.inputValue()]);
    await columns.fill('1');
    await rows.fill('1');
    await rows.press('Tab');
    assert.ok(await placeSelected.isDisabled());
    await pickerToggle.press('Space');
    await picker.getByRole('checkbox', { name:printer.name, exact:true }).check();
    await picker.getByRole('checkbox', { name:secondPrinter.name, exact:true }).check();
    assert.match(await pickerToggle.innerText(), /2 selected/);
    await placeSelected.click();
    assert.match(await page.locator('#printerMapError').innerText(), /Not enough free space/);
    assert.equal(await page.locator('#printerMapCanvas [data-printer-id]').count(), 0,
      'a batch that cannot fit leaves the map unchanged');
    assert.match(await pickerToggle.innerText(), /2 selected/, 'a failed placement retains the selection');
    await columns.fill(initialColumns);
    await rows.fill(initialRows);
    await rows.press('Tab');
    await pickerToggle.click();
    await picker.getByRole('checkbox', { name:secondPrinter.name, exact:true }).uncheck();
    await placeSelected.click();
    const marker = page.locator('#printerMapCanvas [data-printer-id="map-p1"]');
    await marker.waitFor();
    const image = marker.locator('img');
    assert.equal(await image.getAttribute('src'), '/assets/printers/a1.webp');
    await image.evaluate(node => node.decode());
    const imageBounds = await image.boundingBox();
    assert.deepEqual([imageBounds.width, imageBounds.height], [120, 64]);
    assert.equal(await marker.locator('.printer-map-placeholder').isVisible(), false,
      'the fallback icon is hidden when the model has artwork');
    assert.equal(await marker.locator('.printer-map-direction').count(), 0);
    assert.equal(await page.getByRole('button', { name:/rotate/i }).count(), 0);
    assert.match(await marker.getAttribute('aria-label'), /Workshop Bambu Lab A1.*Alert.*Printing.*1 queued/);
    assert.equal(await marker.locator('.printer-map-alert').isDisabled(), true, 'map editing reserves tile clicks for selection');
    assert.equal(await marker.locator('.printer-map-clearance').isDisabled(), true, 'map editing disables the clearance action');
    const name = marker.locator('strong');
    const nameLines = await name.evaluate(node => node.offsetHeight / parseFloat(getComputedStyle(node).lineHeight));
    assert.ok(Math.abs(nameLines - 2) < 0.1, 'the printer name wraps onto two lines');
    assert.equal(await name.getAttribute('title'), printer.name);
    const nameBounds = await name.boundingBox();
    const flagBounds = await marker.locator('.printer-map-flags').boundingBox();
    const tileBounds = await marker.boundingBox();
    assert.ok(nameBounds.y + nameBounds.height <= flagBounds.y, 'the name leaves room for the flags');
    assert.ok(flagBounds.y + flagBounds.height <= tileBounds.y + tileBounds.height, 'all flags fit inside the tile');
    const gridPosition = () => marker.evaluate(element => {
      const style = getComputedStyle(element);
      return [style.getPropertyValue('--map-x'), style.getPropertyValue('--map-y')]
        .map(value => Math.round(Number(value) * 20));
    });
    const assertSnapped = async () => {
      const position = await gridPosition();
      assert.deepEqual(position.map(value => value % 20), [10, 10]);
      const pixels = await marker.evaluate(element => {
        const canvas = element.parentElement;
        const origin = canvas.getBoundingClientRect();
        const travel = canvas.querySelector('#printerMapItems').getBoundingClientRect();
        const tile = element.getBoundingClientRect();
        const stepX = travel.width / Number(canvas.style.getPropertyValue('--map-columns'));
        const stepY = travel.height / Number(canvas.style.getPropertyValue('--map-rows'));
        return { stepX, stepY, gridPoint:[(tile.left - origin.left) / stepX, (tile.top - origin.top) / stepY] };
      });
      assert.equal(pixels.stepX, pixels.stepY, 'horizontal and vertical steps have the same distance');
      for (const coordinate of pixels.gridPoint) {
        assert.ok(Math.abs(coordinate - Math.floor(coordinate) - 0.5) < 0.02);
      }
      return position;
    };
    await assertSnapped();
    const bounds = await marker.boundingBox();
    await page.mouse.move(bounds.x + 30, bounds.y + 25);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 220, bounds.y + 80, { steps:4 });
    await page.mouse.up();
    assert.ok((await marker.boundingBox()).x > bounds.x + 150);
    const [dragX, dragY] = await assertSnapped();
    await marker.press('Shift+ArrowDown');
    assert.deepEqual(await assertSnapped(), [dragX, dragY + 60]);
    await marker.press('ArrowLeft');
    let savedPosition = [dragX - 20, dragY + 60];
    assert.deepEqual(await assertSnapped(), savedPosition);
    const paletteButton = type => page.locator(`#printerMapPalette [data-map-item-type="${type}"]`);
    assert.equal(await page.locator('#printerMapPalette button').count(), 17);
    assert.equal(await paletteButton('aisle').count(), 0);
    await page.getByRole('button', { name:'Add zone', exact:true }).press('Enter');
    const zone = page.locator('.printer-map-item[data-kind="zone"]');
    const label = page.getByRole('textbox', { name:'Item label', exact:true });
    assert.equal(await label.isVisible(), false, 'selection alone does not open the label editor');
    assert.equal(await page.locator('#printerMapItemEditor input').count(), 0);
    await zone.dblclick({ position:{ x:20, y:20 } });
    assert.equal(await label.inputValue(), 'Zone');
    const labelBoundsInZone = await label.boundingBox();
    const zoneBeforeRename = await zone.boundingBox();
    assert.ok(Math.abs(labelBoundsInZone.y + labelBoundsInZone.height
      - zoneBeforeRename.y - zoneBeforeRename.height) <= 1, 'label editing takes place at the bottom of the item');
    await label.fill('Post-processing');
    await label.press('ArrowLeft');
    assert.deepEqual(await zone.boundingBox(), zoneBeforeRename, 'caret keys do not move the item');
    await label.press('Enter');
    assert.equal(await zone.innerText(), 'Post-processing');
    await zone.press('F2');
    await label.fill('Discarded');
    await label.press('Escape');
    assert.equal(await zone.innerText(), 'Post-processing');
    const initialZone = await zone.boundingBox();
    await page.mouse.move(initialZone.x + 20, initialZone.y + 20);
    await page.mouse.down();
    await page.mouse.move(initialZone.x + 65, initialZone.y + 45, { steps:4 });
    await page.mouse.up();
    assert.ok((await zone.boundingBox()).x > initialZone.x + 25, 'layout items are draggable');
    const resizeHandleBy = async (handle, dx, dy) => {
      await handle.scrollIntoViewIfNeeded();
      const { x, y } = await handle.boundingBox();
      await page.mouse.move(x + 8, y + 8);
      await page.mouse.down();
      await page.mouse.move(x + 8 + dx, y + 8 + dy, { steps:4 });
      await page.mouse.up();
    };
    const resizeBy = (item, dx, dy, edge = 'right') => resizeHandleBy(item.locator(`[data-map-resize="${edge}"]`), dx, dy);
    const beforeResize = await zone.boundingBox();
    await resizeBy(zone, 40, 20);
    assert.ok((await zone.boundingBox()).width > beforeResize.width + 20, 'zones resize from the corner');
    const resize = zone.locator('[data-map-resize="right"]');
    await resize.scrollIntoViewIfNeeded();
    const edgeHandle = await resize.boundingBox();
    const canvasBounds = await page.locator('#printerMapCanvas').boundingBox();
    const originalX = await zone.evaluate(node => Number(node.style.getPropertyValue('--map-x')));
    await page.mouse.move(edgeHandle.x + 8, edgeHandle.y + 8);
    await page.mouse.down();
    await page.mouse.move(canvasBounds.x + canvasBounds.width - 5, edgeHandle.y + 8, { steps:4 });
    await page.mouse.up();
    const resizedAtEdge = await zone.evaluate(node => ({
      x:Number(node.style.getPropertyValue('--map-x')),
      steps:Number(node.style.getPropertyValue('--map-item-width'))
    }));
    assert.equal(resizedAtEdge.x, originalX, 'the opposite edge stays anchored while dragging');
    assert.equal(resizedAtEdge.steps, Math.floor(50 - originalX),
      'dragging stops at the last whole step inside the room');
    await resizeBy(zone, (16 - resizedAtEdge.steps) * 15, 0);
    assert.equal(await zone.evaluate(element => element.style.getPropertyValue('--map-item-width')), '16');
    const geometry = item => item.evaluate(node => ['--map-x', '--map-y', '--map-item-width', '--map-item-height']
      .map(key => Number(node.style.getPropertyValue(key))));
    const zoneBeforeLeft = await geometry(zone);
    const [zoneX, zoneY, zoneWidth, zoneHeight] = zoneBeforeLeft;
    await resizeBy(zone, -30, 15, 'left');
    assert.deepEqual(await geometry(zone), [zoneX - 2, zoneY, zoneWidth + 2, zoneHeight + 1],
      'the bottom-left handle keeps the top-right corner anchored');
    await resizeBy(zone, 30, -15, 'left');
    assert.deepEqual(await geometry(zone), zoneBeforeLeft, 'the bottom-left handle can shrink both dimensions');
    assert.equal(await page.getByRole('button', { name:'Box select' }).count(), 0);
    const viewport = page.locator('#printerMapViewport');
    await viewport.scrollIntoViewIfNeeded();
    await viewport.evaluate(element => element.scrollTo(0, 0));
    const zonePosition = () => zone.evaluate(node => ['--map-x', '--map-y']
      .map(key => Math.round(Number(node.style.getPropertyValue(key)) * 20)));
    const beforeGroup = await zonePosition();
    const targets = await Promise.all([marker.boundingBox(), zone.boundingBox()]);
    const left = Math.min(...targets.map(rect => rect.x)) - 4;
    const top = Math.min(...targets.map(rect => rect.y)) - 4;
    const right = Math.max(...targets.map(rect => rect.x + rect.width)) + 4;
    const bottom = Math.max(...targets.map(rect => rect.y + rect.height)) + 4;
    await page.mouse.move(left, top);
    await page.mouse.down();
    await page.mouse.move(right, bottom, { steps:4 });
    await page.locator('#printerMapBox').waitFor();
    await page.mouse.up();
    await page.getByText('2 selected.', { exact:false }).waitFor();
    assert.equal(await marker.getAttribute('aria-pressed'), 'true');
    assert.equal(await zone.getAttribute('aria-pressed'), 'true');
    const groupedTile = await marker.boundingBox();
    await page.mouse.move(groupedTile.x + 24, groupedTile.y + 24);
    await page.mouse.down();
    await page.mouse.move(groupedTile.x + 80, groupedTile.y + 60, { steps:4 });
    await page.mouse.up();
    const groupPosition = await gridPosition();
    const displacement = groupPosition.map((value, index) => value - savedPosition[index]);
    assert.ok(displacement.every(value => value > 0), 'dragging a selected tile moves the group');
    assert.deepEqual(await zonePosition(), beforeGroup.map((value, index) => value + displacement[index]));
    await marker.press('ArrowRight');
    savedPosition = [groupPosition[0] + 20, groupPosition[1]];
    assert.deepEqual(await gridPosition(), savedPosition);
    const savedZonePosition = [beforeGroup[0] + displacement[0] + 20, beforeGroup[1] + displacement[1]];
    assert.deepEqual(await zonePosition(), savedZonePosition);
    for (const type of ['label', 'bench', 'rack', 'wall', 'door', 'rectangle', 'line']) {
      await paletteButton(type).click();
      const item = page.locator(`.printer-map-item[data-kind="${type}"]`);
      assert.equal(await item.count(), 1);
      if (type === 'bench') {
        const finish = item.locator('.printer-map-bench-finish');
        const pattern = finish.locator('pattern');
        assert.ok(await finish.isVisible(), 'the bench shows its butcher-block finish');
        assert.equal(await pattern.getAttribute('patternUnits'), 'userSpaceOnUse');
        assert.equal(await pattern.getAttribute('patternTransform'), null, 'wide benches have horizontal grain');
        for (let step = 0; step < 6; step++) await item.press('Shift+ArrowDown');
        await resizeBy(item, 0, 120);
        assert.equal(await pattern.getAttribute('patternTransform'), 'rotate(90)', 'tall benches have vertical grain');
        await resizeBy(item, 0, -15);
        assert.equal(await item.evaluate(node => node.offsetWidth), await item.evaluate(node => node.offsetHeight));
        assert.equal(await pattern.getAttribute('patternTransform'), null, 'square benches have horizontal grain');
        await resizeBy(item, 0, -105);
        for (let step = 0; step < 6; step++) await item.press('Shift+ArrowUp');
      }
      if (type === 'rack') {
        const finish = await item.evaluate(node => getComputedStyle(node).backgroundImage);
        assert.equal(finish.match(/repeating-linear-gradient/g)?.length, 2, 'the rack shows a wire mesh deck');
        assert.equal(finish.match(/radial-gradient/g)?.length, 4, 'the rack shows four round corner posts');
      }
      if (type === 'door') {
        await page.locator('select[name="doorRotation"]').selectOption('270');
        await page.getByRole('button', { name:'Flip hinge' }).click();
        assert.equal(await page.getByRole('button', { name:'Flip hinge' }).getAttribute('aria-pressed'), 'true');
      }
      if (type === 'wall') {
        assert.equal(await item.evaluate(node => node.style.getPropertyValue('--map-item-height')), '2',
          'a horizontal wall has a fixed two-step height');
      }
      if (type === 'line') {
        await page.locator('select[name="lineAxis"]').selectOption('vertical');
        await resizeBy(item, 30, 0);
        assert.equal(await item.evaluate(node => node.style.getPropertyValue('--map-item-width')), '2',
          'a vertical line has a fixed two-step width');
      }
      if (type === 'rectangle') {
        // Put the resize handle clear of the printer tiles before dragging it.
        for (let step = 0; step < 4; step++) await item.press('Shift+ArrowRight');
        for (let step = 0; step < 6; step++) await item.press('Shift+ArrowDown');
        const canvas = page.locator('#printerMapCanvas');
        const initialCanvas = await canvas.boundingBox();
        const initialPrinterOffset = await marker.evaluate(node => [node.offsetLeft, node.offsetTop]);
        await resizeBy(item, 30, 30);
        const resizedCanvas = await canvas.boundingBox();
        assert.deepEqual([resizedCanvas.width, resizedCanvas.height], [initialCanvas.width, initialCanvas.height]);
        assert.deepEqual(await marker.evaluate(node => [node.offsetLeft, node.offsetTop]), initialPrinterOffset,
          'resizing items preserves the existing grid and printer position');
      }
    }
    const door = page.locator('.printer-map-item[data-kind="door"]');
    assert.equal(await door.locator('.printer-map-door-symbol path[stroke-dasharray]').isVisible(), true);
    const doorTransform = () => door.locator('svg g').getAttribute('transform');
    const savedDoorTransform = await doorTransform();
    assert.equal(savedDoorTransform, 'translate(100 80) rotate(270) translate(80 0) scale(-1 1)');
    for (const type of ['label', 'zone']) {
      const item = page.locator(`.printer-map-item[data-kind="${type}"]`);
      const objectBounds = await item.boundingBox();
      const labelBounds = await item.locator('.printer-map-item-label').boundingBox();
      const bottomInset = objectBounds.y + objectBounds.height - labelBounds.y - labelBounds.height;
      assert.ok(labelBounds.y >= objectBounds.y && bottomInset >= 0 && bottomInset <= 2,
        `${type} label sits inside the bottom edge`);
    }
    await paletteButton('line').click();
    await page.getByRole('button', { name:'Remove item' }).click();
    assert.equal(await page.locator('.printer-map-item').count(), 8);
    const roomObjects = ['controller', 'plant-pot', 'window', 'chair', 'stool', 'bin', 'computer'];
    const objectOnMap = type => page.locator(`.printer-map-item[data-kind="${type}"]`);
    await paletteButton('floor').press('Enter');
    const floor = objectOnMap('floor');
    assert.equal(await floor.getAttribute('aria-label'), 'Floor');
    await floor.press('Escape');
    await floor.scrollIntoViewIfNeeded();
    const unselectedFloor = await floor.boundingBox();
    const floorPoint = { x:unselectedFloor.width - 55, y:65 };
    const start = { x:unselectedFloor.x + floorPoint.x, y:unselectedFloor.y + floorPoint.y };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 25, start.y + 20);
    assert.ok(await page.locator('#printerMapBox').isVisible(), 'an unselected floor can start box selection');
    await page.mouse.up();
    await floor.click({ position:floorPoint });
    assert.equal(await floor.getAttribute('aria-pressed'), 'true', 'clicking the floor surface selects it');
    const beforeFloorDrag = await floor.boundingBox();
    const floorDragX = beforeFloorDrag.x + floorPoint.x;
    const floorDragY = beforeFloorDrag.y + floorPoint.y;
    await page.mouse.move(floorDragX, floorDragY);
    await page.mouse.down();
    await page.mouse.move(floorDragX + 30, floorDragY + 15, { steps:4 });
    await page.mouse.up();
    const movedFloor = await floor.boundingBox();
    assert.deepEqual([movedFloor.x - beforeFloorDrag.x, movedFloor.y - beforeFloorDrag.y], [30, 15],
      'dragging a selected floor surface moves it');
    const floorHandle = page.locator('#printerMapFloorResize');
    const overlappingRack = objectOnMap('rack');
    await overlappingRack.evaluate(node => {
      const corner = document.querySelector('#printerMapFloorResize');
      node.style.left = `${corner.offsetLeft - 30}px`;
      node.style.top = `${corner.offsetTop - 30}px`;
    });
    try {
      await resizeHandleBy(floorHandle, 15, 15);
    } finally {
      await overlappingRack.evaluate(node => {
        node.style.removeProperty('left');
        node.style.removeProperty('top');
      });
    }
    const floorLeft = page.locator('.printer-map-floor-resize[data-map-resize="left"]');
    const floorBeforeLeft = await geometry(floor);
    const [floorX, floorY, floorWidth, floorHeight] = floorBeforeLeft;
    await resizeHandleBy(floorLeft, -15, 0);
    assert.deepEqual(await geometry(floor), [floorX - 1, floorY, floorWidth + 1, floorHeight]);
    await resizeHandleBy(floorLeft, 15, 0);
    assert.deepEqual(await geometry(floor), floorBeforeLeft);
    await paletteButton('shelf').press('Enter');
    const unlabelledItems = ['floor', 'bench', 'rack', 'shelf'];
    for (const type of unlabelledItems) {
      const item = objectOnMap(type);
      assert.equal(await item.innerText(), '', `${type} has no label`);
      assert.equal(await item.getAttribute('aria-keyshortcuts'), null);
      await item.press('F2');
      assert.equal(await label.isVisible(), false, `${type} has no label editor`);
    }
    const startPaletteDrag = async type => {
      const button = paletteButton(type);
      await button.scrollIntoViewIfNeeded();
      const bounds = await button.boundingBox();
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await page.mouse.down();
    };
    for (const type of roomObjects.slice(0, -1)) {
      if (type === 'chair') {
        await startPaletteDrag(type);
        await page.mouse.move(5, 5, { steps:4 });
        await page.mouse.up();
        assert.equal(await objectOnMap(type).count(), 0, 'dropping outside the room cancels placement');
      }
      await paletteButton(type).click();
    }
    const computer = objectOnMap('computer');
    await startPaletteDrag('computer');
    const roomGrid = await page.locator('#printerMapItems').boundingBox();
    await page.mouse.move(roomGrid.x + 462, roomGrid.y + 259, { steps:8 });
    const preview = page.locator('#printerMapItemPreview');
    await preview.waitFor();
    const previewBounds = await preview.boundingBox();
    assert.ok(Math.abs(previewBounds.x + previewBounds.width / 2 - roomGrid.x - 462) < 8
      && Math.abs(previewBounds.y + previewBounds.height / 2 - roomGrid.y - 259) < 8,
    'the preview centres the item under the pointer and snaps it to the grid');
    const position = item => item.evaluate(node => ['--map-x', '--map-y'].map(key => node.style.getPropertyValue(key)));
    const dropPosition = await position(preview);
    await page.mouse.up();
    await preview.waitFor({ state:'hidden' });
    assert.deepEqual(await position(computer), dropPosition, 'the new item snaps to its preview position');
    assert.equal(await computer.count(), 1, 'a successful drop places exactly one item');
    for (const type of roomObjects) {
      assert.ok(await objectOnMap(type).locator('svg.printer-map-object-symbol').isVisible(), `${type} has a map symbol`);
      if (type !== 'window') {
        assert.ok(await objectOnMap(type).locator('.printer-map-furniture').isVisible(), `${type} uses the selected artwork`);
        assert.equal(await paletteButton(type).locator('svg defs').count(), 0, `${type} retains its outline palette icon`);
      }
      if (type !== 'controller') {
        assert.equal(await objectOnMap(type).innerText(), '', `${type} has no on-map label`);
        await objectOnMap(type).press('F2');
        assert.equal(await label.isVisible(), false, `${type} has no inline label editor`);
      }
    }
    const controllerItem = objectOnMap('controller');
    assert.equal(await controllerItem.innerText(), 'Controller');
    assert.equal(await controllerItem.locator('.printer-map-controller-mark polygon').count(), 3,
      'the Controller item shows the three-layer brand mark');
    assert.equal(await paletteButton('window').locator('svg path').getAttribute('d'), 'M2 24h44m-22-20v40');
    const windowPlan = objectOnMap('window').locator('.printer-map-window-plan');
    assert.equal(await windowPlan.locator('.printer-map-window-frame').getAttribute('width'), '160');
    const mullions = windowPlan.locator('.printer-map-window-mullions');
    assert.equal((await mullions.getAttribute('d')).match(/M/g)?.length, 2,
      'two steel mullions divide the opening into three sections');
    assert.match(await windowPlan.getAttribute('transform'), /^translate\(0 /);
    const chair = objectOnMap('chair');
    const stool = objectOnMap('stool');
    const rotate = page.getByRole('button', { name:'Rotate 90°', exact:true });
    await chair.press('Space');
    assert.equal(await chair.locator('[data-map-resize]').count(), 0, 'chairs cannot be resized');
    await rotate.click();
    const chairDrawing = chair.locator('.printer-map-furniture');
    assert.equal(await chairDrawing.getAttribute('viewBox'), '0 0 60 48');
    assert.equal(await chairDrawing.locator(':scope > g').getAttribute('transform'), 'translate(60 0) rotate(90)');
    await stool.press('Space');
    assert.equal(await stool.locator('[data-map-resize]').count(), 0, 'stools cannot be resized');
    const bench = objectOnMap('bench');
    await bench.scrollIntoViewIfNeeded();
    for (const seat of [chair, stool]) {
      assert.ok(await seat.evaluate(node => {
        const bench = document.querySelector('.printer-map-item[data-kind="bench"]');
        const original = node.style.cssText;
        try {
          node.style.left = `${bench.offsetLeft + 10}px`;
          node.style.top = `${bench.offsetTop + 10}px`;
          const { x, y } = node.getBoundingClientRect();
          const hits = document.elementsFromPoint(x + 5, y + 5);
          return hits.includes(node) && hits.includes(bench) && hits.indexOf(bench) < hits.indexOf(node);
        } finally {
          node.style.cssText = original;
        }
      }), 'the bench covers overlapping seating');
    }
    await computer.press('Shift+ArrowRight');
    assert.equal(await computer.locator('[data-map-resize]').count(), 0, 'computers cannot be resized');
    await rotate.click();
    const computerDrawing = computer.locator('.printer-map-furniture');
    assert.equal(await computerDrawing.getAttribute('viewBox'), '0 0 48 72');
    const glowFollowsKeyboard = await computerDrawing.locator('.printer-map-workstation-glow').evaluate(node => {
      const transform = node.getCTM();
      return transform.c < 0 && Math.abs(transform.d) < .001;
    });
    assert.ok(glowFollowsKeyboard, 'the glow turns toward the keyboard when the workstation rotates');
    const [computerX, computerY, , computerHeight] = await geometry(computer);
    const [chairX, chairY, chairWidth, chairHeight] = await geometry(chair);
    const chairTarget = [computerX - chairWidth - 1, computerY + (computerHeight - chairHeight) / 2];
    const moveChair = async (delta, positive, negative) => {
      const key = delta > 0 ? positive : negative;
      const halfSteps = Math.abs(delta * 2);
      for (let i = 0; i < Math.floor(halfSteps / 6); i++) await chair.press(`Shift+${key}`);
      for (let i = 0; i < halfSteps % 6; i++) await chair.press(key);
    };
    await moveChair(chairTarget[0] - chairX, 'ArrowRight', 'ArrowLeft');
    await moveChair(chairTarget[1] - chairY - .5, 'ArrowDown', 'ArrowUp');
    assert.deepEqual((await geometry(chair)).slice(0, 2), [chairTarget[0], chairTarget[1] - .5]);
    await chair.scrollIntoViewIfNeeded();
    const chairBounds = await chair.boundingBox();
    const chairCentre = { x:chairBounds.x + chairBounds.width / 2, y:chairBounds.y + chairBounds.height / 2 };
    await page.mouse.move(chairCentre.x, chairCentre.y);
    await page.mouse.down();
    await page.mouse.move(chairCentre.x, chairCentre.y + 7.5, { steps:4 });
    await page.mouse.up();
    assert.deepEqual((await geometry(chair)).slice(0, 2), chairTarget,
      'a half-step drag centres the chair in front of the rotated computer');
    const [stoolX, stoolY] = await geometry(stool);
    await stool.press('ArrowRight');
    assert.deepEqual((await geometry(stool)).slice(0, 2), [stoolX + .5, stoolY],
      'stools also move a half step with an arrow key');
    const printerDensity = page.locator('select[name="printerDensity"]');
    const standardBounds = await marker.boundingBox();
    await printerDensity.selectOption('compact');
    const compactBounds = await marker.boundingBox();
    assert.ok(compactBounds.width < standardBounds.width && compactBounds.height < standardBounds.height);
    const compactFlags = await marker.locator('.printer-map-flags').boundingBox();
    assert.ok(compactFlags.y + compactFlags.height <= compactBounds.y + compactBounds.height);
    await columns.fill('90');
    await columns.press('Tab');
    assert.ok(await viewport.evaluate(node => node.scrollWidth > node.clientWidth), 'a wide room scrolls on desktop');
    assert.deepEqual(await assertSnapped(), savedPosition, 'room size does not move the printer');
    await columns.fill('10');
    await columns.press('Tab');
    assert.match(await page.locator('#printerMapError').innerText(), /before shrinking/);
    await columns.fill('54');
    await columns.press('Tab');
    await rows.fill('55');
    await rows.press('Tab');
    await pickerToggle.click();
    await picker.getByRole('checkbox', { name:secondPrinter.name, exact:true }).check();
    await picker.getByRole('checkbox', { name:unknownPrinter.name, exact:true }).check();
    await placeSelected.click();
    const nextMarker = page.locator('#printerMapCanvas [data-printer-id="map-p2"]');
    const extraMarker = page.locator('#printerMapCanvas [data-printer-id="map-unknown"]');
    const [firstTile, secondTile, extraTile] = await Promise.all([marker, nextMarker, extraMarker].map(tile => tile.boundingBox()));
    for (const [a, b] of [[firstTile, secondTile], [firstTile, extraTile], [secondTile, extraTile]]) {
      assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
        'batch placement keeps new and existing printer tiles separate');
    }
    await extraMarker.press('Escape');
    await extraMarker.click();
    await page.getByRole('button', { name:'Return to unplaced', exact:true }).click();
    const assertBenchCentred = async () => {
      const [tile, worktop] = await Promise.all([nextMarker.boundingBox(), bench.boundingBox()]);
      assert.ok(Math.abs(tile.x + tile.width / 2 - worktop.x - worktop.width / 2) < .5,
        'the printer and bench have the same horizontal centre');
    };
    const benchGuide = page.locator('#printerMapBenchGuide');
    for (const density of ['standard', 'compact']) {
      await printerDensity.selectOption(density);
      await nextMarker.scrollIntoViewIfNeeded();
      const [tile, worktop] = await Promise.all([nextMarker.boundingBox(), bench.boundingBox()]);
      const centreX = worktop.x + worktop.width / 2;
      await page.mouse.move(tile.x + tile.width / 2, tile.y + 18);
      await page.mouse.down();
      await page.mouse.move(centreX + 4, worktop.y + 24, { steps:4 });
      await benchGuide.waitFor({ state:'visible' });
      // Compare both elements in one layout snapshot, allowing for subpixel rounding.
      const offsets = await bench.evaluate(node => {
        const worktop = node.getBoundingClientRect();
        const guide = document.querySelector('#printerMapBenchGuide').getBoundingClientRect();
        return [guide.x + guide.width / 2 - worktop.x - worktop.width / 2,
          guide.top - worktop.top, guide.bottom - worktop.bottom];
      });
      assert.ok(offsets.every(offset => Math.abs(offset) < .5),
        `the drag guide spans the bench centreline (centre, top and bottom offsets: ${offsets.join(', ')})`);
      for (const direction of [-1, 1]) {
        await page.mouse.move(centreX + direction * 25, worktop.y + 24);
        await benchGuide.waitFor({ state:'hidden' });
        const side = await nextMarker.boundingBox();
        assert.ok(Math.abs(side.x + side.width / 2 - centreX - direction * 30) < .5,
          `${density} tiles snap to equal steps on either side of the bench centreline`);
      }
      await page.mouse.move(centreX + 4, worktop.y + 24);
      await benchGuide.waitFor({ state:'visible' });
      await page.mouse.up();
      await benchGuide.waitFor({ state:'hidden' });
      await assertBenchCentred();
    }
    await page.getByRole('button', { name:'Save map', exact:true }).click();
    await page.locator('#printerMapEditor').waitFor({ state:'hidden' });
    assert.equal(await mapSelect.isVisible(), true, 'saving restores the room selector');
    assert.deepEqual(Object.keys(store.maps[1].placements[0]).sort(), ['printerId', 'x', 'y']);
    assert.deepEqual([store.maps[1].columns, store.maps[1].rows, store.maps[1].compactPrinters], [54, 55, true]);
    assert.equal(store.maps[1].items.length, 10 + roomObjects.length);
    for (const item of store.maps[1].items.filter(item => unlabelledItems.includes(item.type))) {
      assert.equal(item.label, '');
      item.label = 'Label from an older map';
    }
    const savedFloor = store.maps[1].items.find(item => item.type === 'floor');
    assert.deepEqual([savedFloor.width, savedFloor.height], [620, 420], 'the resized floor is saved');
    assert.deepEqual(store.maps[1].items.slice(-roomObjects.length).map(item => item.type), roomObjects);
    const savedChair = store.maps[1].items.find(item => item.type === 'chair');
    const savedComputer = store.maps[1].items.at(-1);
    assert.equal(savedComputer.label, '');
    savedComputer.label = 'Label from an older map';
    assert.deepEqual([savedChair.width, savedChair.height, savedChair.rotation], [80, 60, 90]);
    assert.deepEqual([savedChair.x, savedChair.y], chairTarget.map(value => value * 20));
    const savedStool = store.maps[1].items.find(item => item.type === 'stool');
    assert.deepEqual([savedStool.width, savedStool.height], [60, 60]);
    assert.deepEqual([savedComputer.width, savedComputer.height, savedComputer.rotation], [60, 80, 90]);
    assert.equal(store.maps[1].items[0].label, 'Post-processing');
    assert.equal(store.maps[1].items[0].width, 320);
    const savedDoor = store.maps[1].items.find(item => item.type === 'door');
    assert.deepEqual([savedDoor.rotation, savedDoor.mirrored, savedDoor.width, savedDoor.height], [270, true, 120, 80]);
    const savedLine = store.maps[1].items.find(item => item.type === 'line');
    assert.deepEqual([savedLine.axis, savedLine.width, savedLine.height], ['vertical', 40, 260]);
    const savedRectangle = store.maps[1].items.find(item => item.type === 'rectangle');
    assert.deepEqual([savedRectangle.width, savedRectangle.height], [260, 200]);
    const savedStyle = await marker.getAttribute('style');
    await page.reload();
    await marker.waitFor();
    await assertBenchCentred();
    assert.ok(await floor.isVisible());
    assert.ok(await floor.evaluate(node => {
      const layer = element => Number(getComputedStyle(element).zIndex) || 0;
      const foreground = node.closest('#printerMapCanvas').querySelectorAll(
        '.printer-map-item:not([data-kind="floor"]), .printer-map-marker');
      return [...foreground].every(element => layer(element) > layer(node));
    }), 'the floor sits below all room items and printers');
    for (const type of roomObjects) {
      assert.ok(await objectOnMap(type).locator('svg.printer-map-object-symbol').isVisible());
    }
    assert.equal(await controllerItem.innerText(), 'Controller', 'the saved Controller item keeps its label');
    for (const type of unlabelledItems) {
      assert.equal(await objectOnMap(type).innerText(), '', `previously saved ${type} labels are hidden`);
    }
    assert.equal(await computer.innerText(), '', 'previously saved computer labels are hidden');
    assert.equal(await chairDrawing.getAttribute('viewBox'), '0 0 60 48');
    assert.deepEqual((await geometry(chair)).slice(0, 2), chairTarget, 'the half-step position survives reload');
    assert.equal(await computerDrawing.getAttribute('viewBox'), '0 0 48 72');
    assert.equal(await marker.getAttribute('style'), savedStyle);
    assert.deepEqual(await assertSnapped(), savedPosition);
    assert.equal((await marker.boundingBox()).width, compactBounds.width);
    assert.equal(await zone.innerText(), 'Post-processing');
    assert.equal(await doorTransform(), savedDoorTransform);
    assert.deepEqual(await page.locator('.printer-map-item[data-kind="rectangle"]').evaluate(node =>
      ['--map-item-width', '--map-item-height'].map(key => node.style.getPropertyValue(key))), ['13', '10']);
    assert.deepEqual(await zonePosition(), savedZonePosition);
    assert.equal(await zone.isEnabled(), false, 'room items are read-only outside edit mode');
    await page.getByRole('button', { name:'Edit map', exact:true }).click();
    assert.equal(await mapSelect.isVisible(), false, 'editing a saved map hides the room selector');
    await page.setViewportSize({ width:320, height:900 });
    assert.ok(await page.locator('#printerMapPalette').evaluate(palette =>
      palette.scrollWidth <= palette.clientWidth
      && palette.firstElementChild.offsetTop < palette.lastElementChild.offsetTop),
    'the palette wraps within a narrow editor');
    await page.setViewportSize({ width:1365, height:900 });
    await zone.press('F2');
    await label.fill('Unsaved rename');
    await label.press('Tab');
    assert.equal(await zone.innerText(), 'Unsaved rename', 'leaving the editor applies the label to the draft');
    await page.getByRole('button', { name:'Cancel', exact:true }).click();
    await mapSelect.waitFor();
    assert.equal(await zone.innerText(), 'Post-processing', 'cancelling the map edit restores its saved label');
    await page.locator('#printerMapSelect').selectOption('upstairs');
    await marker.waitFor({ state:'hidden' });
    await zone.waitFor({ state:'hidden' });
    const verticalWindow = page.locator('[data-map-item-id="window-v"]');
    const windowWall = page.locator('[data-map-item-id="window-wall"]');
    const wallMask = () => windowWall.evaluate(node => getComputedStyle(node, '::before').maskImage);
    assert.equal(await verticalWindow.innerText(), '', 'previously saved labels are hidden');
    assert.equal(await verticalWindow.locator('.printer-map-window-plan').getAttribute('transform'), 'translate(30 0) rotate(90)');
    assert.match(await wallMask(), /linear-gradient/, 'the continuous wall has an opening for the window');
    const horizontalWindow = page.locator('[data-map-item-id="window-h"] .printer-map-window-plan');
    assert.equal(await horizontalWindow.getAttribute('transform'), 'translate(0 25)');
    const wallOffsets = await page.locator('[data-map-item-id="window-left"], [data-map-item-id="window-right"]')
      .evaluateAll(([left, right]) => [
        left.style.getPropertyValue('--map-line-end'), right.style.getPropertyValue('--map-line-start')
      ]);
    assert.deepEqual(wallOffsets, ['-0.5', '-0.5'], 'both walls extend to the horizontal window jambs');
    const connected = await page.locator('[data-map-item-id="join-h"]').evaluate(horizontal => {
      const vertical = document.querySelector('[data-map-item-id="join-v"]');
      const h = horizontal.getBoundingClientRect();
      const v = vertical.getBoundingClientRect();
      const hStroke = getComputedStyle(horizontal, '::before');
      const vStroke = getComputedStyle(vertical, '::before');
      const jointX = v.left + v.width / 2;
      const jointY = h.top + h.height / 2;
      return h.right - parseFloat(hStroke.right) >= jointX
        && v.top + parseFloat(vStroke.top) <= jointY;
    });
    assert.ok(connected, 'touching perpendicular walls meet at their centreline intersection');
    const horizontalDoor = page.locator('[data-map-item-id="door-h"]');
    const verticalDoor = page.locator('[data-map-item-id="door-v"]');
    const assertDoorJoin = async (door, wallId, vertical, after = false) => {
      const aligned = await door.evaluate((node, { wallId, vertical, after }) => {
        const frame = node.querySelector('svg g path');
        const wall = document.querySelector(`[data-map-item-id="${wallId}"]`);
        const origin = new DOMPoint(0, 0).matrixTransform(frame.getScreenCTM());
        const reverse = frame.getScreenCTM()[vertical ? 'b' : 'a'] < 0;
        const frameEnd = frame.getPointAtLength(frame.getTotalLength()).matrixTransform(frame.getScreenCTM());
        const jamb = after !== reverse ? frameEnd : origin;
        const bounds = wall.getBoundingClientRect();
        const stroke = getComputedStyle(wall, '::before');
        const wallEnd = after
          ? (vertical ? bounds.top + parseFloat(stroke.top) : bounds.left + parseFloat(stroke.left))
          : (vertical ? bounds.bottom - parseFloat(stroke.bottom) : bounds.right - parseFloat(stroke.right));
        const wallCentre = vertical ? bounds.left + bounds.width / 2 : bounds.top + bounds.height / 2;
        return Math.abs((vertical ? jamb.x : jamb.y) - wallCentre) < 1
          && Math.abs((vertical ? jamb.y : jamb.x) - wallEnd) <= 2.6;
      }, { wallId, vertical, after });
      assert.ok(aligned, `door meets ${wallId} on the wall centreline`);
    };
    await assertDoorJoin(horizontalDoor, 'door-left', false);
    await assertDoorJoin(horizontalDoor, 'door-right', false, true);
    await assertDoorJoin(verticalDoor, 'door-above', true);
    await page.getByRole('button', { name:'Edit map', exact:true }).click();
    await verticalWindow.press('Shift+ArrowRight');
    assert.equal(await wallMask(), 'none', 'moving the window away restores the wall stroke');
    await verticalWindow.press('Shift+ArrowLeft');
    assert.match(await wallMask(), /linear-gradient/, 'moving the window back restores the opening');
    await horizontalDoor.press('F2');
    await label.press('Escape');
    await resizeBy(horizontalDoor, 15, 30);
    assert.equal(await horizontalDoor.locator('svg').getAttribute('viewBox'), '0 0 140 120');
    await assertDoorJoin(horizontalDoor, 'door-left', false);
    await assertDoorJoin(horizontalDoor, 'door-right', false, true);
    await verticalDoor.press('F2');
    await label.press('Escape');
    await resizeBy(verticalDoor, 30, 15);
    assert.equal(await verticalDoor.locator('svg').getAttribute('viewBox'), '0 0 120 120');
    await assertDoorJoin(verticalDoor, 'door-above', true);
    await page.getByRole('button', { name:'Cancel', exact:true }).click();
    await mapSelect.waitFor();
    await page.locator('#printerMapSelect').selectOption('');
    assert.equal(await page.getByRole('button', { name:'Full screen', exact:true }).isVisible(), false);
    const unknown = page.locator('#printerMapUnplaced [data-printer-id="map-unknown"]');
    await unknown.locator('.printer-map-placeholder').waitFor();
    assert.equal(await unknown.locator('img').isVisible(), false);
    await page.locator('#printerMapSelect').selectOption('workshop');
    await marker.waitFor();
    await page.addStyleTag({ content:'#printerMapViewport::-webkit-scrollbar { width:15px; height:15px; }' });
    const mapMotion = page.getByRole('switch', { name:'Enable animation' });
    for (const theme of ['light', 'dark']) {
      await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
      for (const width of [1365, 900, 760, 620, 390, 320]) {
        await page.setViewportSize({ width, height:900 });
        assert.ok(await mapMotion.isVisible(), 'the animation switch keeps its visible label');
        const switchStyles = await mapMotion.evaluate(node => {
          const appearance = control => {
            const style = getComputedStyle(control);
            return [style.borderRadius, style.minHeight, style.padding, style.backgroundColor, style.borderColor, style.color];
          };
          return [appearance(node), appearance(document.querySelector('#themeToggle'))];
        });
        assert.deepEqual(...switchStyles, 'the animation switch matches the Light/Dark switch');
        const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
        assert.ok(fits, `Printer map fits the ${width}px ${theme} viewport`);
        assert.deepEqual(await assertSnapped(), savedPosition);
        const scroll = await viewport.evaluate(node => {
          const style = getComputedStyle(node);
          const originalLeft = node.scrollLeft;
          node.scrollLeft = 20;
          const canScrollHorizontally = node.scrollLeft > 0;
          node.scrollLeft = originalLeft;
          return {
            visibleWidth:node.clientWidth, mapWidth:node.scrollWidth,
            canvasWidth:node.querySelector('#printerMapCanvas').offsetWidth,
            canScrollHorizontally,
            horizontalBar:node.offsetHeight - node.clientHeight
              - parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth)
          };
        });
        if (scroll.visibleWidth >= scroll.canvasWidth) {
          assert.equal(scroll.mapWidth, scroll.visibleWidth, 'the map fits beside the vertical scrollbar');
          assert.ok(scroll.horizontalBar < 1 && !scroll.canScrollHorizontally, 'a fitting map has no horizontal scrollbar');
        } else {
          assert.ok(scroll.mapWidth > scroll.visibleWidth && scroll.canScrollHorizontally,
            'a narrow viewport retains horizontal scrolling');
        }
        const field = await page.locator('#printerMapSelect').boundingBox();
        const createButton = await newMap.boundingBox();
        const editButton = await page.locator('#printerMapEdit').boundingBox();
        assert.ok(Math.abs(createButton.y - editButton.y) < 1, 'map actions share a row');
        if (width >= 620) {
          assert.ok(Math.abs(field.y - createButton.y) < 1, 'map selector and actions align at the top');
          assert.ok(Math.abs(field.y + field.height - createButton.y - createButton.height) < 1,
            'map selector and actions align at the bottom');
        }
      }
    }
    const fullScreen = page.getByRole('button', { name:'Full screen', exact:true });
    const exitFullScreen = page.getByRole('button', { name:'Exit full screen', exact:true });
    const fullScreenDialog = page.locator('#printerMapFullscreen');
    const canvas = page.locator('#printerMapCanvas');
    const assertFitsFullscreen = async (title = 'Workshop') => {
      await page.waitForFunction(() => {
        const viewport = document.querySelector('#printerMapViewport');
        const canvas = document.querySelector('#printerMapCanvas');
        const outer = viewport.getBoundingClientRect();
        const items = [...canvas.querySelectorAll('.printer-map-marker, .printer-map-item')]
          .map(item => item.getBoundingClientRect());
        const left = Math.min(...items.map(item => item.left));
        const top = Math.min(...items.map(item => item.top));
        const right = Math.max(...items.map(item => item.right));
        const bottom = Math.max(...items.map(item => item.bottom));
        const scale = canvas.getBoundingClientRect().width / canvas.offsetWidth;
        const margin = 2 * parseFloat(getComputedStyle(canvas).getPropertyValue('--map-dot-spacing')) * scale + 2;
        return right > left && bottom > top
          && left >= outer.left - 1 && right <= outer.right + 1
          && top >= outer.top - 1 && bottom <= outer.bottom + 1
          && Math.abs(left + right - outer.left - outer.right) < scale + 2
          && Math.abs(top + bottom - outer.top - outer.bottom) < scale + 2
          && Math.min(outer.width - (right - left), outer.height - (bottom - top)) < margin;
      });
      assert.equal(await viewport.evaluate(node => getComputedStyle(node).overflow), 'clip');
      assert.equal(await fullScreenDialog.getByRole('heading').innerText(), title);
      const header = await fullScreenDialog.evaluate(dialog => {
        const brand = dialog.querySelector('.brand-lockup');
        const sidebar = document.querySelector('.sidebar-brand .brand-lockup');
        const button = dialog.querySelector('#printerMapExitFullscreen');
        const style = getComputedStyle(button);
        const { top, right, height } = button.getBoundingClientRect();
        return {
          sameBrand:brand.isEqualNode(sidebar),
          brandVisible:brand.getBoundingClientRect().width > 0 && brand.querySelector('svg').getBoundingClientRect().height > 0,
          height,
          inset:Math.min(top, innerWidth - right),
          radii:[style.borderTopLeftRadius, style.borderTopRightRadius,
            style.borderBottomRightRadius, style.borderBottomLeftRadius],
          standardRadius:style.getPropertyValue('--ds-radius-sm').trim()
        };
      });
      assert.ok(header.sameBrand && header.brandVisible, 'full screen displays the sidebar brand lockup');
      assert.equal(header.height, 42, 'the exit button uses the standard height');
      assert.deepEqual(header.radii, Array(4).fill(header.standardRadius), 'all exit button corners use the shared radius');
      assert.ok(header.inset >= 4, 'the exit button and its focus outline clear the viewport edges');
      const scale = await canvas.evaluate(node => node.getBoundingClientRect().width / node.offsetWidth);
      if (title === 'Workshop') {
        const tileScale = await marker.evaluate(node => node.getBoundingClientRect().width / node.offsetWidth);
        const itemScale = await zone.evaluate(node => node.getBoundingClientRect().width / node.offsetWidth);
        assert.ok(Math.abs(scale - tileScale) < 0.01, 'printer tiles scale with the entire map');
        assert.ok(Math.abs(scale - itemScale) < 0.01, 'room items scale with the entire map');
      }
      assert.ok(await exitFullScreen.isVisible());
      return scale;
    };
    await fullScreenDialog.evaluate(node => { node.requestFullscreen = undefined; });
    await viewport.evaluate(node => node.scrollTo(100, 100));
    await fullScreen.click();
    await fullScreenDialog.waitFor();
    const narrowScale = await assertFitsFullscreen();
    const fullscreenMotion = fullScreenDialog.getByRole('switch', { name:'Enable animation' });
    assert.ok(await fullscreenMotion.isVisible());
    const motionBefore = await fullscreenMotion.getAttribute('aria-checked');
    await fullscreenMotion.press('Space');
    assert.notEqual(await fullscreenMotion.getAttribute('aria-checked'), motionBefore);
    await fullscreenMotion.press('Space');
    await page.setViewportSize({ width:1365, height:900 });
    assert.ok(await assertFitsFullscreen() > narrowScale, 'the saved map refits when the viewport grows');
    await exitFullScreen.click();
    await fullScreenDialog.waitFor({ state:'hidden' });
    await page.waitForFunction(() => document.activeElement?.id === 'printerMapEnterFullscreen'
      && document.querySelector('#printerMapViewport').parentElement.classList.contains('printer-map-panel'));
    assert.equal(await mapMotion.getAttribute('aria-checked'), motionBefore);
    assert.equal(await viewport.evaluate(node => getComputedStyle(node).overflow), 'auto');
    await page.locator('#printerMapSelect').selectOption('upstairs');
    await page.setViewportSize({ width:1800, height:720 });
    await fullScreen.click();
    assert.ok(await assertFitsFullscreen('Upstairs') > 2, 'a sparse layout fills the view despite unused grid space');
    await exitFullScreen.click();
    await page.waitForFunction(() => document.querySelector('#printerMapViewport').parentElement.classList.contains('printer-map-panel'));
    await page.locator('#printerMapSelect').selectOption('workshop');
    await fullScreenDialog.evaluate(node => { delete node.requestFullscreen; });
    await fullScreen.click();
    await fullScreenDialog.waitFor();
    await assertFitsFullscreen();
    await exitFullScreen.click();
    await page.waitForFunction(() => !document.fullscreenElement
      && document.activeElement?.id === 'printerMapEnterFullscreen'
      && document.querySelector('#printerMapViewport').parentElement.classList.contains('printer-map-panel'));
    const clearBed = marker.getByRole('button', { name:`Mark bed cleared for ${printer.name}` });
    page.once('dialog', dialog => dialog.dismiss());
    await clearBed.click();
    assert.equal(clearanceSubmissions, 0, 'cancelling the clearance prompt submits nothing');
    assert.ok(await clearBed.isVisible());
    await fullScreen.click();
    let clearancePrompt;
    page.once('dialog', dialog => {
      clearancePrompt = dialog.message();
      return dialog.accept();
    });
    await clearBed.press('Enter');
    await clearBed.waitFor({ state:'hidden' });
    assert.match(clearancePrompt, /The next queued job may start immediately/);
    assert.equal(clearanceSubmissions, 1, 'confirming the map action clears just the selected printer');
    assert.ok(await fullScreenDialog.isVisible(), 'clearing a bed keeps the map in full screen');
    await exitFullScreen.click();
    for (const preact of [false, true]) {
      if (preact) {
        await context.unroute('**/dashboard-preact.js');
        await page.reload();
        await preactReady(page);
      }
      await marker.waitFor();
      await fullScreen.click();
      await fullScreenDialog.waitFor();
      const fittedScale = await assertFitsFullscreen();
      await image.click();
      const details = page.locator('#printerDialog');
      await details.waitFor();
      assert.equal(await fullScreenDialog.evaluate(dialog => dialog.open), true,
        'the full-screen map stays open behind Printer Details');
      assert.match(await details.locator('h2').first().innerText(), /Workshop Bambu Lab A1/);
      if (preact) await page.keyboard.press('Escape');
      else await details.getByRole('button', { name:'Close printer details', exact:true }).click();
      await details.waitFor({ state:'hidden' });
      assert.equal(await assertFitsFullscreen(), fittedScale, 'closing Printer Details restores the fitted map');
      await page.waitForFunction(() => document.activeElement?.matches('#printerMapFullscreen .printer-map-details'));

      await marker.getByRole('button', { name:/View queue/ }).click();
      await fullScreenDialog.waitFor({ state:'hidden' });
      assert.equal(new URL(page.url()).searchParams.get('printer'), printer.id);
      const scopedQueue = page.locator('#queueActiveList');
      await scopedQueue.getByText('Workshop job.gcode').waitFor();
      assert.ok(await scopedQueue.getByText('Workshop production copy.gcode').isVisible());
      assert.equal(await scopedQueue.getByText('Other job.gcode').count(), 0);
      assert.equal(await page.locator('.queue-history-section').isVisible(), false);
      await page.getByRole('button', { name:'Show all jobs' }).click();
      await scopedQueue.getByText('Other job.gcode').waitFor();
      await page.goBack();
      await scopedQueue.getByText('Workshop job.gcode').waitFor();
      await page.goBack();
      await marker.waitFor();

      await fullScreen.click();
      await fullScreenDialog.waitFor();
      await marker.getByRole('button', { name:/View alerts/ }).press('Enter');
      await fullScreenDialog.waitFor({ state:'hidden' });
      assert.equal(new URL(page.url()).searchParams.get('printer'), printer.id);
      const scopedAlerts = page.locator('#alertsHistory');
      await scopedAlerts.getByText(`Alert for ${printer.name}`).waitFor();
      assert.equal(await scopedAlerts.getByText(`Alert for ${secondPrinter.name}`).count(), 0);
      assert.equal(await page.locator('#alertsClearHistoryBtn').isVisible(), false);
      await page.getByRole('button', { name:'Show all alerts' }).click();
      await scopedAlerts.getByText(`Alert for ${secondPrinter.name}`).waitFor();
      await page.goBack();
      await scopedAlerts.getByText(`Alert for ${printer.name}`).waitFor();
      await page.goBack();
    }
    await marker.waitFor();
    await page.getByRole('button', { name:'Monitoring link', exact:true }).click();
    const linkDialog = page.getByRole('dialog', { name:'Monitoring link' });
    await linkDialog.getByRole('button', { name:'Create link' }).click();
    const link = linkDialog.getByLabel('Display URL');
    await link.waitFor();
    assert.equal(await link.inputValue(), url + '/map-display#' + testDisplayToken);
    const monitorContext = await browser.newContext({ viewport:{ width:1280, height:720 } });
    try {
      let queued = 3;
      let animationMap;
      let completedAt = null;
      let activity = { alert:false, online:false, printing:false };
      const apiRequests = [];
      await monitorContext.route('**/api/**', async route => {
        const request = route.request();
        const requestUrl = new URL(request.url());
        const endpoint = requestUrl.pathname;
        const headers = await request.allHeaders();
        apiRequests.push({ endpoint, method:request.method(), hasCookie:Boolean(headers.cookie) });
        if (endpoint !== '/api/map-display' || !displayToken || headers.authorization !== `Bearer ${displayToken}`) {
          return route.fulfill({ status:404, json:{} });
        }
        if (requestUrl.searchParams.has('printerId')) {
          assert.equal(requestUrl.searchParams.get('printerId'), printer.id);
          return route.fulfill({ json:{ alerts:[{
            title:'Print failed', severity:'critical', createdAt:'2026-11-01T09:00:00.000Z', read:true
          }] } });
        }
        const map = animationMap || store.maps.find(saved => saved.id === 'workshop');
        return route.fulfill({ json:{ map:{
          ...map, placements:map.placements.filter(item => item.printerId === printer.id)
        }, printers:[{ id:printer.id, name:printer.name, imageKey:'a1', queued, completedAt, ...activity }] } });
      });
      const monitor = await monitorContext.newPage();
      await monitor.addInitScript(() => {
        window.mapEffects = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function(frames, options) {
          if (options?.id?.startsWith('map-')) window.mapEffects.push(options.id);
          return animate.call(this, frames, options);
        };
      });
      await monitor.goto(await link.inputValue());
      await monitor.getByRole('heading', { name:'Workshop', exact:true }).waitFor();
      const monitorTile = monitor.locator('.printer-map-marker');
      await monitorTile.getByText('3 queued').waitFor();
      assert.ok(await monitor.locator('.printer-map-item[data-kind="floor"]').isVisible(), 'the monitor shows the saved floor');
      assert.ok(await monitor.locator('.printer-map-bench-finish').isVisible(), 'the saved bench keeps its finish on the monitoring page');
      for (const type of unlabelledItems) {
        assert.equal(await monitor.locator(`.printer-map-item[data-kind="${type}"]`).innerText(), '',
          `the monitoring page hides previously saved ${type} labels`);
      }
      assert.equal(await monitor.locator('.printer-map-furniture').count(), 6, 'the monitoring page uses the same artwork');
      assert.ok(await monitor.locator('[data-kind="controller"] .printer-map-controller-mark').isVisible(),
        'the monitoring page shows the saved Controller artwork');
      assert.equal(await monitor.locator('[data-kind="chair"] .printer-map-furniture').getAttribute('viewBox'), '0 0 60 48');
      assert.equal(await monitorTile.locator('button, a').count(), 1);
      const monitorAlerts = monitor.getByRole('dialog', { name:`Alerts for ${printer.name}` });
      const monitorAlertButton = scope => scope.getByRole('button', { name:`View alerts for ${printer.name}` });
      await monitorAlertButton(monitorTile).click();
      await monitorAlerts.getByText('Print failed', { exact:true }).waitFor();
      assert.match(await monitorAlerts.locator('li').innerText(), /Critical · Read/);
      assert.equal(await monitorAlerts.getByRole('button').count(), 1, 'monitor alerts have only a Close action');
      await monitorAlerts.getByRole('button', { name:'Close', exact:true }).click();
      await monitorAlerts.waitFor({ state:'hidden' });
      assert.ok(await monitorAlertButton(monitorTile).evaluate(button => document.activeElement === button));
      assert.equal(await monitor.locator('#controllerSidebar, #printerMapSelect, #printerMapEditor, #authOverlay').count(), 0);
      const bounds = await monitor.locator('#printerMapViewport').boundingBox();
      assert.ok(bounds.width > 1200 && bounds.height > 600, 'the map fills the monitoring window');
      assert.equal(await monitor.locator('#printerMapViewport').evaluate(node => getComputedStyle(node).overflow), 'clip');
      assert.deepEqual(await monitor.evaluate(() => window.mapEffects), [], 'loading a snapshot does not replay activity');
      activity = { alert:true, alertAt:Date.now(), online:true, printing:true, progress:41, queueStartedAt:Date.now() };
      queued = 4;
      await monitorTile.getByText('4 queued').waitFor({ timeout:10000 });
      const progress = monitorTile.getByRole('progressbar', { name:`Print progress for ${printer.name}` });
      assert.equal(await progress.getAttribute('aria-valuenow'), '41');
      assert.deepEqual((await monitor.evaluate(() => window.mapEffects)).sort(),
        ['map-new-alert', 'map-next-job', 'map-reconnect']);
      await monitor.evaluate(() => { Math.random = () => .9; });
      animationMap = {
        id:'animation-test', revision:1, name:'Animation test', columns:32, rows:22, compactPrinters:true,
        placements:[{ printerId:printer.id, x:240, y:240 }],
        items:[
          { id:'seat-bench', type:'bench', label:'', x:40, y:50, width:120, height:140 },
          { id:'first', type:'computer', label:'', x:60, y:90, width:80, height:60 },
          { id:'seat-one', type:'chair', label:'', x:60, y:170, width:80, height:80 },
          { id:'stool-bench', type:'bench', label:'', x:440, y:50, width:120, height:80 },
          { id:'second', type:'computer', label:'', x:460, y:90, width:80, height:60 },
          { id:'seat-two', type:'stool', label:'', x:470, y:110, width:60, height:60 },
          { id:'interior-north', type:'wall', axis:'vertical', x:190, y:0, width:40, height:180 },
          { id:'interior-south', type:'wall', axis:'vertical', x:190, y:300, width:40, height:140 },
          { id:'interior-door', type:'door', x:190, y:180, width:40, height:120, rotation:90 }
        ]
      };
      completedAt = Date.now() - 60000;
      await monitor.getByRole('heading', { name:'Animation test', exact:true }).waitFor({ timeout:10000 });
      const actor = monitor.locator('.printer-map-person');
      const sprite = actor.locator('svg');
      const seatedLegs = monitor.locator('.printer-map-seated-legs svg');
      const actorPosition = () => actor.evaluate(node => node.style.transform);
      await monitor.locator('.printer-map-person[data-pose="seated"] svg').waitFor();
      assert.equal(await actorPosition(), 'translate(75px, 157.5px)', 'the character begins in the chair at the first computer');
      assert.ok(await seatedLegs.isVisible(), 'the character has visible legs while sitting in a chair');
      assert.ok(await seatedLegs.evaluate(svg => {
        const bench = document.querySelector('[data-map-item-id="seat-bench"]');
        const seat = document.querySelector('[data-map-item-id="seat-one"]');
        const shoe = svg.querySelector('.map-person-shoe');
        const layers = [bench, seat, shoe];
        const pointerEvents = layers.map(layer => layer.style.pointerEvents);
        try {
          for (const layer of layers) layer.style.pointerEvents = 'auto';
          const point = new DOMPoint(11.25, 5.25).matrixTransform(shoe.getScreenCTM());
          const hits = document.elementsFromPoint(point.x, point.y);
          return layers.every(layer => hits.includes(layer))
            && hits.indexOf(bench) < hits.indexOf(shoe) && hits.indexOf(shoe) < hits.indexOf(seat);
        } finally {
          layers.forEach((layer, index) => { layer.style.pointerEvents = pointerEvents[index]; });
        }
      }), 'the bench covers the shoe while the shoe remains above the chair');
      assert.equal(await monitor.locator('[data-map-item-id="first"][data-workstation-active]').count(), 1);
      const firstGlow = '[data-map-item-id="first"] .printer-map-workstation-glow';
      await monitor.waitForFunction(selector => getComputedStyle(document.querySelector(selector)).opacity === '1', firstGlow);
      assert.equal(await monitor.locator('[data-map-item-id="second"] .printer-map-workstation-glow')
        .evaluate(node => getComputedStyle(node).opacity), '0');
      activity = { ...activity, alertAt:Date.now(), printing:false, bedClearance:true };
      completedAt = Date.now();
      const openInteriorDoor = monitor.locator('[data-map-item-id="interior-door"][data-door-open]');
      await openInteriorDoor.waitFor({ timeout:15000 });
      assert.ok(await seatedLegs.isHidden(), 'the separate seated legs are hidden while walking');
      await monitor.locator('.printer-map-person[data-pose="collecting"] svg').waitFor({ timeout:15000 });
      assert.ok(await openInteriorDoor.isVisible(), 'the door stays open while the character collects a part inside the swing');
      assert.equal(await monitor.locator('[data-workstation-active]').count(), 0);
      await monitor.waitForFunction(selector => getComputedStyle(document.querySelector(selector)).opacity === '0', firstGlow);
      assert.ok((await monitor.evaluate(() => window.mapEffects)).includes('map-print-complete'));
      assert.equal(await monitor.evaluate(() => window.mapEffects.filter(id => id === 'map-new-alert').length), 2,
        'a newer alert highlights the badge even while an earlier alert is active');
      assert.ok(await progress.isHidden());
      const clearance = monitorTile.getByRole('img', { name:'Bed needs clearing' });
      assert.ok(await clearance.isVisible());
      assert.equal(await monitorTile.getByRole('button', { name:/Mark bed cleared/ }).count(), 0,
        'the monitoring badge is read-only');
      await monitor.locator('.printer-map-person[data-pose="seated"] svg').waitFor({ timeout:12000 });
      assert.equal(await openInteriorDoor.count(), 0, 'the interior door closes once the character clears the swing');
      assert.equal(await actorPosition(), 'translate(375px, 105px)', 'the character sits on the stool tucked partly under the bench');
      assert.ok(await seatedLegs.isVisible(), 'the character has visible legs while sitting on a stool');
      assert.equal(await monitor.locator('[data-map-item-id="second"][data-workstation-active]').count(), 1);
      activity = { ...activity, bedClearance:false };
      animationMap = { ...animationMap, revision:2, items:[...animationMap.items.filter(item => !item.id.startsWith('interior-')),
        { id:'parts-shelf', type:'shelf', label:'Parts shelf', x:420, y:300, width:140, height:60 },
        { id:'paper-bin', type:'bin', x:540, y:220, width:60, height:60 },
        { id:'exit', type:'door', label:'', x:0, y:300, width:40, height:100, rotation:90 }
      ] };
      const partsShelf = monitor.locator('[data-map-item-id="parts-shelf"]');
      await partsShelf.waitFor({ timeout:10000 });
      assert.ok(await clearance.isHidden(), 'the clearance indicator disappears when the bed is confirmed clear');
      await monitor.locator('.printer-map-person[data-pose="seated"] svg').waitFor();
      await monitor.evaluate(() => {
        const timeout = window.setTimeout.bind(window);
        window.setTimeout = (fn, ms, ...args) => {
          const timer = timeout(fn, ms, ...args);
          if (ms >= 60000) {
            window.startMapIdleAction = () => {
              clearTimeout(timer);
              window.startMapIdleAction = null;
              fn(...args);
            };
          }
          return timer;
        };
      });
      completedAt = Date.now();
      const carrying = monitor.locator('.printer-map-person[data-pose="walking"][data-carrying]');
      const carryPose = carrying.locator('.map-person-carry');
      await carryPose.locator('.map-person-part').waitFor({ timeout:15000 });
      assert.equal(await carryPose.locator('.map-person-hand').count(), 2);
      assert.equal(await carrying.locator('.map-person-arm-swing:visible').count(), 0, 'the walking arms are hidden while carrying a box');
      const dropoff = monitor.locator('.printer-map-person[data-pose="dropping"][data-carrying] svg');
      await dropoff.waitFor({ timeout:16000 });
      const part = partsShelf.locator('.printer-map-shelf-parts > span:not([hidden])');
      await part.waitFor();
      assert.equal(await actor.getAttribute('data-carrying'), null, 'the character leaves the part on the shelf');
      await monitor.locator('.printer-map-person[data-pose="seated"] svg').waitFor({ timeout:12000 });
      assert.equal(await actorPosition(), 'translate(375px, 105px)', 'after the drop-off the character returns to the selected computer');
      assert.ok(await part.isVisible());
      await monitor.waitForFunction(() => typeof window.startMapIdleAction === 'function');
      await monitor.evaluate(() => window.startMapIdleAction());
      const openDoor = monitor.locator('[data-map-item-id="exit"][data-door-open]');
      await openDoor.waitFor({ timeout:15000 });
      assert.equal(await actor.getAttribute('data-carrying'), 'true', 'the character carries the shelf part out');
      assert.ok(await part.isHidden(), 'a part is removed from the shelf when collected');
      await sprite.waitFor({ state:'hidden', timeout:5000 });
      assert.equal(await openDoor.count(), 0, 'the door closes after the character leaves');
      assert.equal(await actorPosition(), 'translate(0px, 262.5px)', 'the idle character leaves via the door');
      await openDoor.waitFor({ timeout:10000 });
      await sprite.waitFor({ state:'visible', timeout:10000 });
      assert.ok(await openDoor.isVisible(), 'the exit door remains open when the character reappears at the threshold');
      await monitor.locator('.printer-map-person[data-pose="seated"] svg').waitFor({ timeout:12000 });
      assert.equal(await openDoor.count(), 0, 'the exit door closes after the character clears the return swing');
      const deskPosition = await actorPosition();
      const paperInBin = monitor.locator('[data-map-item-id="paper-bin"] .printer-map-bin-paper');
      assert.ok(await paperInBin.isHidden(), 'the bin starts empty');
      await monitor.waitForFunction(() => typeof window.startMapIdleAction === 'function');
      await monitor.evaluate(() => {
        Math.random = () => .1;
        window.startMapIdleAction();
      });
      const plane = monitor.locator('.printer-map-plane');
      await plane.waitFor({ timeout:5000 });
      assert.equal(await seatedLegs.evaluate(svg => getComputedStyle(svg).transform),
        await sprite.evaluate(svg => getComputedStyle(svg).transform), 'seated legs follow the character heading during a throw');
      const landing = await plane.evaluate(node => node.getAnimations()[0].effect.getKeyframes().at(-1).transform);
      assert.match(landing, /^translate\(427\.5px, 187\.5px\)/, 'the plane lands in the centre of the bin');
      assert.equal(await actorPosition(), deskPosition, 'the character stays at the computer for a throw');
      await plane.waitFor({ state:'hidden', timeout:5000 });
      assert.ok(await paperInBin.isVisible(), 'part of the plane stays visible after landing');
      assert.equal(await openDoor.count(), 0, 'the plane throw is an alternative to a door trip');
      await monitor.emulateMedia({ reducedMotion:'reduce' });
      await monitor.waitForFunction(() => {
        const node = document.querySelector('.printer-map-person');
        return !node.hidden && node.dataset.pose === 'seated' && node.style.transform === 'translate(75px, 157.5px)';
      });
      assert.ok(await paperInBin.isVisible(), 'the landed plane remains visible with reduced motion');
      completedAt = Date.now();
      queued = 5;
      const effectsBefore = await monitor.evaluate(() => window.mapEffects.length);
      await monitorTile.getByText('5 queued').waitFor({ timeout:10000 });
      assert.equal(await monitor.evaluate(() => window.mapEffects.length), effectsBefore, 'reduced motion suppresses printer pulses');
      assert.equal(await actorPosition(), 'translate(75px, 157.5px)', 'reduced motion keeps the idle character visible and still');
      assert.ok(await sprite.isVisible());
      const animate = monitor.getByRole('switch', { name:'Enable animation' });
      assert.equal(await animate.getAttribute('aria-checked'), 'false');
      const track = animate.locator('.ui-switch-track');
      assert.deepEqual(await track.evaluate(node => [node.offsetWidth, node.offsetHeight]), [36, 20]);
      await animate.press('Space');
      await monitor.waitForFunction(() => {
        const track = document.querySelector('[data-map-motion] .ui-switch-track');
        return getComputedStyle(track, '::after').transform === 'matrix(1, 0, 0, 1, 16, 0)';
      });
      await monitor.reload();
      await monitor.getByRole('heading', { name:'Animation test', exact:true }).waitFor();
      await monitor.locator('.printer-map-person[data-pose="seated"] svg').waitFor();
      assert.equal(await animate.getAttribute('aria-checked'), 'true', 'the animation opt-in survives reload');
      assert.ok(await monitor.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
      completedAt = Date.now();
      queued = 6;
      await monitorTile.getByText('6 queued').waitFor({ timeout:10000 });
      await monitor.locator('.printer-map-person[data-pose="walking"] svg').waitFor();
      const stride = await actor.evaluate(node => [...node.querySelectorAll('.map-person-legs-walking .map-person-shoe')]
        .map(shoe => {
          const style = getComputedStyle(shoe);
          return { name:style.animationName, duration:parseFloat(style.animationDuration), delay:parseFloat(style.animationDelay) };
        }));
      assert.equal(stride[0].name, 'printer-map-foot-stride');
      assert.equal(stride[1].name, stride[0].name);
      assert.equal(stride[1].delay - stride[0].delay, -stride[0].duration / 2, 'the feet alternate half a stride apart');
      const arms = await actor.evaluate(node => [...node.querySelectorAll('.map-person-arm-swing')].map(arm => {
        const animation = arm.getAnimations()[0];
        return {
          duration:animation.effect.getTiming().duration / 1000,
          delay:animation.effect.getTiming().delay / 1000,
          angles:animation.effect.getKeyframes().map(frame => frame.transform)
        };
      }));
      assert.deepEqual(arms.map(arm => arm.duration), stride.map(foot => foot.duration));
      assert.deepEqual(arms.map(arm => arm.delay), stride.map(foot => foot.delay));
      assert.deepEqual(arms[0].angles, ['rotate(-60deg)', 'rotate(60deg)', 'rotate(-60deg)'],
        'the left arm swings from back to front as the left foot moves from front to back');
      const shadow = actor.locator('.map-person-shadow');
      assert.equal(await shadow.evaluate(node => getComputedStyle(node).fill), 'rgba(0, 0, 0, 0)');
      await monitor.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
      assert.equal(await shadow.evaluate(node => getComputedStyle(node).fill), 'rgba(0, 0, 0, 0.25)');
      animationMap = {
        name:'Rack monitoring', columns:40, rows:25, placements:[
          { printerId:printer.id, rackId:'display-rack', level:2, bay:1 }
        ], items:[{ id:'display-rack', type:'rack', x:40, y:40, width:280, height:140, levels:3, bays:2 }]
      };
      activity = { ...activity, alert:true };
      await monitor.getByRole('heading', { name:'Rack monitoring' }).waitFor({ timeout:10000 });
      const monitorRackButton = monitor.getByRole('button', { name:/View Rack 1/ });
      const monitorRackAlert = monitorRackButton.locator('.printer-map-rack-alert');
      assert.equal(await monitorRackAlert.innerText(), '1 alert');
      assert.equal(await monitorRackButton.getAttribute('data-rack-alert'), '');
      await monitor.getByRole('button', { name:/View Rack 1/ }).click({ position:{ x:8, y:8 } });
      const monitoredRack = monitor.getByRole('dialog', { name:'Rack front view', exact:true });
      assert.ok(await monitoredRack.locator('[data-rack-slot="2:1"] img').isVisible());
      assert.equal(await monitoredRack.getByRole('combobox').count(), 0);
      assert.equal(await monitoredRack.getByRole('button', { name:/Open printer details|Mark bed cleared/ }).count(), 0);
      const monitorSize = monitor.viewportSize();
      await monitor.setViewportSize({ width:390, height:420 });
      const shelves = monitoredRack.getByRole('region', { name:'Rack shelves' });
      await shelves.focus();
      assert.ok(await shelves.evaluate(region => {
        const dialog = region.closest('dialog');
        const bounds = dialog.getBoundingClientRect();
        const header = dialog.querySelector('.dialog-head').getBoundingClientRect();
        const viewport = region.getBoundingClientRect();
        return region.scrollHeight > region.clientHeight && dialog.scrollHeight === dialog.clientHeight
          && header.left - bounds.left >= 12 && bounds.right - header.right >= 12
          && header.top - bounds.top >= 12 && bounds.bottom - viewport.bottom >= 12;
      }), 'the rack header and shelves clear all rounded corners on a small monitoring display');
      await shelves.press('End');
      await monitor.waitForFunction(() => {
        const region = document.querySelector('.printer-map-rack-scroll');
        return region.scrollTop > 0 && region.scrollHeight - region.clientHeight - region.scrollTop <= 1;
      });
      await monitorAlertButton(monitoredRack).click();
      await monitorAlerts.getByText('Print failed', { exact:true }).waitFor();
      await monitor.keyboard.press('Escape');
      await monitorAlerts.waitFor({ state:'hidden' });
      await monitoredRack.getByRole('button', { name:'Close', exact:true }).click();
      await monitor.setViewportSize(monitorSize);
      activity = { ...activity, alert:false };
      await monitorRackAlert.waitFor({ state:'hidden', timeout:10000 });
      assert.equal(await monitorRackButton.getAttribute('data-rack-alert'), null);
      await monitorAlertButton(monitorTile).click();
      await monitorAlerts.getByText('Print failed', { exact:true }).waitFor();
      await linkDialog.getByRole('button', { name:'Disable link' }).click();
      await monitor.getByText('Monitoring link unavailable.').waitFor({ timeout:10000 });
      await monitorAlerts.waitFor({ state:'hidden' });
      await sprite.waitFor({ state:'hidden' });
      assert.equal(await monitorTile.count(), 0, 'the display clears after its link is revoked');
      assert.ok(await animate.isHidden());
      assert.ok(apiRequests.length >= 3);
      assert.ok(apiRequests.every(request => request.endpoint === '/api/map-display'
        && request.method === 'GET' && !request.hasCookie));
    } finally {
      await monitorContext.close();
    }
    await linkDialog.getByRole('button', { name:'Close', exact:true }).click();
    await context.route('**/api/printer-maps/workshop', route => {
      assert.equal(route.request().method(), 'PUT');
      const saved = store.maps.find(map => map.id === 'workshop');
      Object.assign(saved, route.request().postDataJSON(), { revision:saved.revision + 1 });
      return route.fulfill({ json:store });
    });
    await page.getByRole('button', { name:'Edit map', exact:true }).click();
    const rackItem = objectOnMap('rack');
    const manageRack = page.getByRole('button', { name:'Manage rack', exact:true });
    const rackView = page.getByRole('dialog', { name:'Rack front view', exact:true });
    const rackSlot = (level, bay) => rackView.getByRole('combobox', { name:`Printer for level ${level}, bay ${bay}` });
    const closeRack = () => rackView.getByRole('button', { name:'Close', exact:true }).click();
    await rackItem.press('Space');
    await manageRack.click();
    const rackLevels = rackView.getByRole('combobox', { name:'Levels', exact:true });
    const rackBays = rackView.getByRole('combobox', { name:'Bays per level', exact:true });
    await rackLevels.selectOption('2');
    await rackBays.selectOption('6');
    assert.equal(await rackView.locator('[data-rack-slot]').count(), 12);
    await rackBays.selectOption('3');
    await rackSlot(2, 1).selectOption(printer.id);
    await rackSlot(2, 2).selectOption(secondPrinter.id);
    const rackPrinter = rackView.locator('[data-rack-slot="2:1"] [data-printer-id="map-p1"]');
    assert.ok(await rackPrinter.locator('img').isVisible());
    for (const selector of ['.printer-map-placeholder', '.printer-map-clearance', '.printer-map-progress']) {
      assert.ok(await rackPrinter.locator(selector).isHidden(), `${selector} stays hidden when unused in the rack editor`);
    }
    assert.ok(await rackPrinter.evaluate(tile => {
      const bounds = tile.getBoundingClientRect();
      return [...tile.querySelectorAll('img, strong, .printer-map-flags > :not([hidden])')].every(node => {
        const rect = node.getBoundingClientRect();
        return rect.top >= bounds.top && rect.bottom <= bounds.bottom
          && rect.left >= bounds.left && rect.right <= bounds.right;
      });
    }), 'rack printer artwork, name and flags fit inside the compact tile');
    await rackSlot(2, 3).selectOption(unknownPrinter.id);
    const unknownRackPrinter = rackView.locator('[data-rack-slot="2:3"] [data-printer-id="map-unknown"]');
    assert.ok(await unknownRackPrinter.locator('img').isHidden());
    assert.ok(await unknownRackPrinter.locator('.printer-map-placeholder').isVisible(),
      'printers without artwork still show the fallback icon');
    await rackSlot(2, 3).selectOption('');
    await rackLevels.selectOption('1');
    assert.match(await rackView.getByRole('alert').innerText(), /Empty the affected slots/);
    assert.equal(await rackLevels.inputValue(), '2');
    await closeRack();
    await page.getByRole('button', { name:'Save map', exact:true }).click();
    await marker.waitFor();
    assert.ok(await marker.evaluate(tile => tile.classList.contains('is-rack-projected')));
    assert.ok(await image.isVisible(), 'a single occupied rack level shows printer images on the plan');
    assert.match(await rackItem.innerText(), /Level 2/);

    await page.getByRole('button', { name:'Edit map', exact:true }).click();
    const rackX = (await geometry(rackItem))[0];
    await rackItem.press('ArrowRight');
    assert.equal((await geometry(rackItem))[0], rackX + 1);
    await manageRack.click();
    await rackSlot(2, 2).selectOption('');
    await rackSlot(1, 2).selectOption(secondPrinter.id);
    await closeRack();
    await page.getByRole('button', { name:'Save map', exact:true }).click();
    await page.locator('#printerMapEditor').waitFor({ state:'hidden' });
    await marker.waitFor();
    const secondRackMarker = page.locator('#printerMapCanvas [data-printer-id="map-p2"]');
    assert.ok(await image.isVisible(), 'the top-down map shows level 2 in bay 1');
    assert.ok(await secondRackMarker.locator('img').isVisible(), 'the top-down map shows level 1 in bay 2');
    assert.equal(await marker.locator('.printer-map-bay-level').innerText(), 'L2');
    assert.equal(await secondRackMarker.locator('.printer-map-bay-level').innerText(), 'L1');
    await rackItem.press('Enter');
    await rackView.waitFor();
    assert.equal(await rackView.locator('[data-rack-slot="2:1"] [data-printer-id="map-p1"]').count(), 1);
    assert.equal(await rackView.locator('[data-rack-slot="1:2"] [data-printer-id="map-p2"]').count(), 1);
    assert.ok(await rackView.getByRole('button', { name:`View alerts for ${printer.name}` }).isVisible());
    assert.equal(await rackView.getByText('Empty slot', { exact:true }).count(), 4);
    await closeRack();
    await page.reload();
    await rackItem.waitFor();
    assert.equal((await geometry(rackItem))[0], rackX + 1, 'rack movement persists alongside slot assignments');
    await rackItem.press('Enter');
    assert.ok(await rackView.locator('[data-rack-slot="1:2"] [data-printer-id="map-p2"]').isVisible());
    await closeRack();
    await fullScreen.click();
    await rackItem.press('Enter');
    assert.ok(await rackView.isVisible(), 'the rack front view can open in full screen');
    assert.ok(await rackView.locator('[data-printer-id="map-p1"]').isVisible(),
      'the rack view presents its printer tiles in full screen');
    await rackView.getByRole('button', { name:`Open printer details for ${printer.name}`, exact:true }).click();
    await rackView.waitFor({ state:'hidden' });
    const rackPrinterDetails = page.locator('#printerDialog');
    await rackPrinterDetails.getByRole('button', { name:'Close printer details', exact:true }).click();
    await rackPrinterDetails.waitFor({ state:'hidden' });
    assert.ok(await fullScreenDialog.isVisible(), 'closing rack printer details returns to the full-screen map');
    await marker.waitFor();
    await exitFullScreen.click();
    await page.getByRole('button', { name:'Edit map', exact:true }).click();
    await rackItem.press('Space');
    await manageRack.click();
    await rackSlot(1, 2).selectOption('');
    await rackSlot(1, 1).selectOption(secondPrinter.id);
    await closeRack();
    await page.getByRole('button', { name:'Save map', exact:true }).click();
    await marker.waitFor();
    assert.equal(await marker.locator('.printer-map-bay-level').innerText(), 'L2 · +1');
    assert.ok(await secondRackMarker.isHidden(), 'the lower printer shares the top-down bay with the upper printer');
    await rackItem.press('Enter');
    assert.ok(await rackView.locator('[data-rack-slot="1:1"] [data-printer-id="map-p2"]').isVisible());
    await closeRack();
    fleet.alerts.attentionPrinterIds = [printer.id, secondPrinter.id];
    await page.reload();
    await rackItem.getByText('2 alerts', { exact:true }).waitFor();
    assert.equal(await rackItem.locator('.printer-map-rack-description').innerText(), '2 printers · 2 levels');
    assert.doesNotMatch(await rackItem.getAttribute('title'), /Rack 1/);
    assert.match(await rackItem.getAttribute('aria-label'), /^View Rack 1 · /,
      'the rack keeps an accessible name without showing it on the map');
    assert.ok(await rackItem.evaluate(node => {
      const style = getComputedStyle(node);
      const badge = getComputedStyle(node.querySelector('.printer-map-rack-alert'));
      return style.borderTopColor === badge.color && style.boxShadow.includes('inset');
    }), 'the rack has a visible amber outline and labelled count');
    fleet.alerts.attentionPrinterIds = [secondPrinter.id];
    await page.reload();
    await rackItem.getByText('1 alert', { exact:true }).waitFor();
    assert.ok(await secondRackMarker.isHidden(), 'an alert on the hidden lower printer still marks the rack');
    assert.equal(await rackItem.getAttribute('data-rack-alert'), '');
    console.log('Chromium: Printer map full-screen fit, printer shortcuts and monitoring link PASS');
  } finally {
    await context.close();
  }
}

async function routeSmoke(page,url) {
  console.log('Chromium: checking direct load of all controller routes');
  for (const [route,id] of routes) {
    await page.goto(url+route,{waitUntil:'load'});
    await preactReady(page);
    await page.waitForFunction(([r,pageId])=>
      document.body.dataset.route===r && (!pageId || document.getElementById(pageId)?.hidden===false)
    ,[route,id]);
    if (id) {
      assert.ok((await page.locator('#'+id).innerText()).trim().length>20,route+' must not be blank');
    }
    // Exercise the actual browser refresh on every direct route, not merely
    // a fresh navigation from the dashboard.
    await page.reload({waitUntil:'load'});
    await preactReady(page);
    await page.waitForFunction(([r,pageId])=>
      document.body.dataset.route===r && (!pageId || document.getElementById(pageId)?.hidden===false)
    ,[route,id]);
  }

  console.log('Chromium: report data after direct navigation, page reload and tab changes');
  await page.goto(url+'/reports',{waitUntil:'load'});
  await reportsLoaded(page,'direct report');
  // Option D: measured rates get progress bars, informational metrics do not.
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('pfc:reporting-ui-state', {
    detail:{...window.__PFC_REPORTING_UI_STATE__, kpis:[
      {label:'Total print jobs',value:'20',detail:'In selected period',tone:'info',iconName:'jobs',progressPercent:null},
      {label:'Completed',value:'17',detail:'85% completion rate',tone:'positive',iconName:'check',progressPercent:85,progressLabel:'Completion rate'},
      {label:'Failed',value:'2',detail:'10% failure rate',tone:'negative',iconName:'cross',progressPercent:10,progressLabel:'Failure rate'},
      {label:'Total run time',value:'31.5 h',detail:'Reported from print timestamps',tone:'info',iconName:'clock',progressPercent:null},
      {label:'Total filament used',value:'3.85 kg',detail:'Recorded for completed prints',tone:'info',iconName:'scale',progressPercent:null}
    ]}
  })));
  await page.waitForFunction(() => document.querySelectorAll('#reportingKpis .reporting-kpi-gauge').length === 5);
  assert.equal(await page.locator('#reportingKpis .reporting-kpi-meter').count(),2,
    'only rates should have progress bars');
  assert.equal(await page.locator('#reportingKpis .reporting-kpi-accent').count(),3,
    'job count, runtime and material kg have decorative accents, not false progress');
  assert.equal(await page.locator('#reportingKpis .reporting-kpi').count(),5);
  assert.equal(await page.locator('#reportingKpis .reporting-kpi').last().locator('.reporting-kpi-body strong').innerText(),'3.85 kg');
  const massSymbol=page.locator('#reportingKpis .reporting-kpi').last().locator('.reporting-kpi-icon svg');
  assert.equal(await massSymbol.locator('rect').count(),1,
    'filament kg summary uses a weighing scale housing, not a filament spool');
  assert.equal(await massSymbol.locator('circle').count(),0,
    'filament kg pictogram uses a weighing dial path rather than a spool ring');
  assert.equal(await massSymbol.locator('rect').getAttribute('width'),'18');
  assert.equal(await page.locator('#reportingKpis [aria-label="Completion rate"]').getAttribute('aria-valuenow'),'85');
  assert.equal(await page.locator('#reportingKpis [aria-label="Failure rate"]').getAttribute('aria-valuenow'),'10');
  const failedIcon=page.locator('#reportingKpis .reporting-kpi').nth(2);
  assert.match(await failedIcon.locator('.reporting-kpi-icon svg path').getAttribute('d'),/M6 6l12 12M18 6 6 18/,
    'the Failed KPI must render a cross, not a check icon');
  assert.match(await failedIcon.getAttribute('class'),/reporting-kpi-negative/,
    'Failed KPI retains the red failure identity regardless of trend');
  for (const theme of ['dark','light']) {
    await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
    const palette=await page.locator('#reportingKpis .reporting-kpi').evaluateAll(
      cards=>cards.map(card=>({
        width:card.querySelector('.reporting-kpi-gauge').getBoundingClientRect().width,
        fill:getComputedStyle(card.querySelector('.reporting-kpi-icon')).color,
        ring:getComputedStyle(card.querySelector('.reporting-kpi-gauge')).backgroundColor,
        identity:card.className
      }))
    );
    assert.equal(palette.length,5);
    assert.ok(palette.every(p=>p.width>=50 && p.fill),'Option D rings visible in both themes');
    assert.equal(new Set(palette.map(kpi=>kpi.fill)).size,5,
      theme+' five KPI icons must have distinct identity colours');
    const expected=theme==='dark'
      ? ['rgb(50, 141, 226)','rgb(32, 179, 123)','rgb(239, 81, 93)','rgb(210, 138, 88)','rgb(171, 133, 215)']
      : ['rgb(23, 123, 216)','rgb(19, 167, 108)','rgb(230, 66, 78)','rgb(167, 91, 34)','rgb(130, 80, 180)'];
    assert.deepEqual(palette.map(kpi=>kpi.fill),expected,
      theme+' blue, green, red, orange and purple card palette');
    assert.match(palette[3].identity,/reporting-kpi-runtime/);
    assert.match(palette[4].identity,/reporting-kpi-filament/);
    assert.notEqual(palette[3].ring,palette[4].ring,
      theme+' decorative rings must use their respective distinct colour tracks');
  }
  // The header and its figure must share the same left edge, beside the
  // gauge icon. Verify this in both themes and across desktop/phone widths.
  for (const width of [1920,1440,1365,1200,1050,900,760,580,390,320]) {
    await page.setViewportSize({width,height:900});
    for (const theme of ['light','dark']) {
      await page.evaluate(value=>{document.documentElement.dataset.theme=value;},theme);
      const geometry=await page.locator('#reportingKpis .reporting-kpi').evaluateAll(cards=>
        cards.map(card=>{
          const body=card.querySelector('.reporting-kpi-body');
          const label=body.querySelector('.reporting-kpi-label');
          const value=body.querySelector('strong');
          const ring=card.querySelector('.reporting-kpi-gauge');
          const delta=card.querySelector('.reporting-kpi-change');
          const header=label.getBoundingClientRect(),figure=value.getBoundingClientRect(),
            icon=ring.getBoundingClientRect(),comparison=delta.getBoundingClientRect(),
            box=card.getBoundingClientRect();
          return {label:label.textContent.trim(),titleLeft:header.left,
            valueLeft:figure.left, titleBottom:header.bottom,valueTop:figure.top,
            iconRight:icon.right,comparisonLeft:comparison.left,cardRight:box.right,
            titleRight:header.right,labelClient:label.clientWidth,
            labelScroll:label.scrollWidth,cardBottom:box.bottom,
            titleWrap:getComputedStyle(label).whiteSpace};
        }));
      assert.equal(geometry.length,5,width+' '+theme+' all five summary cards');
      for (const g of geometry) {
        assert.ok(Math.abs(g.titleLeft-g.valueLeft)<=1,
          width+' '+theme+' '+g.label+' heading must align with number: '+JSON.stringify(g));
        assert.ok(Math.abs(g.comparisonLeft-g.valueLeft)<=1,
          width+' '+theme+' '+g.label+' previous-period text must follow number alignment');
        assert.ok(g.titleBottom<=g.valueTop+1,
          width+' '+theme+' '+g.label+' heading must sit above number');
        assert.ok(g.iconRight<g.valueLeft,
          width+' '+theme+' '+g.label+' icon should remain left of the heading/value');
        assert.ok(g.labelScroll<=g.labelClient+1,
          width+' '+theme+' '+g.label+' heading must wrap without clipping');
        assert.ok(g.titleRight<=g.cardRight+1,
          width+' '+theme+' '+g.label+' heading must stay in its card');
        assert.equal(g.titleWrap,'normal');
      }
    }
  }
  await page.setViewportSize({width:1365,height:900});
  await page.evaluate(()=>{document.documentElement.dataset.theme='dark';});
  // Compare headline periods in the same layout, with a favourable decrease
  // in failures, neutral increase in total activity and missing-baseline state.
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('pfc:reporting-ui-state', {
    detail:{...window.__PFC_REPORTING_UI_STATE__, kpis:[
      {label:'Total print jobs',value:'342',detail:'In selected period',
        tone:'info',iconName:'jobs',progressPercent:null,
        change:{symbol:'▲',label:'12.1%',tone:'increase',caption:'vs previous period',description:'Increase of 12.1% vs previous period'}},
      {label:'Completed',value:'325',detail:'95% completion rate',
        tone:'positive',iconName:'check',progressPercent:95,progressLabel:'Completion rate',
        change:{symbol:'▲',label:'8.0%',tone:'increase',caption:'vs previous period',description:'Increase of 8.0% vs previous period'}},
      {label:'Failed',value:'17',detail:'5% failure rate',
        tone:'negative',iconName:'cross',progressPercent:5,progressLabel:'Failure rate',
        change:{symbol:'▼',label:'22.7%',tone:'decrease',caption:'vs previous period',description:'Decrease of 22.7% vs previous period'}},
      {label:'Total run time',value:'412.6 h',detail:'Reported from print timestamps',
        tone:'info',iconName:'clock',progressPercent:null,
        change:{symbol:'',label:'—',tone:'muted',caption:'No previous period data',description:'No previous period data for selected printer filters'}},
      {label:'Total filament used',value:'15.30 kg',detail:'Recorded for completed prints',
        tone:'info',iconName:'scale',progressPercent:null,
        change:{symbol:'▲',label:'23.4%',tone:'increase',caption:'vs previous period',description:'Increase of 23.4% vs previous period'}}
    ]}
  })));
  await page.waitForFunction(() => document.querySelectorAll('#reportingKpis .reporting-kpi-change').length === 5);
  assert.equal(await page.locator('#reportingKpis .reporting-kpi-change').count(),5);
  const deltas=await page.locator('#reportingKpis .reporting-kpi-change').evaluateAll(
    nodes=>nodes.map(node=>({
      value:node.querySelector('.reporting-kpi-change-value').textContent,
      caption:node.querySelector('.reporting-kpi-change-caption').textContent,
      className:node.className,
      title:node.getAttribute('title')
    }))
  );
  assert.match(deltas[0].value,/▲12.1%/);
  assert.match(deltas[0].className,/increase/);
  assert.match(deltas[1].value,/▲8.0%/);
  assert.match(deltas[1].className,/increase/);
  assert.match(deltas[2].value,/▼22.7%/);
  assert.match(deltas[2].className,/decrease/);
  assert.equal(deltas[3].caption,'No previous period data');
  assert.match(deltas[4].value,/▲23.4%/);
  assert.match(deltas[4].className,/increase/);
  for (const theme of ['light','dark']) {
    await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
    const colors=await page.locator('#reportingKpis .reporting-kpi-change').evaluateAll(
      nodes=>nodes.map(node=>({
        container:getComputedStyle(node).color,
        percent:getComputedStyle(node.querySelector('.reporting-kpi-change-value')).color,
        arrow:node.querySelector('.reporting-kpi-change-value span')
          ? getComputedStyle(node.querySelector('.reporting-kpi-change-value span')).color : null
      }))
    );
    const up=theme==='dark'?'rgb(85, 214, 164)':'rgb(18, 117, 78)';
    const down=theme==='dark'?'rgb(237, 112, 120)':'rgb(181, 34, 49)';
    for(const i of [0,1,4]) {
      assert.equal(colors[i].container,up,theme+' increased KPI '+i+' should be green');
      assert.equal(colors[i].percent,up,theme+' increased percentage should be green');
      assert.equal(colors[i].arrow,up,theme+' increased arrow should be green');
    }
    assert.equal(colors[2].container,down,theme+' fewer failed jobs should be red');
    assert.equal(colors[2].percent,down,theme+' decrease percentage should be red');
    assert.equal(colors[2].arrow,down,theme+' decrease arrow should be red');
    assert.notEqual(colors[3].container,up,theme+' missing comparison remains muted');
    assert.notEqual(colors[3].container,down,theme+' missing comparison is not a decline');
  }
  // Five KPI cards share a row only on roomy desktops. Narrower
  // viewports balance the cards across rows without horizontal overflow.
  for (const width of [1920,1365,1200,1050,900,620,390,320]) {
    await page.setViewportSize({width,height:900});
    const layout=await page.evaluate(()=>{
      const parent=document.querySelector('#reportingKpis');
      const cards=[...parent.querySelectorAll('.reporting-kpi')];
      return {columns:getComputedStyle(parent).gridTemplateColumns.split(' ').length,
        overflow:document.documentElement.scrollWidth>window.innerWidth+2,
        cardRects:cards.map(card=>({left:card.getBoundingClientRect().left,
          right:card.getBoundingClientRect().right,width:card.getBoundingClientRect().width})),
        scaleHousing:cards.at(-1)?.querySelector('.reporting-kpi-icon svg rect')?.getAttribute('width'),
        scaleGauge:cards.at(-1)?.querySelector('.reporting-kpi-icon svg path:last-child')?.getAttribute('d')};
    });
    assert.equal(layout.cardRects.length,5,'five KPI cards remain rendered at '+width);
    const expectedColumns=width<=580 ? 1 : width<=900 ? 2 : width<=1550 ? 6 : 5;
    assert.equal(layout.columns,expectedColumns,'responsive grid columns at '+width);
    assert.equal(layout.overflow,false,'no horizontal page overflow at '+width);
    assert.ok(layout.cardRects.every(card=>card.width>75),'cards remain readable at '+width);
    assert.equal(layout.scaleHousing,'18','filament weight scale housing stays present at '+width);
    assert.match(layout.scaleGauge||'',/M8 17a4 4 0 0 1 8 0M12 17l2-2/,
      'filament weight scale dial stays present at '+width);
  }
  await page.setViewportSize({width:1365,height:900});
  // Sparse production history: all three jobs completed on one date.
  // The previous SVG contained only a move command and rendered no line.
  await page.evaluate(() => {
    // Rendering receives its chart view model through the existing event
    // bridge. The pure view-model algorithm is covered in reporting-ui tests.
    const chart = {
      rows:Array.from({ length:8 }, (_, index) => ({
        date:'2026-10-' + String(14 + index).padStart(2, '0'),
        completed:index === 6 ? 3 : 0, failed:0, cancelled:0
      })),
      grid:[{ x1:42, x2:742, y:196, labelX:34, labelY:200, label:0 }],
      labels:[{x:42,y:221,text:'14 Oct'},{x:742,y:221,text:'21 Oct'}],
      viewBox:'0 0 760 230',
      completedPath:'M 42 196 L 142 196 L 242 196 L 342 196 L 442 196 L 542 196 L 642 18 L 742 196',
      failedPath:'', cancelledPath:'',
      points:[{ x:642, y:18, key:'completed', date:'2026-10-20',
        value:3, title:'2026-10-20: 3 completed' }],
      showPointValues:true
    };
    window.dispatchEvent(new CustomEvent('pfc:reporting-ui-state', {
      detail:{ ...window.__PFC_REPORTING_UI_STATE__, chart }
    }));
  });
  await page.waitForFunction(() =>
    document.querySelectorAll('#reportingTrend .reporting-point.completed').length === 1
    && document.querySelector('#reportingTrend .reporting-point-value.completed')?.textContent === '3'
  );
  assert.match(await page.locator('#reportingTrend .reporting-point.completed title').textContent(),
    /2026-10-20: 3 completed/, 'a sparse daily chart must show its real completed count');
  assert.equal(await page.locator('#reportingTrend .reporting-axis-text').first().textContent(), '0',
    'the chart must start at zero');

  // Short-range point-count labels remain visible when all three outcomes
  // occur on multiple days; both browser renderers use labelled positions.
  await page.evaluate(() => {
    const points=Array.from({length:4},(_,day)=>['completed','failed','cancelled'].map((key,index)=>({
      date:'2026-10-'+String(17+day).padStart(2,'0'),key,value:2,
      x:110+day*165,y:75,title:'2026-10-'+String(17+day).padStart(2,'0')+': 2 '+key,
      labelX:110+day*165+(index-1)*30,labelY:65
    }))).flat();
    const chart={rows:[{date:'2026-10-17',completed:2,failed:2,cancelled:2}],
      grid:[],labels:[],viewBox:'0 0 760 230',
      completedPath:'',failedPath:'',cancelledPath:'',points,showPointValues:true};
    window.dispatchEvent(new CustomEvent('pfc:reporting-ui-state',{
      detail:{...(window.__PFC_REPORTING_UI_STATE__||{}),chart}
    }));
  });
  await page.waitForFunction(() =>
    document.querySelectorAll('#reportingTrend .reporting-point-value').length===12);
  const labelCoords=await page.locator('#reportingTrend .reporting-point-value').evaluateAll(
    nodes=>nodes.map(node=>({x:Number(node.getAttribute('x')),text:node.textContent})));
  assert.equal(new Set(labelCoords.slice(0,3).map(node=>node.x)).size,3,
    'same-date outcome counts are offset to avoid colliding labels');
  assert.ok(labelCoords.every(node=>node.text==='2'),'all twelve labels show their real count');
  assert.equal(await page.locator('#reportingTrend .reporting-point title').count(),12,
    'all points retain their exact accessible hover descriptions');
  await page.evaluate(() => {
    const current=window.__PFC_REPORTING_UI_STATE__||{};
    const chart={rows:[{date:'2026-10-17',completed:2,failed:2,cancelled:2}],
      grid:[],labels:[],viewBox:'0 0 760 230',
      completedPath:'',failedPath:'',cancelledPath:'',
      points:Array.from({length:12},(_,i)=>({
        date:'2026-10-17',key:'completed',value:2,x:110+i*14,y:75,
        title:'2026-10-17: 2 completed'
      })),showPointValues:false};
    window.dispatchEvent(new CustomEvent('pfc:reporting-ui-state',{detail:{...current,chart}}));
  });
  await page.waitForFunction(() =>
    document.querySelectorAll('#reportingTrend .reporting-point-value').length===0
    && document.querySelectorAll('#reportingTrend .reporting-point title').length===12);

  // Validate the physical desktop geometry, not merely CSS class names.
  // Inject one synthetic view row so even an empty reporting fixture tests real table width.
  await page.setViewportSize({width:1365,height:900});
  await page.evaluate(() => {
    const state = window.__PFC_REPORTING_UI_STATE__ || {};
    window.dispatchEvent(new CustomEvent('pfc:reporting-ui-state', { detail:{
      ...state,
      files:[{
        id:'layout-check',rank:1,fileName:'Regression layout sample.3mf',
        libraryFileId:null,previewUrl:'',completed:10,failed:0,
        successRate:'100%',materialText:'0.45 kg',materialCostText:'£6.00',
        materialPartial:false,materialCostPartial:false,
        materialTitle:'Recorded for 10 of 10 completed jobs',
        costTitle:'Recorded £6.00 for 10 jobs',
        printTime:'2h 0m',printTimePartial:false,printTimeTitle:'2 hours recorded'
      }]
    }}));
  });
  await page.waitForFunction(() => !!document.querySelector('#reportingFiles .reporting-table-scroll'));
  assert.equal(await page.locator('#reportingFiles .reporting-analytics-table thead th').count(),6);
  const columnLabels=await page.locator('#reportingFiles .reporting-analytics-table thead th').allTextContents();
  assert.deepEqual(columnLabels.map(label=>label.trim().replace(/[▲▼↕]/g,'').trim().toUpperCase()),
    ['#','PRINT FILE','COMPLETED','FAILED','MATERIAL','COST'],
    'only six ranking columns are shown, in the specified order');
  assert.match(await page.locator('#reportingFiles .reporting-file-material').innerText(),/0\.45 kg/);
  assert.match(await page.locator('#reportingFiles .reporting-file-cost').innerText(),/£6\.00/);
  assert.equal(await page.locator('#reportingFiles .reporting-analytics-table tbody tr').first().locator('td').count(),6,
    'six visible cells, with Material and Cost in separate columns');
  const resourceColumns = await page.locator('#reportingFiles .reporting-analytics-table').evaluate(table => {
    const head=[...table.querySelectorAll('thead th')], row=[...table.querySelectorAll('tbody tr:first-child td')];
    const left=n=>n.getBoundingClientRect().left;
    return {materialHeader:head[4].innerText,costHeader:head[5].innerText,
      headingDelta:left(head[5])-left(head[4]),valueDelta:left(row[5])-left(row[4])};
  });
  assert.match(resourceColumns.materialHeader,/Material/i);
  assert.match(resourceColumns.costHeader,/Cost/i);
  assert.ok(resourceColumns.headingDelta>40 && resourceColumns.valueDelta>40,
    'resource cells must be side by side, not stacked in one column');
  assert.equal(await page.locator('#reportingFiles .reporting-file-time').count(),0);
  assert.equal(await page.locator('#reportingFiles [data-reporting-file-sort="runSeconds"]').count(),0);
  assert.equal(await page.locator('#reportingFiles [data-reporting-file-sort="successRate"]').count(),0);
  assert.equal(await page.locator('#reportingFiles .reporting-progress').count(),0,
    'completed count must not also be duplicated as a popularity bar');
  // Compare the real Most popular print files table against the controller's
  // shared printer-group table style in BOTH themes (no screenshot guessing).
  const fileTableTheme = await page.evaluate(() => {
    const fixture=document.createElement('div');
    fixture.style.cssText='position:fixed;left:-5000px;top:0;';
    fixture.innerHTML='<div class="printer-group-members"><table class="printer-group-members-table">'
      +'<thead><tr><th>File</th></tr></thead><tbody><tr><td>Print file</td></tr></tbody>'
      +'</table></div>';
    document.body.appendChild(fixture);
    const root=document.documentElement,original=root.getAttribute('data-theme');
    const get=(node)=> {
      const st=getComputedStyle(node);
      return {background:st.backgroundColor,color:st.color,fontSize:st.fontSize,
        fontWeight:st.fontWeight,spacing:st.letterSpacing,transform:st.textTransform,
        borderTop:st.borderTopColor,borderBottom:st.borderBottomColor,
        borderBottomWidth:st.borderBottomWidth, divider:st.getPropertyValue('--pfc-table-divider').trim(),
        radius:st.borderTopLeftRadius,borderRight:st.borderRightWidth};
    };
    const state={};
    try {
      for(const theme of ['dark','light']) {
        root.setAttribute('data-theme',theme);
        const report=document.querySelector('#reportingFiles');
        const ours={
          panel:get(report.querySelector('.reporting-table-scroll')),
          heading:get(report.querySelector('thead th')),
          firstCell:get(report.querySelector('tbody td'))
        };
        const reference={
          panel:get(fixture.querySelector('.printer-group-members')),
          heading:get(fixture.querySelector('thead th')),
          firstCell:get(fixture.querySelector('tbody td'))
        };
        state[theme]={ours,reference};
      }
    } finally {
      if(original===null)root.removeAttribute('data-theme');
      else root.setAttribute('data-theme',original);
      fixture.remove();
    }
    return state;
  });
  for (const [theme,{ours,reference}] of Object.entries(fileTableTheme)) {
    for (const prop of ['background','borderTop','radius'])
      assert.equal(ours.panel[prop],reference.panel[prop],
        theme+' file table should use the controller panel '+prop);
    for (const prop of ['background','color','fontSize','fontWeight','spacing','transform','borderBottom','borderRight'])
      assert.equal(ours.heading[prop],reference.heading[prop],
        theme+' file table heading should match controller '+prop);
    // The synthetic file table has one row, so both this cell and the group
    // fixture's last row omit their divider. The computed border colour would
    // fall back to currentColor and differ by cell text; check the actual
    // divider token plus no-border final-row geometry instead.
    assert.equal(ours.firstCell.divider,reference.firstCell.divider,
      theme+' file table uses the same row separator token');
    assert.equal(ours.firstCell.borderBottomWidth,reference.firstCell.borderBottomWidth,
      theme+' file table last row must omit its bottom border');
    assert.equal(ours.firstCell.borderRight,'0px',
      theme+' file table body should not contain isolated vertical gridlines');
  }
  // The popular-files table now shares one 50/50 desktop row with the
  // filament kilogram donut chart. Neither half may overflow the whole page.
  const layout=await page.evaluate(()=>{
    const grid=document.querySelector('.reporting-analytics-grid');
    const files=document.querySelector('.reporting-analytics-files');
    const materials=document.querySelector('.reporting-analytics-materials');
    const chart=document.querySelector('#reportingMaterials');
    const left=files.getBoundingClientRect(),right=materials.getBoundingClientRect();
    return {columns:getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      filesWidth:left.width,materialWidth:right.width,
      filesScroll:files.querySelector('.reporting-table-scroll').scrollWidth >
        files.querySelector('.reporting-table-scroll').clientWidth,
      viewportOverflow:document.documentElement.scrollWidth>innerWidth+2,
      chartPresent:chart!==null};
  });
  if(layout.columns===2){
    assert.ok(Math.abs(layout.filesWidth-layout.materialWidth)<3,
      'Popular files and kg graph must take equal desktop widths');
    assert.equal(layout.filesScroll,true,'six-column file table scrolls inside its half when required');
  }
  assert.equal(layout.chartPresent,true);
  assert.equal(layout.viewportOverflow,false,'paired analytics cannot overflow the document');
  // Both selectors should appear level at the top-right of their equal-width
  // desktop cards. The filament helper copy must not force an extra row.
  const headerAlignment=await page.evaluate(()=>{
    const geometry=(selector)=> {
      const el=document.querySelector(selector);
      const r=el.getBoundingClientRect();
      return {top:r.top,right:r.right,bottom:r.bottom};
    };
    return {
      filesCard:geometry('.reporting-analytics-files'),
      materialCard:geometry('.reporting-analytics-materials'),
      filesButtons:geometry('.reporting-analytics-files .reporting-segmented'),
      materialButtons:geometry('.reporting-analytics-materials .reporting-segmented')
    };
  });
  if(layout.columns===2) {
    assert.ok(Math.abs(headerAlignment.filesButtons.top-headerAlignment.materialButtons.top)<=3,
      'filament grouping switch must align vertically with popular-files switch: '
      +JSON.stringify(headerAlignment));
    assert.ok(Math.abs(headerAlignment.filesButtons.right-headerAlignment.filesCard.right
      -(headerAlignment.materialButtons.right-headerAlignment.materialCard.right))<=3,
      'both grouping selectors must have matching right-edge inset');
  }
  for (const [mode,label] of [['filament','Example · ASA-CF · ASA'],['type','ASA']]) {
    await page.evaluate(({mode,label})=>{
      const base=window.__PFC_REPORTING_UI_STATE__ || {};
      window.dispatchEvent(new CustomEvent('pfc:reporting-ui-state',{detail:{
        ...base,materialMode:mode,
        files:[{
          id:'layout-check',rank:1,fileName:'Regression layout sample.3mf',
          libraryFileId:null,previewUrl:'',completed:10,failed:0,
          successRate:'100%',materialText:'0.45 kg',materialCostText:'£6.00',
          materialPartial:false,materialCostPartial:false,
          materialTitle:'Recorded for 10 of 10 completed jobs',
          costTitle:'Recorded £6.00 for 10 jobs',
          printTime:'2h 0m',printTimePartial:false,printTimeTitle:'2 hours recorded'
        }],
        materials:{rows:[
          {key:'sample',label,note:'Historical materials sample',
            kg:'1.50',percentage:'75.0%',percent:75,barPercent:100,
            barColour:'#dc5964',donutColour:'#dc5964',donutPath:"M 100 10 A 90 90 0 1 1 10 100 L 32 100 A 68 68 0 1 0 100 32 Z",cost:'£19.50'},
          {key:'sample2',label:'PLA',note:'',kg:'0.50',
            percentage:'25.0%',percent:25,barPercent:33.33,
            barColour:'var(--ds-brand-strong)',donutColour:'var(--reporting-donut-2)',
            donutPath:"M 10 100 A 90 90 0 0 1 100 10 L 100 32 A 68 68 0 0 0 32 100 Z",cost:'£4.50'}
        ],totalKg:'2.00',totalCost:'£24.00'}
      }}));
    },{mode,label});
    await page.waitForFunction((materialLabel)=>
      document.querySelector('#reportingMaterials .reporting-usage-description strong')?.textContent===materialLabel,label);
    const rows=page.locator('#reportingMaterials .reporting-usage-row');
    assert.equal(await rows.count(),2,mode+' retains all historical kg rows');
    assert.equal(await page.locator('#reportingMaterials .reporting-usage-weight strong').textContent(),'2.00 kg');
    assert.match(await page.locator('#reportingMaterials .reporting-usage-total').innerText(),/£24.00/);
    assert.match(await page.locator('#reportingMaterials .reporting-usage-donut').getAttribute('aria-label'),/Proportion of recorded filament usage/);
    assert.match(await rows.first().locator('.reporting-usage-value').innerText(),/1\.50 kg[\s\S]*75\.0%/);
    const shapes=page.locator('#reportingMaterials .reporting-usage-donut path');
    assert.equal(await shapes.count(),2,mode+' shows two donut sectors');
    assert.match(await shapes.first().getAttribute('d'),/ A 90 90 0 1 1 /,
      mode+' first sector spans three quarters');
    assert.match(await shapes.last().getAttribute('d'),/ A 90 90 0 0 1 /,
      mode+' remaining sector spans one quarter');
    const themes=await page.evaluate(()=>{
      const root=document.documentElement,original=root.getAttribute('data-theme'),values={};
      try{
        for(const theme of ['dark','light']){
          root.setAttribute('data-theme',theme);
          const chart=document.querySelector('#reportingMaterials .reporting-usage-chart');
          const donut=chart.querySelector('.reporting-usage-donut');
          const slices=[...donut.querySelectorAll('path')];
          const ring=donut.getBoundingClientRect();
          const weight=chart.querySelector('.reporting-usage-weight').getBoundingClientRect();
          const total=chart.querySelector('.reporting-usage-total');
          values[theme]={
            donutWidth:ring.width,
            centreOffset:Math.hypot(weight.x+weight.width/2-ring.x-ring.width/2,weight.y+weight.height/2-ring.y-ring.height/2),
            firstColour:getComputedStyle(slices[0]).fill,
            secondColour:getComputedStyle(slices[1]).fill,
            border:getComputedStyle(slices[0]).strokeWidth,
            surface:getComputedStyle(chart).backgroundColor,
            total:getComputedStyle(total).backgroundColor,
            viewportOverflow:document.documentElement.scrollWidth>innerWidth+2
          };
        }
      }finally{
        if(original===null)root.removeAttribute('data-theme');
        else root.setAttribute('data-theme',original);
      }
      return values;
    });
    for(const [theme,result] of Object.entries(themes)){
      assert.ok(result.donutWidth>=120,mode+' '+theme+' donut is visible');
      assert.ok(result.centreOffset<1,mode+' '+theme+' total is centred in the donut');
      assert.equal(result.firstColour,'rgb(220, 89, 100)',mode+' '+theme+' catalogue colour');
      assert.notEqual(result.secondColour,'rgba(0, 0, 0, 0)',mode+' '+theme+' fallback colour');
      assert.notEqual(result.firstColour,result.secondColour,mode+' '+theme+' distinguishable sectors');
      assert.notEqual(result.border,'0px',mode+' '+theme+' slice outlines are visible');
      assert.notEqual(result.surface,'rgba(0, 0, 0, 0)');
      assert.notEqual(result.total,'rgba(0, 0, 0, 0)');
      assert.equal(result.viewportOverflow,false,mode+' '+theme+' no horizontal overflow');
    }
  }
  // The default six-row list must be fully visible without a vertical
  // scrollbar, and both paired cards must finish at the same height.
  await page.evaluate(() => {
    const base=window.__PFC_REPORTING_UI_STATE__ || {};
    const files=Array.from({length:6},(_,i)=>({
      id:'top-six-'+i,rank:i+1,fileName:'Print file '+(i+1)+'.gcode',
      completed:6-i,failed:0,materialText:'0.08 kg',
      materialCostText:'£1.00',materialPartial:false,materialCostPartial:false,
      materialTitle:'Recorded weight',costTitle:'Recorded cost'
    }));
    window.dispatchEvent(new CustomEvent('pfc:reporting-ui-state',{detail:{
      ...base,fileScope:'top6',files,
      materials:{rows:[
        {key:'asa',label:'ASA',kg:'0.40',percentage:'80.0%',donutColour:'var(--reporting-donut-1)',
          donutPath:'M 100 10 A 90 90 0 1 1 10 100 L 32 100 A 68 68 0 1 0 100 32 Z',cost:'£4.00'},
        {key:'pla',label:'PLA',kg:'0.10',percentage:'20.0%',donutColour:'var(--reporting-donut-2)',
          donutPath:'M 10 100 A 90 90 0 0 1 100 10 L 100 32 A 68 68 0 0 0 32 100 Z',cost:'£1.00'}
      ],totalKg:'0.50',totalCost:'£5.00'}
    }}));
  });
  await page.waitForFunction(()=>document.querySelectorAll('#reportingFiles tbody tr').length===6);
  const sixLayout=await page.evaluate(()=>{
    const rect=selector=>document.querySelector(selector).getBoundingClientRect();
    const files=rect('.reporting-analytics-files');
    const materials=rect('.reporting-analytics-materials');
    const scroll=document.querySelector('#reportingFiles .reporting-table-scroll');
    const total=rect('#reportingMaterials .reporting-usage-total');
    return {filesBottom:files.bottom,materialsBottom:materials.bottom,
      fileClient:scroll.clientHeight,fileContent:scroll.scrollHeight,
      totalBottom:total.bottom,
      verticalScrollbar:scroll.scrollHeight>scroll.clientHeight+1};
  });
  assert.equal(sixLayout.verticalScrollbar,false,'Top 6 never cuts off a ranked row');
  assert.ok(Math.abs(sixLayout.filesBottom-sixLayout.materialsBottom)<=2,
    'the two side-by-side cards must have equal bottom edges: '+JSON.stringify(sixLayout));
  assert.ok(sixLayout.materialsBottom-sixLayout.totalBottom<25,
    'the filament total should stay at the bottom of the paired card');
  // All files keeps its contained vertical scrollbar when the list is long.
  await page.evaluate(()=>{
    document.querySelector('.reporting-analytics-files').dataset.reportingFilesView='all';
    const base=window.__PFC_REPORTING_UI_STATE__ || {};
    const files=Array.from({length:12},(_,i)=>({
      id:'all-files-'+i,rank:i+1,fileName:'Print file '+(i+1)+'.gcode',
      completed:12-i,failed:0,materialText:'0.05 kg',
      materialCostText:'£1.00',materialPartial:false,materialCostPartial:false,
      materialTitle:'Recorded weight',costTitle:'Recorded cost'
    }));
    window.dispatchEvent(new CustomEvent('pfc:reporting-ui-state',{detail:{...base,fileScope:'all',files}}));
  });
  await page.waitForFunction(()=>document.querySelectorAll('#reportingFiles tbody tr').length===12);
  const allScroll=await page.locator('#reportingFiles .reporting-table-scroll').evaluate(el=>({
    client:el.clientHeight,content:el.scrollHeight,overflow:getComputedStyle(el).overflowY
  }));
  assert.ok(allScroll.content>allScroll.client+1,'All files remains vertically scrollable for long lists');
  assert.equal(allScroll.overflow,'auto');

  // Both remaining Analytics tables must match the established Printer Groups
  // table standard in both themes, including row-header (th) cells.
  await page.evaluate(() => {
    const state=window.__PFC_REPORTING_UI_STATE__ || {};
    window.dispatchEvent(new CustomEvent('pfc:reporting-ui-state',{detail:{
      ...state,
      files:[{id:'layout-check',rank:1,fileName:'Regression layout sample.3mf',
        libraryFileId:null,previewUrl:'',completed:10,failed:0,successRate:'100%',
        materialText:'0.45 kg',materialCostText:'£6.00',materialTitle:'Measured grams',
        costTitle:'Historical GBP',printTime:'2h 0m',printTimeTitle:'Recorded time'}],
      printers:[{id:'printer-a',name:'Sample Printer A',attempts:8,completed:5,
        failed:3,failureRate:'37.5%',trend:'Worsening',latestFailure:'Today',
        attention:['Failure rate high']},
        {id:'printer-b',name:'Sample Printer B',attempts:4,completed:3,
        failed:1,failureRate:'25%',trend:'Stable',latestFailure:'Yesterday',
        attention:['Failed job']}],
      printerActivity:true,
      fileFailures:[{id:'failure-a',fileName:'Test failure.3mf',attempts:5,
        failed:2,failureRate:'40%',lastFailure:'Today'},
        {id:'failure-b',fileName:'Test failure B.3mf',attempts:2,
        failed:1,failureRate:'50%',lastFailure:'Yesterday'}]
    }}));
  });
  await page.waitForFunction(() =>
    document.querySelectorAll('#reportingPrinters tbody tr').length===2 &&
    document.querySelectorAll('#reportingFileFailures tbody tr').length===2);
  const otherTableStyles=await page.evaluate(() => {
    const fixture=document.createElement('div');
    fixture.style.cssText='position:fixed;left:-5000px;top:0;';
    fixture.innerHTML='<div class="printer-group-members"><table class="printer-group-members-table">'
      +'<thead><tr><th>Printer</th></tr></thead><tbody><tr><td>First</td></tr>'
      +'<tr><td>Second</td></tr></tbody></table></div>';
    document.body.appendChild(fixture);
    const root=document.documentElement,old=root.getAttribute('data-theme');
    const props=el=>{
      const st=getComputedStyle(el);
      return {bg:st.backgroundColor,color:st.color,size:st.fontSize,
        weight:st.fontWeight,spacing:st.letterSpacing,upper:st.textTransform,
        radius:st.borderTopLeftRadius,border:st.borderTopColor,
        divider:st.borderBottomColor,bottom:st.borderBottomWidth,
        right:st.borderRightWidth,padding:st.padding};
    };
    const output={};
    try{
      for(const theme of ['dark','light']){
        root.setAttribute('data-theme',theme);
        const ref={
          panel:props(fixture.querySelector('.printer-group-members')),
          header:props(fixture.querySelector('thead th')),
          body:props(fixture.querySelector('tbody tr:first-child td')),
          final:props(fixture.querySelector('tbody tr:last-child td'))
        };
        output[theme]={ref,tables:{}};
        for(const id of ['reportingPrinters','reportingFileFailures']){
          const el=document.getElementById(id);
          output[theme].tables[id]={
            panel:props(el.querySelector('.reporting-table-scroll')),
            header:props(el.querySelector('thead th')),
            body:props(el.querySelector('tbody tr:first-child > :first-child')),
            final:props(el.querySelector('tbody tr:last-child > :first-child')),
            hover:getComputedStyle(el).getPropertyValue('--pfc-table-hover').trim()
          };
        }
      }
    }finally{
      if(old===null)root.removeAttribute('data-theme');
      else root.setAttribute('data-theme',old);
      fixture.remove();
    }
    return output;
  });
  for(const [theme,{ref,tables}] of Object.entries(otherTableStyles)){
    for(const [id,t] of Object.entries(tables)){
      for(const prop of ['bg','radius','border'])
        assert.equal(t.panel[prop],ref.panel[prop],theme+' '+id+' panel '+prop);
      for(const prop of ['bg','color','size','weight','spacing','upper','divider','right','padding'])
        assert.equal(t.header[prop],ref.header[prop],theme+' '+id+' heading '+prop);
      for(const prop of ['bottom','right','padding'])
        assert.equal(t.body[prop],ref.body[prop],theme+' '+id+' first-row '+prop);
      assert.equal(t.final.bottom,ref.final.bottom,theme+' '+id+' final-row divider');
      assert.ok(t.hover,theme+' '+id+' inherits hover token');
    }
  }
  const reportingLayout = await page.evaluate(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const scroll = document.querySelector('#reportingFiles .reporting-table-scroll');
    return {
      statsBottom:box('#reportingKpis').bottom,
      chartTop:box('.reporting-analytics-trend').top,
      chartBottom:box('.reporting-analytics-trend').bottom,
      filesTop:box('.reporting-analytics-files').top,
      fileCardWidth:box('.reporting-analytics-files').width,
      fileTableWidth:scroll.getBoundingClientRect().width,
      tableOverhang:scroll.scrollWidth - scroll.clientWidth
    };
  });
  assert.ok(reportingLayout.chartTop >= reportingLayout.statsBottom - 1,
    'Main trend graph must follow headline KPI cards');
  assert.ok(reportingLayout.filesTop >= reportingLayout.chartBottom - 1,
    'Most popular files must follow the trend graph');
  assert.ok(reportingLayout.fileTableWidth >= reportingLayout.fileCardWidth - 40,
    'Print file table must fill its section, not stop at a fixed narrow width');
  assert.ok(reportingLayout.tableOverhang > 0,
    'The six-column ranking table remains locally scrollable at laptop widths');
  // This fixture is sent directly to Preact, not injected into the server's
  // persisted report. Confirm that accessible sort controls are rendered;
  // the executable reporting UI tests cover actual ordering and direction.
  for (const key of ['materialGrams','materialCost']) {
    const button=page.locator('#reportingFiles [data-reporting-file-sort="'+key+'"]');
    assert.equal(await button.count(),1,'sortable resource column '+key+' must be rendered');
    assert.equal(await button.getAttribute('aria-pressed'),'false');
  }
  await page.locator('[data-reporting-files-scope="all"]').click();
  assert.equal(await page.locator('[data-reporting-files-scope="all"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-reporting-files-scope="top6"]').click();
  assert.equal(await page.locator('[data-reporting-files-scope="top6"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-reporting-material-mode="filament"]').click();
  assert.equal(await page.locator('[data-reporting-material-mode="filament"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-reporting-material-mode="type"]').click();
  assert.equal(await page.locator('[data-reporting-material-mode="type"]').getAttribute('aria-pressed'),'true');
  // Segmented table selectors are 2-choice groups, not the Dashboard's
  // boolean role=switch. Verify accessible state and token-driven appearance.
  const segmentedStyles=await page.evaluate(()=>{
    const root=document.documentElement;
    const original=root.getAttribute('data-theme');
    const output={};
    try {
      for(const theme of ['dark','light']){
        root.setAttribute('data-theme',theme);
        output[theme]=[...document.querySelectorAll('.reporting-segmented')].map(group=>{
          const btns=[...group.querySelectorAll('button')];
          const styles=btns.map(btn=>getComputedStyle(btn));
          const s=getComputedStyle(group);
          return {
            role:group.getAttribute('role'),label:group.getAttribute('aria-label'),
            pressed:btns.map(btn=>btn.getAttribute('aria-pressed')),
            height:btns.map(btn=>btn.getBoundingClientRect().height),
            borders:btns.map((_,i)=>styles[i].borderTopWidth),
            selected:styles[0].backgroundColor,other:styles[1].backgroundColor,
            selectedColor:styles[0].color,otherColor:styles[1].color,
            brandStrong:s.getPropertyValue('--ds-brand-strong').trim(),
            focus:s.getPropertyValue('--ds-focus').trim()
          };
        });
      }
    } finally {
      if(original===null)root.removeAttribute('data-theme');
      else root.setAttribute('data-theme',original);
    }
    return output;
  });
  for(const [theme,groups] of Object.entries(segmentedStyles)){
    assert.equal(groups.length,2,theme+' expects two reporting choice groups');
    for(const group of groups){
      assert.equal(group.role,'group',theme+' segmented choice is not a boolean switch');
      assert.ok(group.label,theme+' segmented choice must have an accessible label');
      assert.deepEqual(group.pressed,['true','false'],
        theme+' exactly one choice must be active');
      assert.ok(group.height.every(height=>height>=42),
        theme+' segmented controls must use the standard 42px target');
      assert.notEqual(group.selected,group.other,
        theme+' selected and inactive controls must look different');
      assert.notEqual(group.selectedColor,group.otherColor,
        theme+' selected choice must have visibly different text');
    }
  }
  await page.reload({waitUntil:'load'});
  await reportsLoaded(page,'refreshed report');
  await page.locator('[data-reporting-tab="filament"]').click();
  await page.waitForFunction(()=>document.querySelector('#reportingPanelFilament')?.hidden===false);
  await page.locator('[data-reporting-tab="pricing"]').click();
  await page.waitForFunction(()=>document.querySelector('#reportingPanelPricing')?.hidden===false);
  await page.waitForFunction(()=>document.querySelector('#reportingPricingFields')?.disabled===false);
  await page.locator('[data-reporting-tab="analytics"]').click();
  await page.waitForFunction(()=>document.querySelector('#reportingPanelAnalytics')?.hidden===false);
  // Leave a visible scroll gutter after the final failure-analysis card.
  // This is page spacing, not extra height or a border on the card itself.
  for (const [width, height, minSpace] of [[1365, 900, 32], [390, 844, 24]]) {
    await page.setViewportSize({ width, height });
    const clearance = await page.evaluate(() => {
      const panel = document.querySelector('#reportingPanelAnalytics');
      const lastCard = panel.querySelector('.reporting-analytics-failures');
      return {
        padding:parseFloat(getComputedStyle(panel).paddingBottom),
        gap:panel.getBoundingClientRect().bottom - lastCard.getBoundingClientRect().bottom,
        overflow:document.scrollingElement.scrollHeight - document.scrollingElement.clientHeight
      };
    });
    assert.ok(clearance.padding >= minSpace, 'Analytics tab must provide a bottom gutter');
    assert.ok(clearance.gap >= minSpace - 1,
      'Failure-analysis border needs clearance from the end of the Analytics page');
    assert.ok(clearance.overflow > 0, 'Reporting page must remain vertically scrollable');
  }
  await page.setViewportSize({width:1365,height:900});

  console.log('Chromium: click navigation and history Back/Forward');
  await page.locator('#queueBtn').click();
  await page.waitForFunction(()=>location.pathname==='/queue'&&!document.querySelector('#queueDialog').hidden);
  await page.locator('#libraryBtn').click();
  await page.waitForFunction(()=>location.pathname==='/library'&&!document.querySelector('#libraryDialog').hidden);
  await page.goBack({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>location.pathname==='/queue'&&!document.querySelector('#queueDialog').hidden);
  await page.goForward({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>location.pathname==='/library'&&!document.querySelector('#libraryDialog').hidden);

  console.log('Chromium: live Preact state dispatch must rerender reporting');
  await page.goto(url+'/reports',{waitUntil:'load'});
  await reportsLoaded(page,'before live update');
  await page.evaluate(()=>{
    window.dispatchEvent(new CustomEvent('pfc:reporting-ui-state',{
      detail:{...(window.__PFC_REPORTING_UI_STATE__||{}),kpis:[{label:'Synthetic telemetry',value:'2718'}]}
    }));
  });
  await page.waitForFunction(()=>document.querySelector('#reportingKpis')?.textContent?.includes('Synthetic telemetry')
    && document.querySelector('#reportingKpis')?.textContent?.includes('2718'));

  console.log('Chromium: live fleet presentation updates the same keyed printer card');
  // Isolate the Preact bridge check from a real empty-fleet SSE update racing
  // the synthetic test row, while retaining actual Chromium DOM reconciliation.
  await page.route('**/api/events',(route)=>route.fulfill({
    status:200,headers:{'content-type':'text/event-stream'},
    body:': fleet bridge fixture\n\n'
  }));
  await page.goto(url+'/',{waitUntil:'load'});
  await preactReady(page);
  // Preact hooks register event subscriptions in an effect after first paint.
  await page.waitForTimeout(250);
  await page.evaluate(()=>{
    const printer={
      id:'synthetic-fleet-printer',name:'Synthetic printer',visible:true,
      state:'Idle',stateClass:'idle',progress:0,progressText:'0%',
      jobName:'No active job',hostText:'localhost',nozzleLabel:'Nozzle',
      nozzle:'25°C',bed:'25°C',layer:'—',remaining:'—',
      lastSeen:'just now',latency:'1 ms',image:{label:'Synthetic'}
    };
    window.dispatchEvent(new CustomEvent('pfc:dashboard-fleet-state',{
      detail:{printers:[printer]}
    }));
  });
  await page.waitForFunction(()=>document.querySelector('[data-printer-card="synthetic-fleet-printer"] [data-name]')?.textContent==='Synthetic printer');
  await page.evaluate(()=>{
    const printer={
      id:'synthetic-fleet-printer',name:'Synthetic printer',visible:true,
      state:'Printing',stateClass:'printing',progress:46,progressText:'46%',
      jobName:'sample.gcode',hostText:'localhost',nozzleLabel:'Nozzle',
      nozzle:'205°C',bed:'60°C',layer:'22',remaining:'00:30',
      lastSeen:'just now',latency:'2 ms',image:{label:'Synthetic'}
    };
    window.dispatchEvent(new CustomEvent('pfc:dashboard-fleet-state',{
      detail:{printers:[printer]}
    }));
  });
  await page.waitForFunction(()=>{
    const card=document.querySelector('[data-printer-card="synthetic-fleet-printer"]');
    return card && card.querySelector('[data-progress-value]')?.textContent==='46%'
      && card.querySelector('[data-job-name]')?.textContent==='sample.gcode'
      && card.querySelector('[data-nozzle]')?.textContent==='205°C';
  });
  assert.equal(await page.locator('[data-printer-card="synthetic-fleet-printer"]').count(),1,
    'Preact reconciles an existing printer rather than duplicating its card');
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('pfc:dashboard-fleet-state',{detail:{printers:[]}})));
  await page.waitForFunction(()=>!document.querySelector('[data-printer-card="synthetic-fleet-printer"]'));
  await page.unroute('**/api/events');
}

async function groupEditorSmoke(browser,url) {
  console.log('Chromium: Preact printer group editor owns create/edit/delete and preserves drafts');
  const context=await browser.newContext({viewport:{width:1365,height:900}});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',(e)=>errors.push(e.message));
  page.on('dialog',(dialog)=>dialog.accept());
  let groups=[{id:'seed-group',name:'Existing group',printerIds:[],members:[]}];
  const counts={post:0,patch:0,delete:0};
  await context.route('**/api/events',(route)=>route.fulfill({
    status:200,headers:{'content-type':'text/event-stream'},
    body:': isolated group editor fixture\\n\\n'
  }));
  // Keep this regression safe even when PFC_BROWSER_TEST_BASE_URL is set.
  // All group mutations go to this in-memory Playwright fixture.
  await context.route('**/api/printer-groups**',async (route)=>{
    const request=route.request();
    const method=request.method();
    const pathname=new URL(request.url()).pathname;
    const id=pathname.split('/')[3]||'';
    let status=200,payload={};
    const body=['POST','PATCH'].includes(method) ? request.postDataJSON() : {};
    if(method==='GET' && pathname==='/api/printer-groups'){
      payload={version:1,groups};
    } else if(method==='POST'){
      counts.post++;
      if(groups.some((item)=>item.name.toLowerCase()===String(body.name).toLowerCase())){
        status=400;payload={error:'A printer group with this name already exists'};
      } else {
        const created={id:'created-group',name:body.name,printerIds:body.printerIds,members:[]};
        groups=[...groups,created];payload={group:created};
      }
    } else if(method==='PATCH' && id){
      counts.patch++;
      groups=groups.map((item)=>item.id===id?{...item,name:body.name,printerIds:body.printerIds}:item);
      payload={group:groups.find((item)=>item.id===id)};
    } else if(method==='DELETE' && id){
      counts.delete++;
      groups=groups.filter((item)=>item.id!==id);
      payload={success:true};
    } else {
      status=404;payload={error:'Unknown fixture request'};
    }
    await route.fulfill({status,contentType:'application/json',body:JSON.stringify(payload)});
  });
  try {
    await page.goto(url+'/groups',{waitUntil:'load'});
    await preactReady(page);
    await page.locator('#printerGroupsTabCreate[aria-selected="true"]').waitFor();
    // The direct /groups route initializes while app.js is still fetching the
    // group cache. Do not click another tab before that first publication.
    await page.waitForFunction(() => document.querySelector('#printerGroupsTabExisting')
      ?.textContent?.includes('(1)'));
    assert.equal(await page.locator('#printerGroupForm').count(),1,'create tab owns its form');
    assert.equal(await page.locator('#printerGroupsList').count(),0,'existing list not rendered in create tab');
    await page.locator('#printerGroupsTabExisting').click();
    await page.locator('[data-printer-group-edit="seed-group"]').waitFor();
    assert.equal(await page.locator('#printerGroupForm').count(),0,'list tab starts without an editor');
    assert.equal(await page.locator('#printerGroupsList').count(),1,'existing list is visible in second tab');
    await page.locator('#printerGroupsTabCreate').click();

    // An SSE/reload-style state publication must not overwrite unsaved inputs.
    await page.evaluate(()=>{
      const current=window.__PFC_PRINTER_GROUPS_UI_STATE__;
      const withPrinters={
        ...current,
        printers:[
          {id:'sample-one',name:'Sample One',manufacturer:'Snapmaker',model:'U1'},
          {id:'sample-two',name:'Sample Two',manufacturer:'FlashForge',model:'AD5M Pro'},
          ...Array.from({length:180},(_,i)=>({
            id:'bulk-'+i,name:'Printer '+String(i).padStart(3,'0'),
            manufacturer:'Test manufacturer',model:'Model '+i
          }))
        ]
      };
      window.dispatchEvent(new CustomEvent('pfc:printer-groups-ui-state',{detail:withPrinters}));
      window.__PFC_TEST_GROUP_STATE__=withPrinters;
    });
    const layout=await page.locator('#printerGroupMembers').evaluate((panel)=>{
      const header=panel.querySelector('th');
      return {
        rowCount:panel.querySelectorAll('tbody tr').length,
        scrollHeight:panel.scrollHeight,clientHeight:panel.clientHeight,
        overflowY:getComputedStyle(panel).overflowY,
        headerPosition:getComputedStyle(header).position
      };
    });
    assert.equal(layout.rowCount,182,'all 182 simulated printer choices are in one table');
    assert.ok(layout.scrollHeight>layout.clientHeight,'large membership list scrolls inside a bounded panel');
    assert.equal(layout.overflowY,'auto','membership table is independently scrollable');
    assert.equal(layout.headerPosition,'sticky','membership column headers stay in place');

    // All tabular surfaces use the same controller table design system in
    // both themes. The empty Alerts view has no table, so use a detached
    // DOM fixture with the production class names to exercise its CSS.
    const tableStyles=await page.evaluate(()=>{
      const wrapper=document.createElement('div');
      wrapper.style.position='fixed';
      wrapper.style.left='-5000px';
      wrapper.innerHTML=`<div class="alert-history-table">
        <div class="alert-history-head">Alert heading</div>
      </div><div class="frontend-renderer-table">
        <table><thead><tr><th>Renderer</th></tr></thead></table>
      </div><div class="material-table-head">Toolhead</div>`;
      document.body.append(wrapper);
      const root=document.documentElement;
      const initial=root.getAttribute('data-theme');
      const props=(el)=>{
        const computed=getComputedStyle(el);
        return {
          background:computed.backgroundColor,
          color:computed.color,
          size:computed.fontSize,
          weight:computed.fontWeight,
          spacing:computed.letterSpacing,
          transform:computed.textTransform
        };
      };
      const result={};
      try {
        for(const theme of ['dark','light']){
          root.setAttribute('data-theme',theme);
          const group=props(document.querySelector('.printer-group-members-table th'));
          const dashboard=props(document.querySelector('.fleet-table-header'));
          const alerts=props(wrapper.querySelector('.alert-history-head'));
          const renderer=props(wrapper.querySelector('.frontend-renderer-table th'));
          const toolhead=props(wrapper.querySelector('.material-table-head'));
          const memberSurface=getComputedStyle(document.querySelector('#printerGroupMembers'));
          const alertSurface=getComputedStyle(wrapper.querySelector('.alert-history-table'));
          result[theme]={group,dashboard,alerts,renderer,toolhead,
            memberSurface:{background:memberSurface.backgroundColor,border:memberSurface.borderTopColor},
            alertSurface:{background:alertSurface.backgroundColor,border:alertSurface.borderTopColor}};
        }
      } finally {
        if(initial===null)root.removeAttribute('data-theme');
        else root.setAttribute('data-theme',initial);
        wrapper.remove();
      }
      return result;
    });
    for(const [theme,styles] of Object.entries(tableStyles)){
      for(const type of ['dashboard','alerts','renderer','toolhead']){
        assert.deepEqual(styles.group,styles[type],
          theme+' table headings must use the shared header appearance: '+type);
      }
      assert.deepEqual(styles.memberSurface,styles.alertSurface,
        theme+' printer membership panel must match alert table surface and border');
      assert.equal(styles.group.transform,'uppercase',
        theme+' table header labels must be uppercase');
      assert.equal(styles.group.weight,'800',
        theme+' table header labels must use the common weight');
    }

    await page.locator('[data-printer-group-member][value="sample-one"]').check();
    await page.locator('[data-printer-group-member][value="bulk-179"]').check();
    await page.locator('#printerGroupMemberSearch').fill('Printer 179');
    assert.equal(await page.locator('#printerGroupMembers tbody tr').count(),1,
      'search narrows choices to the matching printer');
    assert.ok(await page.locator('[data-printer-group-member][value="bulk-179"]').isChecked(),
      'matching printer retains selection during filtering');
    await page.locator('[data-printer-group-clear-visible]').click();
    assert.equal(await page.locator('[data-printer-group-member][value="bulk-179"]').isChecked(),false,
      'clear visible deselects the filtered printer');
    await page.locator('[data-printer-group-select-visible]').click();
    assert.ok(await page.locator('[data-printer-group-member][value="bulk-179"]').isChecked(),
      'select visible restores filtered selection');
    await page.locator('#printerGroupMemberSearch').fill('');
    assert.ok(await page.locator('[data-printer-group-member][value="sample-one"]').isChecked(),
      'select/clear filtered items must not change hidden selections');
    assert.match(await page.locator('#printerGroupMemberCount').innerText(),/2 selected/);
    const stickyHeader=await page.locator('#printerGroupMembers').evaluate((panel)=>{
      panel.scrollTop=220;
      return {
        wrapperTop:panel.getBoundingClientRect().top,
        headerTop:panel.querySelector('th').getBoundingClientRect().top
      };
    });
    assert.ok(stickyHeader.headerTop>=stickyHeader.wrapperTop-2
      && stickyHeader.headerTop<=stickyHeader.wrapperTop+4,
      'the table header stays visible while its body is scrolled');
    await page.locator('#printerGroupName').fill('Unsubmitted draft');
    await page.locator('#printerGroupsTabExisting').click();
    assert.equal(await page.locator('#printerGroupForm').count(),0,'tab switch hides create form');
    await page.locator('#printerGroupsTabCreate').click();
    assert.equal(await page.locator('#printerGroupName').inputValue(),'Unsubmitted draft',
      'switching tabs does not discard a create draft');
    assert.ok(await page.locator('[data-printer-group-member][value="sample-one"]').isChecked(),
      'switching tabs retains selected members');
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent('pfc:printer-groups-ui-state',{
      detail:window.__PFC_TEST_GROUP_STATE__
    })));
    assert.equal(await page.locator('#printerGroupName').inputValue(),'Unsubmitted draft',
      'external group snapshot must preserve the user draft');
    assert.ok(await page.locator('[data-printer-group-member][value="sample-one"]').isChecked(),
      'group membership draft must survive an external update');

    // Reload to discard the synthetic printer IDs; exercise CRUD against the
    // in-memory group API without a real configured printer.
    await page.reload({waitUntil:'load'});
    await preactReady(page);
    await page.locator('#printerGroupsTabCreate[aria-selected="true"]').waitFor();
    // The direct /groups route initializes while app.js is still fetching the
    // group cache. Do not click another tab before that first publication.
    await page.waitForFunction(() => document.querySelector('#printerGroupsTabExisting')
      ?.textContent?.includes('(1)'));
    await page.locator('#printerGroupsTabExisting').click();
    await page.locator('[data-printer-group-edit="seed-group"]').waitFor();
    await page.locator('#printerGroupsTabCreate').click();
    await page.locator('#printerGroupName').fill('Production');
    await page.locator('#printerGroupSubmit').click();
    await page.waitForFunction(()=>
      document.querySelector('#printerGroupsStatus')?.textContent?.includes('created.'));
    await page.locator('[data-printer-group-edit="created-group"]').waitFor();
    assert.equal(await page.locator('#printerGroupsTabExisting').getAttribute('aria-selected'),'true',
      'successfully created groups appear immediately on the existing-groups tab');
    assert.equal(await page.locator('#printerGroupForm').count(),0,
      'successful create does not leave an edit form in the existing-groups tab');
    assert.equal(counts.post,1,'one submit creates exactly one group');

    await page.locator('#printerGroupsTabCreate').click();
    await page.locator('#printerGroupName').fill('Production');
    await page.locator('#printerGroupSubmit').click();
    await page.locator('#printerGroupError[role="alert"]').getByText('already exists').waitFor();
    assert.equal(await page.locator('#printerGroupName').inputValue(),'Production',
      'failed create keeps entered name');
    assert.equal(counts.post,2,'duplicate submission is rejected without resetting form');

    await page.locator('#printerGroupsTabExisting').click();
    await page.locator('[data-printer-group-edit="created-group"]').click();
    assert.equal(await page.locator('#printerGroupName').inputValue(),'Production');
    await page.locator('#printerGroupName').fill('Production A');
    await page.locator('#printerGroupsTabCreate').click();
    assert.equal(await page.locator('#printerGroupForm').count(),1,
      'create tab stays independent from the in-progress group edit');
    await page.locator('#printerGroupsTabExisting').click();
    assert.equal(await page.locator('#printerGroupName').inputValue(),'Production A',
      'in-progress edit draft survives tab switching');
    await page.locator('#printerGroupSubmit').click();
    await page.waitForFunction(()=>
      document.querySelector('#printerGroupsStatus')?.textContent?.includes('updated.'));
    await page.locator('[data-printer-group-card="created-group"] strong').getByText('Production A').waitFor();
    assert.equal(counts.patch,1,'one edit submits exactly one patch');
    assert.equal(await page.locator('#printerGroupForm').count(),0,
      'saving an edit closes the edit form while retaining the existing-groups list');

    await page.locator('[data-printer-group-edit="seed-group"]').click();
    await page.locator('#printerGroupCancelEdit').click();
    assert.equal(await page.locator('#printerGroupsTabExisting').getAttribute('aria-selected'),'true',
      'cancel edit remains on the group-management tab');
    assert.equal(await page.locator('#printerGroupForm').count(),0,
      'cancel edit closes the edit form');

    await page.locator('[data-printer-group-delete="created-group"]').click();
    await page.waitForFunction(()=>!document.querySelector('[data-printer-group-card="created-group"]'));
    assert.equal(counts.delete,1,'one delete performs exactly one request');
    assert.ok(await page.locator('[data-printer-group-edit="seed-group"]').count(),
      'deleting one group does not remove unrelated groups');
    assert.deepEqual(errors,[],'group editor browser page must not throw');
  } finally {await context.close();}
}

async function queueCompatibilitySmoke(browser,url) {
  console.log('Chromium: compact queue compatibility, large farms, live updates and fallback');
  const printer = (kind, index) => ({printerId:`${kind}-${index}`,printerName:`${kind} printer ${index} <test>`,
    reasons:kind === 'ready' ? [] : [{text:'Loaded material needs attention & review'}]});
  const job = {id:'compact-job',fileName:'part.gcode',status:'queued',assignmentMode:'automatic',
    queuedAt:'2026-12-04T13:00:00Z',waitingReason:'No ready compatible printer',
    compatibility:{ready:Array.from({length:150},(_,i)=>printer('ready',i)),
      blocked:Array.from({length:120},(_,i)=>printer('waiting',i)),
      needsReview:[printer('review',0)],incompatible:Array.from({length:500},(_,i)=>printer('incompatible',i))}};
  for (const fallback of [false,true]) {
    const context=await browser.newContext({viewport:{width:1365,height:900}});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await context.addInitScript(()=>{
      window.EventSource=class extends EventTarget {
        constructor(){super();window.__queueTestEvents=this;}
        close(){}
      };
    });
    const payload={printers:[],version:controllerVersion,queue:{jobs:[job],productionBatches:[],bedClearance:[]}};
    for (const endpoint of ['fleet','queue']) await context.route(`**/api/${endpoint}`,route=>route.fulfill({
      status:200,contentType:'application/json',body:JSON.stringify(endpoint==='fleet'?payload:payload.queue)
    }));
    if (fallback) await context.route('**/dashboard-preact.js',route=>route.abort());
    try {
      await page.goto(url+'/queue');
      if (!fallback) await preactReady(page);
      const card=page.locator('[data-queue-job="compact-job"]');
      const details=card.locator('.queue-compatibility');
      const summary=details.locator('summary');
      const list=details.locator('.queue-compatibility-list');
      await summary.waitFor();
      assert.match(await summary.innerText(),/Eligible: 150 · Waiting: 120 · Needs review: 1/);
      assert.equal(await card.getByText('incompatible printer',{exact:false}).count(),0);
      assert.equal(await details.getAttribute('open'),null);
      const update=async(next)=>{
        await page.evaluate(payload=>window.__queueTestEvents.dispatchEvent(new MessageEvent('fleet',{
          data:JSON.stringify(payload)
        })),next);
        await page.waitForTimeout(100);
      };
      for (const theme of ['dark','light']) {
        await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
        for (const width of [1365,900,760,620,390,320]) {
          await page.setViewportSize({width,height:900});
          const closedHeight=(await card.boundingBox()).height;
          await summary.focus();await page.keyboard.press('Enter');
          assert.equal(await details.evaluate(node=>node.open),true);
          const bounds=await list.evaluate(node=>({height:node.clientHeight,scroll:node.scrollHeight,max:parseFloat(getComputedStyle(node).maxHeight)}));
          assert.ok(bounds.height<=bounds.max+1 && bounds.scroll>bounds.height,'expanded printer list scrolls within its height limit');
          assert.ok((await card.boundingBox()).height<=closedHeight+bounds.max+16,'expansion has bounded height');
          await list.focus();await page.keyboard.press('End');
          // End animates on Linux Chromium. Let it finish before establishing
          // the reading position used by the live update.
          await page.waitForFunction(()=>{
            const node=document.querySelector('[data-queue-job="compact-job"] .queue-compatibility-list');
            return node && Math.abs(node.scrollTop+node.clientHeight-node.scrollHeight)<=1;
          });
          await list.evaluate(node=>node.scrollTo({top:100,behavior:'instant'}));
          assert.equal(await list.evaluate(node=>node.scrollTop),100,'reading position is established before refresh');
          await update(payload);
          assert.equal(await details.evaluate(node=>node.open),true,'live updates preserve expansion');
          // Browser scroll anchoring can round fractional layout by one pixel.
          const readingPosition=await list.evaluate(node=>node.scrollTop);
          assert.ok(Math.abs(readingPosition-100)<=1,
            `${fallback?'fallback':'Preact'} ${theme} ${width}px: live updates preserve scroll (actual ${readingPosition})`);
          assert.equal(await list.evaluate(node=>node===document.activeElement),true,'live updates preserve keyboard focus');
          await summary.focus();await page.keyboard.press('Enter');
          assert.equal(await details.evaluate(node=>node.open),false);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal page overflow');
        }
      }
      await update({...payload,queue:{...payload.queue,jobs:[{...job,compatibility:{incompatible:job.compatibility.incompatible}}]}});
      assert.equal(await card.locator('.queue-compatibility').count(),0,'all-incompatible farm has no printer list');
      assert.match(await card.innerText(),/No ready compatible printer/);
      await update({...payload,queue:{...payload.queue,jobs:[{...job,assignmentMode:'fixed'}]}});
      assert.equal(await card.locator('.queue-compatibility').count(),0,'fixed jobs have no automatic compatibility list');
      assert.deepEqual(errors,[]);
    } finally {await context.close();}
  }
}

async function queueClickSmoke(browser,url) {
  console.log('Chromium: Preact queue clearance uses a real delegated click and only one POST');
  const context=await browser.newContext({viewport:{width:1365,height:900}});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',(e)=>errors.push(e.message));
  page.on('dialog',(d)=>d.accept());
  let submissions=0;
  const queue={jobs:[],productionBatches:[],bedClearance:[{
    printerId:'browser-1',printerName:'Test printer',fileName:'part.gcode',
    jobStatus:'completed',finishedAt:'2026-10-16T10:00:00Z'
  }]};
  await context.route('**/api/fleet',(route)=>route.fulfill({
    status:200,contentType:'application/json',
    body:JSON.stringify({printers:[],version:controllerVersion,queue})
  }));
  // Suppress real server telemetry in this isolated browser context so the
  // synthetic pending-clearance fixture is not replaced by the empty fleet.
  await context.route('**/api/events',(route)=>route.fulfill({
    status:200,headers:{'content-type':'text/event-stream'},
    body:': isolated fixture\n\n'
  }));
  await context.route('**/api/queue/bed-clearance/browser-1',(route)=>{
    submissions++;
    return route.fulfill({status:200,contentType:'application/json',
      body:JSON.stringify({queue:{jobs:[],productionBatches:[],bedClearance:[]}})});
  });
  try {
    await page.goto(url+'/queue',{waitUntil:'load'});
    await preactReady(page);
    const button=page.locator('#queueActiveList [data-bed-cleared="browser-1"]');
    await button.waitFor({state:'visible',timeout:12000});
    await page.evaluate(()=>{
      const state=window.__PFC_QUEUE_UI_STATE__;
      window.dispatchEvent(new CustomEvent('pfc:queue-ui-state',{
        detail:{...state,summary:'Live queue updated'}
      }));
    });
    await page.waitForFunction(()=>document.querySelector('#queueSummary')?.textContent?.includes('Live queue updated'));
    await button.click();
    await page.waitForFunction(()=>!document.querySelector('#queueActiveList [data-bed-cleared="browser-1"]'),null,{timeout:12000});
    assert.equal(submissions,1,'one click should submit one clearance request');
    assert.deepEqual(errors,[],'queue browser page must not throw');
  } finally { await context.close(); }
}

// Compare the actual control edges (not just the outer table cells) with
// the shared Toolhead table headings. A generic dialog "form {padding:22px}"
// previously indented every Preact form independently of the grid.
async function checkToolheadFieldAlignment(page, name, {filamentMode, nozzleMode=null, headingRequired=true}) {
  const measured=await page.evaluate(({filamentMode,nozzleMode})=>{
    const panel=document.querySelector('#printerDialog #detailTabToolheads .material-panel');
    const headings=[...(panel?.querySelector('.material-table-head')?.children||[])];
    const row=panel?.querySelector('.material-tool-row') || panel?.querySelector('.material-tool');
    const filament=row?.querySelector(`[data-preact-toolhead-editor="${filamentMode}"]`);
    const nozzle=nozzleMode?row?.querySelector(`[data-preact-toolhead-editor="${nozzleMode}"]`):null;
    const x=(element)=>element?.getBoundingClientRect().left ?? null;
    const formPadding=(element)=>element?getComputedStyle(element).paddingLeft:null;
    return {
      headers:headings.map(x),
      materialField:x(filament?.querySelector('[data-toolhead-material]')),
      colourField:x(filament?.querySelector('.color-family-dropdown')),
      nozzleField:x(nozzle?.querySelector('[data-toolhead-nozzle]')),
      filamentFormPadding:formPadding(filament),
      nozzleFormPadding:formPadding(nozzle),
      materialCell:x(row?.querySelector('.material-tool-configuration')),
      nozzleCell:x(row?.querySelector('.material-tool-nozzle')),
    };
  },{filamentMode,nozzleMode});
  if (headingRequired) assert.ok(measured.headers.length>=3,
    name+' must show the shared Toolhead, Live information and Filament configuration headings');
  if (nozzleMode) assert.equal(measured.headers.length,4,
    name+' must show Nozzle as the fourth heading');
  if (measured.headers.length>=3) {
    assert.ok(measured.materialField!==null
      &&Math.abs(measured.materialField-measured.headers[2])<=3,
      name+' filament-type field must start at the Filament configuration column edge: '+JSON.stringify(measured));
    // Colour is the second field of a single Filament configuration column,
    // so its x-coordinate is one field width + shared gap after the first.
    assert.ok(measured.colourField!==null
      &&measured.colourField>measured.materialField
      &&measured.colourField-measured.materialField<=180,
      name+' colour field must stay within the Filament configuration group: '+JSON.stringify(measured));
    if(nozzleMode) {
      assert.ok(measured.colourField<measured.headers[3],
        name+' colour must not overlap the Nozzle column: '+JSON.stringify(measured));
      assert.ok(measured.nozzleField!==null&&Math.abs(measured.nozzleField-measured.headers[3])<=3,
        name+' nozzle selector must begin under Nozzle heading: '+JSON.stringify(measured));
    }
  }
  assert.equal(measured.filamentFormPadding,'0px',name+' filament editor needs no dialogue-form indentation');
  if(nozzleMode) assert.equal(measured.nozzleFormPadding,'0px',
    name+' nozzle editor needs no dialogue-form indentation');
  return measured;
}

// Guidance under the nozzle Assign action should begin at the same
// vertical offset as guidance under Set filament. The generic nozzle
// wrapper otherwise overrides the shared .field-help margin by 13px.
// All four-column Toolheads tables keep the two actions on the same row,
// irrespective of the generic designation control's legacy label margins.
async function checkToolheadButtonAlignment(page,name,{filamentMode,nozzleMode}) {
  const geometry=await page.evaluate(({filamentMode,nozzleMode})=>{
    const row=document.querySelector('#printerDialog #detailTabToolheads .material-tool-row');
    const measure=(mode)=>{
      const form=row?.querySelector(`[data-preact-toolhead-editor="${mode}"]`);
      const button=form?.querySelector('[data-toolhead-save]');
      const select=form?.querySelector('select');
      const label=form?.querySelector('label');
      const pair=form?.querySelector('.toolhead-dropdown-pair');
      const rect=(e)=>e?.getBoundingClientRect().toJSON()??null;
      return {
        form:rect(form),pair:rect(pair),label:rect(label),
        colorLabel:rect(form?.querySelector('.toolhead-dropdown-pair > label:nth-child(2)')),
        colorBox:rect(form?.querySelector('.color-family-dropdown')),
        colorSummary:rect(form?.querySelector('.color-family-dropdown summary')),
        select:rect(select),action:rect(button),
        top:button?.getBoundingClientRect().top??null,
        bottom:button?.getBoundingClientRect().bottom??null,
        fieldBottom:select?.getBoundingClientRect().bottom??null,
        labelMargin:label?getComputedStyle(label).marginBottom:null,
        labelFont:label?getComputedStyle(label).fontSize:null,
        fieldMargin:select?getComputedStyle(select).marginTop:null
      };
    };
    return {filament:measure(filamentMode),nozzle:measure(nozzleMode)};
  },{filamentMode,nozzleMode});
  const {filament,nozzle}=geometry;
  for(const [kind,action] of Object.entries(geometry)) {
    assert.ok(action.top!==null&&action.bottom!==null,
      name+' must show '+kind+' button: '+JSON.stringify(geometry));
  }
  assert.ok(Math.abs(filament.top-nozzle.top)<=2
    &&Math.abs(filament.bottom-nozzle.bottom)<=2,
    name+' Set filament and Assign buttons must be vertically aligned: '+JSON.stringify(geometry));
  assert.ok(Math.abs(filament.fieldBottom-nozzle.fieldBottom)<=2,
    name+' material and nozzle dropdowns must have aligned bottoms: '+JSON.stringify(geometry));
  return geometry;
}

async function checkToolheadHelpAlignment(page,name,{filamentMode,nozzleMode}) {
  const measurement=await page.evaluate(({filamentMode,nozzleMode})=>{
    const row=document.querySelector('#printerDialog #detailTabToolheads .material-tool-row');
    const metrics=(mode)=>{
      const form=row?.querySelector(`[data-preact-toolhead-editor="${mode}"]`);
      const action=form?.querySelector('[data-toolhead-save]');
      const help=form?.querySelector(':scope > .field-help');
      return {
        buttonBottom:action?.getBoundingClientRect().bottom??null,
        helpTop:help?.getBoundingClientRect().top??null,
        helpMargin:help?getComputedStyle(help).marginTop:null
      };
    };
    return {filament:metrics(filamentMode),nozzle:metrics(nozzleMode)};
  },{filamentMode,nozzleMode});
  const {filament,nozzle}=measurement;
  for (const [kind,part] of Object.entries(measurement)) {
    assert.ok(part.buttonBottom!==null&&part.helpTop!==null,
      name+' '+kind+' button and helper must be visible: '+JSON.stringify(measurement));
    assert.equal(part.helpMargin,'-5px',
      name+' '+kind+' helper must have the same top margin');
  }
  const filamentGap=filament.helpTop-filament.buttonBottom;
  const nozzleGap=nozzle.helpTop-nozzle.buttonBottom;
  assert.ok(Math.abs(filamentGap-nozzleGap)<=2,
    name+' guidance must start at the same offset beneath each button: '+JSON.stringify(measurement));
  assert.ok(Math.abs(filament.helpTop-nozzle.helpTop)<=2,
    name+' filament/nozzle help text must have aligned top edges: '+JSON.stringify(measurement));
}

async function bambuA1Smoke(browser,url) {
  const context=await browser.newContext({viewport:{width:1365,height:900}});
  context.setDefaultTimeout(20000);
  const page=await context.newPage();
  const jsonPost=async(endpoint,body)=>{
    const response=await fetch(url+endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    const payload=await response.json();assert.ok(response.ok,JSON.stringify(payload));return payload;
  };
  const removeTestPrinter=async id=>{
    const response=await fetch(url+'/api/printers/'+id,{method:'DELETE'});assert.equal(response.status,200);
  };
  try{
    await jsonPost('/api/emulator/status',{enabled:true});
    await page.goto(url+'/');await preactReady(page);
    const a1=await jsonPost('/api/emulator/printers',{
      profileId:'bambu-a1',name:'Virtual A1 AMS Lite regression',
      ports:{mqttPort:0,ftpsPort:0,cameraPort:0}
    });
    const configured=await fetch(url+'/api/emulator/printers/'+a1.printer.id,{
      method:'PATCH',headers:{'content-type':'application/json'},
      body:JSON.stringify({amsSlots:[{unitIndex:0,slotIndex:1,rfid:true},{unitIndex:0,slotIndex:2,present:false}]})
    });
    assert.equal(configured.status,200);
    const a1Registered=await jsonPost('/api/printers',a1.printer.controllerSettings);
    const a1Id=a1Registered.printer.id;
    await page.waitForFunction(id=>document.querySelector('[data-printer-card="'+id+'"] [data-open]'),a1Id,{timeout:25000});
    await page.locator('[data-printer-card="'+a1Id+'"] [data-open]').click();
    await page.locator('#printerDialog [data-detail-tab="toolheads"]').click();
    const manual=page.locator('[data-preact-toolhead-editor="bambu-ams-filament"][data-tool-index="0"]');
    await manual.waitFor({state:'visible',timeout:15000});
    assert.equal(await page.locator('#printerDialog [data-detail-tab]').count(),6);
    assert.equal(await page.locator('[data-preact-toolhead-editor="bambu-ams-filament"]').count(),4);
    assert.equal(await page.locator('[data-preact-toolhead-editor="bambu-filament"]').count(),1);
    for(const slot of [1,2])assert.equal(await page.locator('[data-preact-toolhead-editor="bambu-ams-filament"][data-tool-index="'+slot+'"] [data-toolhead-save]').isDisabled(),true);
    await manual.locator('[data-toolhead-material]').selectOption('PETG');
    await manual.locator('summary').click();
    await manual.locator('[data-toolhead-color-option]').filter({hasText:/^Green$/}).click();
    const saved=page.waitForResponse(r=>r.url().includes('/filament-config')&&r.request().method()==='POST');
    await manual.locator('[data-toolhead-save]').click();
    assert.equal((await saved).status(),200,'A1 AMS edit is sent through the production controller API');
    await page.waitForFunction(()=>document.querySelector('[data-preact-toolhead-editor="bambu-ams-filament"][data-tool-index="0"]')?.textContent.includes('updated and verified'));
    for(const theme of ['dark','light']){
      await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
      for(const width of [1365,390]){
        await page.setViewportSize({width,height:900});
        assert.equal(await manual.locator('[data-toolhead-save]').isVisible(),true);
        if(process.env.PFC_VISUAL_CAPTURE_DIR){
          await fs.mkdir(process.env.PFC_VISUAL_CAPTURE_DIR,{recursive:true});
          await page.screenshot({path:path.join(process.env.PFC_VISUAL_CAPTURE_DIR,'a1-'+theme+'-'+width+'.png'),fullPage:true});
        }
      }
    }
    await page.setViewportSize({width:1365,height:900});
    await page.locator('#printerDialog [data-detail-tab="camera"]').click();
    await page.waitForFunction(()=>document.querySelector('#detailTabCamera img.detail-camera')?.naturalWidth>0,null,{timeout:15000});
    await page.locator('#printerDialog [data-detail-close]').click();
    const fallback=await context.newPage();
    try{
      await fallback.route('**/dashboard-preact.js',route=>route.abort());
      await fallback.goto(url+'/');
      await fallback.locator('[data-printer-card="'+a1Id+'"] [data-open]').click();
      await fallback.locator('#printerDialog [data-detail-tab="toolheads"]').click();
      await fallback.locator('[data-bambu-ams-save]').first().waitFor({state:'visible'});
      assert.equal(await fallback.locator('[data-bambu-ams-save]').count(),4);
      assert.equal(await fallback.locator('[data-bambu-external-save]').count(),1);
      assert.equal(await fallback.locator('#printerDialog [data-detail-tab]').count(),6);
    }finally{await fallback.close();}
    await removeTestPrinter(a1Id);
    console.log('Chromium: A1 six tabs, AMS Lite/manual/RFID/empty editors, real save, camera, themes/mobile and fallback PASS');
  } finally {await context.close();}
}

async function simulatorSseSmoke(browser,url) {
  console.log('Chromium: real controller SSE with protocol-backed simulated printer');
  const jsonPost=async (endpoint,body)=>{
    const response=await fetch(url+endpoint,{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)
    });
    const payload=await response.json();
    assert.ok(response.ok,endpoint+' failed ('+response.status+'): '+JSON.stringify(payload));
    return payload;
  };
  const context=await browser.newContext({viewport:{width:1365,height:900}});
  const page=await context.newPage();
  const failures=[];
  page.on('pageerror',(error)=>failures.push(error.message));
  await page.addInitScript(()=>{
    window.__PFC_SSE_TEST__={connections:0,events:[],errors:0};
    const NativeEventSource=window.EventSource;
    window.EventSource=class extends NativeEventSource {
      constructor(url,options){
        super(url,options);
        if (String(url).includes('/api/events')) {
          window.__PFC_SSE_TEST__.connections++;
          this.addEventListener('fleet',(event)=>{
            try {
              const payload=JSON.parse(event.data);
              window.__PFC_SSE_TEST__.events.push({
                printers:(payload.printers||[]).map((printer)=>({
                  id:printer.id,online:printer.online,
                  status:printer.status?.status||null,
                  fileName:printer.status?.fileName||null
                }))
              });
              if(window.__PFC_SSE_TEST__.events.length>60)window.__PFC_SSE_TEST__.events.shift();
            } catch(e) {window.__PFC_SSE_TEST__.errors++;}
          });
        }
      }
    };
  });
  try {
    const status=await jsonPost('/api/emulator/status',{enabled:true});
    assert.equal(status.running,true,'integrated simulator starts within the isolated controller');
    const created=await jsonPost('/api/emulator/printers',{
      profileId:'snapmaker-u1',name:'SSE simulator U1',
      ports:{httpPort:0}
    });
    assert.ok(created.printer?.controllerSettings,'simulator provides adapter registration details');

    // Load the actual dashboard through the server. This page is NOT served
    // mocked /api/fleet or /api/events responses; both connect to the running
    // controller's fleet service and true EventSource transport.
    await page.goto(url+'/',{waitUntil:'load'});
    await preactReady(page);
    await page.waitForFunction(()=>window.__PFC_SSE_TEST__?.connections>=1
      && window.__PFC_SSE_TEST__?.events?.length>=1,null,{timeout:12000});
    const registration=await jsonPost('/api/printers',created.printer.controllerSettings);
    const printerId=registration.printer?.id;
    assert.ok(printerId,'virtual printer must be registered with the real controller');
    await page.waitForFunction((id)=>
      document.querySelector('[data-printer-card="'+id+'"] [data-name]')?.textContent==='SSE simulator U1'
      && window.__PFC_SSE_TEST__.events.some((e)=>e.printers.some((p)=>p.id===id&&p.online===true))
    ,printerId,{timeout:25000});

    const count=await page.locator('[data-printer-card="'+printerId+'"]').count();
    assert.equal(count,1,'only one registered printer card rendered');

    // Exercise the real printer-details UI and controller name API against the
    // isolated simulated printer. No physical printer receives this request.
    console.log('Chromium: interactive Preact printer details controller-name editor');
    await page.locator('[data-printer-card="'+printerId+'"] [data-open]').click();
    await page.locator('[data-preact-toolhead-editor="u1-filament"]').first().waitFor({state:'visible',timeout:15000});
    assert.equal(await page.locator('[data-preact-toolhead-editor="u1-filament"]').count(),4,
      'every U1 toolhead has a Preact-controlled filament configuration form');
    assert.equal(await page.locator('[data-preact-toolhead-editor="u1-filament"] [data-toolhead-save]').count(),4,
      'each U1 tool has its own save button and pending state');
    await checkToolheadFieldAlignment(page,'Snapmaker U1',{
      filamentMode:'u1-filament',nozzleMode:null,headingRequired:true
    });
    await page.locator('#printerDialog[open] [data-detail-tab="management"]').click();
    const renameField=page.locator('#printerDialog [data-preact-printer-name-editor] [data-printer-name]');
    await renameField.waitFor({state:'visible',timeout:15000});
    assert.equal(await renameField.inputValue(),'SSE simulator U1');
    assert.ok(await page.locator('#printerDialog [data-rename]').isDisabled(),
      'unchanged name is not submitted');
    await renameField.fill('Unsaved U1 name');
    await page.evaluate(()=>{
      const state=window.__PFC_PRINTER_DETAIL_STATE__;
      window.dispatchEvent(new CustomEvent('pfc:printer-detail-state',{
        detail:{...state,health:'Synthetic ongoing telemetry refresh'}
      }));
    });
    assert.equal(await renameField.inputValue(),'Unsaved U1 name',
      'telemetry publication must preserve an unsaved controller name');
    await page.locator('#printerDialog [data-printer-name-reset]').click();
    assert.equal(await renameField.inputValue(),'SSE simulator U1','reset restores the controller name');

    await page.route('**/api/printers/*/name',async (route)=>{
      await route.fulfill({status:409,contentType:'application/json',
        body:JSON.stringify({error:'Simulated name conflict'})});
    });
    await renameField.fill('Conflict U1');
    await page.locator('#printerDialog [data-rename]').click();
    await page.locator('#printerDialog [data-printer-name-error]').getByText('Simulated name conflict').waitFor();
    assert.equal(await renameField.inputValue(),'Conflict U1',
      'failed rename retains the unsaved name for correction');
    await page.unroute('**/api/printers/*/name');

    let renameRequests=0;
    page.on('request',(request)=>{
      if(request.method()==='PUT'&&request.url().endsWith('/api/printers/'+encodeURIComponent(printerId)+'/name'))
        renameRequests++;
    });
    await renameField.fill('Preact renamed U1');
    await page.locator('#printerDialog [data-rename]').click();
    await page.waitForFunction(()=>
      document.querySelector('#printerDialog [data-detail-name]')?.textContent==='Preact renamed U1'
      && document.querySelector('#printerDialog [data-rename-status]')?.textContent?.includes('Controller name changed')
    ,null,{timeout:15000});
    assert.equal(await renameField.inputValue(),'Preact renamed U1');
    assert.equal(renameRequests,1,'one save must issue exactly one controller rename request');
    await page.locator('#printerDialog [data-detail-close]').click();
    await page.locator('#printerDialog').waitFor({state:'hidden'});

    const started=await jsonPost('/api/emulator/printers/'+encodeURIComponent(created.printer.id)+'/actions',{
      action:'start',fileName:'calibration-cube.gcode'
    });
    assert.equal(started.printer?.status,'printing','virtual device entered printing state');

    await page.waitForFunction((id)=>{
      const events=window.__PFC_SSE_TEST__?.events||[];
      const received=events.some((e)=>e.printers.some((p)=>p.id===id&&p.status==='printing'));
      const card=document.querySelector('[data-printer-card="'+id+'"]');
      return received && card && card.querySelector('[data-job-name]')?.textContent?.includes('calibration-cube.gcode');
    },printerId,{timeout:30000});
    assert.equal(await page.locator('[data-printer-card="'+printerId+'"]').count(),1,
      'same Preact card updates in place after true protocol polling and SSE');
    const diagnostic=await page.evaluate(()=>({
      connections:window.__PFC_SSE_TEST__.connections,
      events:window.__PFC_SSE_TEST__.events.length,
      errors:window.__PFC_SSE_TEST__.errors
    }));
    assert.ok(diagnostic.events>=2,'SSE must publish both connection and simulator state changes');
    assert.equal(diagnostic.errors,0,'no invalid controller SSE payloads');
    assert.deepEqual(failures,[],'real simulator SSE browser errors');
    console.log('Chromium: simulator protocol -> fleet poll -> real SSE -> Preact card PASS');
    console.log('Chromium: Preact toolhead controller designations via simulated AD5M Pro');
    const ad5m=await jsonPost('/api/emulator/printers',{
      profileId:'flashforge-ad5m-pro',name:'Controller metadata test AD5M',
      ports:{httpPort:0,tcpPort:0,cameraPort:0}
    });
    assert.ok(ad5m.printer?.controllerSettings,'AD5M emulator registration details');
    const ad5mRegistered=await jsonPost('/api/printers',ad5m.printer.controllerSettings);
    const ad5mId=ad5mRegistered.printer?.id;
    assert.ok(ad5mId,'AD5M emulator is registered with the isolated controller');
    await page.waitForFunction((id)=>
      Boolean(document.querySelector('[data-printer-card="'+id+'"] [data-open]'))
    ,ad5mId,{timeout:30000});
    await page.locator('[data-printer-card="'+ad5mId+'"] [data-open]').click();
    const materialEditor=page.locator('[data-preact-toolhead-editor="controller-filament"]');
    const nozzleEditor=page.locator('[data-preact-toolhead-editor="controller-nozzle"]');
    await materialEditor.waitFor({state:'visible',timeout:15000});
    await nozzleEditor.waitFor({state:'visible'});

    // Phase 4: the printer dialog uses theme tokens, identifies the actual
    // model and maintains a single-row, keyboard-accessible tab rail on mobile.
    // These checks run against the real Preact component and AD5M simulator.
    const detailDesktop=await page.evaluate(()=>{
      const dialog=document.querySelector('#printerDialog');
      const tabs=[...dialog.querySelectorAll('[data-detail-tab]')];
      const panels=[...dialog.querySelectorAll('[data-detail-panel]')];
      const heading=dialog.querySelector('[data-detail-name]');
      const context=dialog.querySelector('.printer-detail-context');
      return {
        heading:heading?.textContent,
        model:context?.querySelector('.printer-detail-model')?.textContent,
        host:context?.querySelector('.printer-detail-host')?.textContent,
        thumbnail:dialog.querySelector('.printer-detail-thumbnail img')?.getAttribute('src'),
        headerFacts:[...dialog.querySelectorAll('.printer-detail-fact')].map(node=>({
          kind:node.dataset.detailFact,
          value:node.querySelector('.printer-detail-fact-value')?.textContent?.trim(),
          hasIcon:(getComputedStyle(node,'::before').maskImage||'').includes('data:image/svg+xml')
        })),
        tabs:tabs.map((tab)=>({
          name:tab.dataset.detailTab,
          panel:tab.getAttribute('aria-controls'),
          labelled:document.getElementById(tab.getAttribute('aria-controls'))
            ?.getAttribute('aria-labelledby')===tab.id,
          hasOutlineIcon:(getComputedStyle(tab,'::before').maskImage||'').includes('data:image/svg+xml'),
          label:tab.textContent.trim(),
          fullLabel:tab.getAttribute('aria-label')
        })),
        navigationBackground:getComputedStyle(dialog.querySelector('.printer-detail-tabs')).backgroundColor,
        activeTabStyle:(()=>{
          const active=tabs.find(tab=>tab.getAttribute('aria-selected')==='true');
          const style=getComputedStyle(active);
          return {
            underline:style.borderBottomWidth,
            underlineColor:style.borderBottomColor,
            labelColor:style.color,
            background:style.backgroundColor
          };
        })(),
        panels:panels.length,
        shellBackground:getComputedStyle(dialog).backgroundColor,
        token:getComputedStyle(document.documentElement).getPropertyValue('--ds-page').trim()
      };
    });
    assert.ok(detailDesktop.heading?.length&&detailDesktop.model?.length&&detailDesktop.host?.length,
      'Printer Details hero must show name, model and connection');
    assert.ok(detailDesktop.thumbnail?.startsWith('/assets/printers/'),
      'real printer header must show its local model image, not a remote asset');
    assert.deepEqual(detailDesktop.headerFacts.map(f=>f.kind),
      ['model','connection','host','uptime','firmware','health'],
      'printer identity shows the six available mockup-style metadata fields');
    assert.ok(detailDesktop.headerFacts.every(f=>f.hasIcon),
      'all header metadata rows have monochrome outline icons');
    assert.ok(detailDesktop.headerFacts.every(f=>f.value?.length),
      'missing firmware/uptime should show honest unavailable values');
    assert.equal(detailDesktop.tabs.length,6,'all six detail tabs remain available');
    assert.equal(detailDesktop.panels,6,'all detail panels remain available');
    assert.ok(detailDesktop.tabs.every((tab)=>tab.labelled),
      'ARIA tab and panel IDs must correspond');
    assert.ok(detailDesktop.tabs.every((tab)=>tab.hasOutlineIcon),
      'all six minimal navigation tabs must display their monochrome outline icons');
    assert.equal(detailDesktop.tabs.find(tab=>tab.name==='temperature')?.label,'Temperature');
    assert.equal(detailDesktop.tabs.find(tab=>tab.name==='management')?.label,'Management');
    assert.equal(detailDesktop.tabs.find(tab=>tab.name==='temperature')?.fullLabel,'Temperature, Preheat & Fans');
    assert.equal(detailDesktop.tabs.find(tab=>tab.name==='management')?.fullLabel,'Maintenance & Management');
    assert.ok(parseFloat(detailDesktop.activeTabStyle.underline)>=2,
      'selected Printer Details tab must have a visible bottom underline');
    assert.equal(detailDesktop.activeTabStyle.underlineColor,detailDesktop.activeTabStyle.labelColor,
      'selected tab icon, text and underline should share the brand colour');
    assert.equal(detailDesktop.activeTabStyle.background,'rgba(0, 0, 0, 0)',
      'selected tab should not use filled segmented-button styling');
    assert.equal(detailDesktop.navigationBackground,'rgba(0, 0, 0, 0)',
      'tab rail should remain a minimal transparent navigation strip');
    assert.ok(detailDesktop.token,'dialog must load the shared design tokens');

    const detailCaptureDir=process.env.PFC_VISUAL_CAPTURE_DIR
      ? path.resolve(process.env.PFC_VISUAL_CAPTURE_DIR) : null;
    if(detailCaptureDir){
      await fs.mkdir(detailCaptureDir,{recursive:true});
      await page.screenshot({path:path.join(detailCaptureDir,'printer-details-phase4-dark-desktop.png')});
    }
    const initialTheme=await page.evaluate(()=>document.documentElement.dataset.theme||'dark');
    await page.evaluate(()=>{document.documentElement.dataset.theme='light';});
    const lightSurface=await page.evaluate(()=>getComputedStyle(
      document.querySelector('#printerDialog .printer-detail-tab-panel > .panel')).backgroundColor);
    assert.ok(lightSurface&&lightSurface!=='rgba(0, 0, 0, 0)',
      'light theme must colour the detail panel surface');
    if(detailCaptureDir){
      await page.screenshot({path:path.join(detailCaptureDir,'printer-details-phase4-light-desktop.png')});
    }
    await page.setViewportSize({width:390,height:844});
    const mobileTabs=await page.evaluate(()=>{
      const nav=document.querySelector('#printerDialog .printer-detail-tabs');
      const buttons=[...nav.querySelectorAll('[data-detail-tab]')];
      return {
        scrollWidth:nav.scrollWidth,clientWidth:nav.clientWidth,
        rows:Math.max(...buttons.map((button)=>button.getBoundingClientRect().top))
          -Math.min(...buttons.map((button)=>button.getBoundingClientRect().top)),
        closeWidth:document.querySelector('#printerDialog [data-detail-close]')
          ?.getBoundingClientRect().width,
        selected:buttons.filter((button)=>button.getAttribute('aria-selected')==='true').length
      };
    });
    assert.ok(mobileTabs.scrollWidth>mobileTabs.clientWidth,
      'mobile detail tab rail should scroll horizontally instead of stacking six rows');
    assert.ok(mobileTabs.rows<=2,'all mobile tabs should occupy one row');
    assert.ok(mobileTabs.closeWidth>=42,'mobile close target should be accessible');
    assert.equal(mobileTabs.selected,1,'one detail tab remains selected');
    await page.locator('#printerDialog [data-detail-tab="toolheads"]').focus();
    await page.keyboard.press('End');
    await page.waitForFunction(()=>
      document.querySelector('#printerDialog [data-detail-tab="management"]')
        ?.getAttribute('aria-selected')==='true');
    await page.keyboard.press('Home');
    await page.waitForFunction(()=>
      document.querySelector('#printerDialog [data-detail-tab="toolheads"]')
        ?.getAttribute('aria-selected')==='true');
    if(detailCaptureDir){
      await page.screenshot({path:path.join(detailCaptureDir,'printer-details-phase4-light-mobile.png')});
    }
    await page.setViewportSize({width:1365,height:900});
    await page.evaluate((theme)=>{document.documentElement.dataset.theme=theme;},initialTheme);
    await materialEditor.waitFor({state:'visible'});
    console.log('Chromium: Phase 4 Printer Details desktop/mobile and keyboard PASS');

    await checkToolheadFieldAlignment(page,'Flashforge AD5M Pro',{
      filamentMode:'controller-filament',nozzleMode:'controller-nozzle'
    });
    await checkToolheadButtonAlignment(page,'Flashforge AD5M Pro',{
      filamentMode:'controller-filament',nozzleMode:'controller-nozzle'
    });
    // AD5M/AD5M Pro have a single T0 row, not a card with the designation
    // panels positioned underneath. Both forms must stay in that same row,
    // sharing column alignment with the U1-style toolhead tables.
    const ad5mLayout=await page.evaluate(() => {
      const panel=document.querySelector('#printerDialog #detailTabToolheads .material-panel');
      const head=panel?.querySelector('.material-table-head');
      const row=panel?.querySelector('.material-tool-row[data-material-tool="0"]');
      const material=row?.querySelector('.material-tool-configuration [data-preact-toolhead-control="controller-filament"]');
      const nozzle=row?.querySelector('.material-tool-nozzle [data-preact-toolhead-control="controller-nozzle"]');
      const rect=(element)=>element?.getBoundingClientRect().toJSON();
      return {
        panelWide:panel?.classList.contains('material-panel-wide'),
        table:panel?.querySelector('.material-grid')?.classList.contains('multi-tool-table'),
        headingLabels:[...(head?.children||[])].map((node)=>node.textContent.trim()),
        rowCount:panel?.querySelectorAll('.material-tool-row').length,
        cellCount:row?.children.length,
        material:!!material,nozzle:!!nozzle,
        materialBorder:material?getComputedStyle(material).borderTopWidth:null,
        materialMargin:material?getComputedStyle(material).marginTop:null,
        materialPadding:material?getComputedStyle(material).paddingTop:null,
        identity:rect(row?.querySelector('.material-tool-identity')),
        information:rect(row?.querySelector('.material-tool-information')),
        configuration:rect(row?.querySelector('.material-tool-configuration')),
        nozzleCell:rect(row?.querySelector('.material-tool-nozzle'))
      };
    });
    assert.equal(ad5mLayout.panelWide,true,'AD5M uses full-width toolhead panel');
    assert.equal(ad5mLayout.table,true,'AD5M uses shared U1-style toolhead table');
    assert.deepEqual(ad5mLayout.headingLabels,
      ['Toolhead','Live information','Filament configuration','Nozzle'],
      'AD5M table uses same four headings as multi-toolhead variants');
    assert.equal(ad5mLayout.rowCount,1,'AD5M displays exactly one T0 row');
    assert.equal(ad5mLayout.cellCount,4,'T0 row contains identity, live info, filament and nozzle cells');
    assert.ok(ad5mLayout.material&&ad5mLayout.nozzle,
      'filament and nozzle Preact editors are inside T0 rather than separate below the table');
    assert.equal(ad5mLayout.materialBorder,'0px',
      'the in-row filament designation must not draw a stray horizontal divider');
    assert.equal(ad5mLayout.materialMargin,'0px',
      'in-row filament designation must align with adjacent toolhead fields');
    assert.equal(ad5mLayout.materialPadding,'0px',
      'in-row filament designation does not need legacy section spacing');
    const positions=[ad5mLayout.identity,ad5mLayout.information,
      ad5mLayout.configuration,ad5mLayout.nozzleCell];
    assert.ok(positions.every((box)=>box&&Math.abs(box.top-positions[0].top)<3),
      'toolhead number, live material, filament controls and nozzle share one visual row');
    assert.ok(positions.every((box,i)=>i===0||box.left>=positions[i-1].right-3),
      'toolhead controls must not overlap adjacent columns');

    const materialSelect=materialEditor.locator('[data-toolhead-material]');
    await materialSelect.selectOption('PETG');
    const colourTrigger=materialEditor.locator('.color-family-dropdown summary');
    const colourMenu=materialEditor.locator('.color-family-menu');
    const printerDialog=page.locator('#printerDialog');
    await printerDialog.evaluate(dialog=>{dialog.style.maxHeight='500px';});
    await colourTrigger.scrollIntoViewIfNeeded();
    const dialogScrollHeight=await printerDialog.evaluate(dialog=>dialog.scrollHeight);
    await colourTrigger.click();
    await materialEditor.locator('.color-family-menu:popover-open').waitFor();
    const dialogBounds=await printerDialog.boundingBox();
    const menuBounds=await colourMenu.boundingBox();
    assert.ok(menuBounds.y<dialogBounds.y || menuBounds.y+menuBounds.height>dialogBounds.y+dialogBounds.height,
      'filament colours can extend past the modal edge');
    assert.equal(await printerDialog.evaluate(dialog=>dialog.scrollHeight),dialogScrollHeight);
    await page.keyboard.press('Escape');
    await materialEditor.locator('.color-family-dropdown:not([open])').waitFor();
    assert.ok(await printerDialog.isVisible(), 'Escape only dismisses the colour popup');
    await colourTrigger.click();
    await materialEditor.locator('[data-toolhead-color-option="blue"]').click();
    await printerDialog.evaluate(dialog=>{dialog.style.removeProperty('max-height');});
    assert.ok(await materialEditor.locator('[data-toolhead-save]').isEnabled(),
      'changed filament type and colour can be submitted');
    await page.evaluate(()=>{
      const detail=window.__PFC_PRINTER_DETAIL_STATE__;
      window.dispatchEvent(new CustomEvent('pfc:printer-detail-state',{
        detail:{...detail,health:'Updated while editing',toolheadControls:detail.toolheadControls}
      }));
    });
    assert.equal(await materialSelect.inputValue(),'PETG',
      'toolhead filament selection survives telemetry publications');
    assert.ok((await materialEditor.locator('.color-family-selected').innerText()).includes('Blue'),
      'toolhead colour family is preserved as well');
    await page.route('**/api/printers/*/material-designation',(route)=>route.fulfill({
      status:409,contentType:'application/json',
      body:JSON.stringify({error:'Synthetic designation conflict'})
    }));
    await materialEditor.locator('[data-toolhead-save]').click();
    await materialEditor.locator('[data-toolhead-error]').getByText('Synthetic designation conflict').waitFor();
    assert.equal(await materialSelect.inputValue(),'PETG','failed submit keeps pending values');
    await page.unroute('**/api/printers/*/material-designation');
    await materialEditor.locator('[data-toolhead-save]').click();
    await materialEditor.getByText('Filament designation saved.').waitFor({timeout:12000});
    assert.ok(await materialEditor.locator('[data-toolhead-save]').isDisabled(),
      'success resets the dirty flag');
    const nozzleSelect=nozzleEditor.locator('[data-toolhead-nozzle]');
    await nozzleSelect.selectOption('0.6');
    await nozzleEditor.locator('[data-toolhead-save]').click();
    await nozzleEditor.getByText('Nozzle designation saved.').waitFor({timeout:12000});
    assert.equal(await nozzleSelect.inputValue(),'0.6');
    assert.ok(await nozzleEditor.locator('[data-toolhead-save]').isDisabled(),
      'success resets nozzle selection dirty state');
    await page.locator('#printerDialog [data-detail-close]').click();
    console.log('Chromium: simulated AD5M Preact toolhead designations PASS');

    // Regression for CORE One+ compact fields. Legacy Prusa wrappers are
    // two-column grids: the Preact form must span both tracks so material and
    // colour controls use the same 160px standard as the other printers.
    console.log('Chromium: Prusa CORE One+ toolhead filament field widths');
    const prusa=await jsonPost('/api/emulator/printers',{
      profileId:'prusa-core-one-plus',name:'Width regression CORE One+',
      ports:{httpPort:0}
    });
    assert.ok(prusa.printer?.controllerSettings,'Prusa simulator registration details');
    const prusaRegistered=await jsonPost('/api/printers',prusa.printer.controllerSettings);
    const prusaId=prusaRegistered.printer?.id;
    assert.ok(prusaId,'Prusa emulator registered with isolated controller');
    await page.waitForFunction((id)=>Boolean(
      document.querySelector('[data-printer-card="'+id+'"] [data-open]')
    ),prusaId,{timeout:30000});
    await page.locator('[data-printer-card="'+prusaId+'"] [data-open]').click();
    const prusaForm=page.locator('#printerDialog [data-preact-toolhead-editor="prusa-filament"]').first();
    await prusaForm.waitFor({state:'visible',timeout:15000});
    await page.locator('#printerDialog [data-preact-toolhead-editor="controller-nozzle"]')
      .waitFor({state:'visible',timeout:15000});
    await checkToolheadFieldAlignment(page,'Prusa CORE One+ Standard',{
      filamentMode:'prusa-filament',nozzleMode:'controller-nozzle'
    });
    await checkToolheadHelpAlignment(page,'Prusa CORE One+ Standard',{
      filamentMode:'prusa-filament',nozzleMode:'controller-nozzle'
    });
    const coreOneLayout=await page.evaluate(()=>{
      const panel=document.querySelector('#printerDialog #detailTabToolheads .material-panel');
      const row=panel?.querySelector('.material-tool-row[data-material-tool="0"]');
      return {
        table:panel?.querySelector('.material-grid')?.classList.contains('multi-tool-table'),
        rows:panel?.querySelectorAll('.material-tool-row').length,
        columns:row?.children.length,
        filament:!!row?.querySelector('.material-tool-configuration [data-preact-toolhead-control="prusa-filament"]'),
        nozzle:!!row?.querySelector('.material-tool-nozzle [data-preact-toolhead-control="controller-nozzle"]'),
        extraNozzle:panel?.querySelectorAll('[data-preact-toolhead-control="controller-nozzle"]').length
      };
    });
    assert.equal(coreOneLayout.table,true,'CORE One+ Standard uses the shared full-width table');
    assert.equal(coreOneLayout.rows,1,'CORE One+ Standard has a single T0 row');
    assert.equal(coreOneLayout.columns,4,'CORE One+ Standard displays four aligned columns');
    assert.ok(coreOneLayout.filament&&coreOneLayout.nozzle,
      'filament and nozzle selectors occupy the same T0 table row');
    assert.equal(coreOneLayout.extraNozzle,1,
      'the single-nozzle configuration is not duplicated below the table');
    const widths=await prusaForm.evaluate((form)=>{
      const bounds=(selector)=>form.querySelector(selector)?.getBoundingClientRect().width||0;
      return {
        type:bounds('[data-toolhead-material]'),
        color:bounds('.color-family-dropdown'),
        form:form.getBoundingClientRect().width,
        wrapper:form.parentElement?.getBoundingClientRect().width||0
      };
    });
    assert.ok(widths.form>=widths.type*2,
      'Prusa Preact editor spans full legacy wrapper width');
    for(const key of ['type','color']) {
      assert.ok(Math.abs(widths[key]-160)<=2,
        'CORE One+ '+key+' field width matches standard 160px control, got '+JSON.stringify(widths));
    }
    // Changing the CORE One+ installed system must rebuild the open dialog,
    // rather than forcing the operator to close/reopen it. Exercise all three
    // configurations using the isolated protocol-backed printer, including
    // the short interval where the new controller limits precede live polling.
    page.on('dialog',(dialog)=>dialog.accept());
    const switchCoreOneTools=async (count)=>{
      await page.locator('#printerDialog [data-tool-configuration-input]')
        .selectOption(String(count));
      await page.locator('#printerDialog [data-tool-configuration-save]').click();
      await page.waitForFunction((expected)=>{
        const dialog=document.querySelector('#printerDialog');
        const panel=dialog?.querySelector('#detailTabToolheads');
        const rows=panel?.querySelectorAll('.material-tool-row');
        const config=panel?.querySelector('[data-tool-configuration-input]');
        const filamentEditors=panel?.querySelectorAll('[data-preact-toolhead-editor="prusa-filament"]');
        const nozzleEditors=panel?.querySelectorAll('[data-preact-toolhead-editor="tool-nozzle"]');
        const singleNozzle=panel?.querySelectorAll('[data-preact-toolhead-editor="controller-nozzle"]');
        return dialog?.open && !panel?.hidden && rows?.length===expected
          && filamentEditors?.length===expected
          && nozzleEditors?.length===(expected===1?0:expected)
          && singleNozzle?.length===(expected===1?1:0)
          && Number(config?.value)===expected;
      },count,{timeout:15000});
      assert.ok(await page.locator('#printerDialog').evaluate((dialog)=>dialog.open),
        'CORE One+ details dialog stays open after configuring '+count+' tools');
      assert.equal(await page.locator('#printerDialog #detailTabToolheads .material-tool-row').count(),count,
        'the displayed INDX rows match the saved tool count immediately');
    };
    for(const count of [4,8,1]) {
      await switchCoreOneTools(count);
      await checkToolheadHelpAlignment(page,'Prusa CORE One+ '+count+' tools',{
        filamentMode:'prusa-filament',
        nozzleMode:count===1?'controller-nozzle':'tool-nozzle'
      });
    }
    console.log('Chromium: CORE One+ live INDX 1/4/8/1 configuration transitions PASS');
    await page.locator('#printerDialog [data-detail-close]').click();
    console.log('Chromium: CORE One+ filament dropdown width PASS');

    // The Community licence has three printer slots. Release the AD5M used
    // above before exercising both Creator variants through the real frontend
    // and simulator, without changing the production test licence.
    const removeTestPrinter=async (id)=>{
      const response=await fetch(url+'/api/printers/'+encodeURIComponent(id),{method:'DELETE'});
      assert.equal(response.status,200,'isolated simulator printer removal succeeds');
    };
    await removeTestPrinter(ad5mId);
    for(const profileId of ['flashforge-creator-5','flashforge-creator-5-pro']) {
      const creator=await jsonPost('/api/emulator/printers',{
        profileId,name:'Guidance alignment '+profileId,
        ports:{httpPort:0,cameraPort:0}
      });
      assert.ok(creator.printer?.controllerSettings,
        profileId+' simulator registration details');
      const registered=await jsonPost('/api/printers',creator.printer.controllerSettings);
      const creatorId=registered.printer?.id;
      assert.ok(creatorId,profileId+' registered with isolated controller');
      await page.waitForFunction((id)=>Boolean(
        document.querySelector('[data-printer-card="'+id+'"] [data-open]')
      ),creatorId,{timeout:30000});
      await page.locator('[data-printer-card="'+creatorId+'"] [data-open]').click();
      await page.locator('#printerDialog [data-preact-toolhead-editor="creator5-filament"]')
        .first().waitFor({state:'visible',timeout:15000});
      await page.locator('#printerDialog [data-preact-toolhead-editor="tool-nozzle"]')
        .first().waitFor({state:'visible',timeout:15000});
      assert.equal(await page.locator('#printerDialog [data-preact-toolhead-editor="creator5-filament"]').count(),4,
        profileId+' must show all four filament editors');
      assert.equal(await page.locator('#printerDialog [data-preact-toolhead-editor="tool-nozzle"]').count(),4,
        profileId+' must show all four nozzle editors');
      await checkToolheadHelpAlignment(page,profileId,{
        filamentMode:'creator5-filament',nozzleMode:'tool-nozzle'
      });
      await page.locator('#printerDialog [data-detail-close]').click();
      await removeTestPrinter(creatorId);
      console.log('Chromium: '+profileId+' filament/nozzle guidance aligned PASS');
    }
    // Standard AD5M and AD5M Pro share the flashforge-ad5m adapter and
    // exactly the same material/nozzle editor controls. The Pro emulator
    // verifies the shared table geometry without registering a second
    // simulator instance with a duplicate serial number.
    console.log('Chromium: AD5M / Pro shared filament/nozzle action alignment PASS');
    const x1c=await jsonPost('/api/emulator/printers',{
      profileId:'bambu-x1c',name:'Virtual X1C camera regression',
      ports:{mqttPort:0,ftpsPort:0,cameraPort:0}
    });
    const x1cRegistered=await jsonPost('/api/printers',x1c.printer.controllerSettings);
    const x1cId=x1cRegistered.printer?.id;
    assert.ok(x1cId,'X1C is registered with the real controller');
    await page.waitForFunction(id=>Boolean(document.querySelector('[data-printer-card="'+id+'"] [data-open]')),
      x1cId,{timeout:30000});
    await page.locator('[data-printer-card="'+x1cId+'"] [data-open]').click();
    await page.locator('#printerDialog [data-detail-tab="camera"]').click();
    assert.doesNotMatch(await page.locator('#printerDialog').textContent(),
      /RTSPS\/H\.264 camera decoding is not yet supported/);
    await page.waitForFunction(()=>{
      const image=document.querySelector('#detailTabCamera img.detail-camera');
      return image && image.naturalWidth>0 && image.naturalHeight>0;
    },null,{timeout:30000});
    // Decode in Chromium, independently of FFmpeg's scaler. A valid JPEG can
    // still contain corrupt colours/scanlines, so compare the whole test card.
    const cameraReference=await fs.readFile(path.join(root,'emulator/assets/test-frame.jpg'));
    const cameraPixelError=await page.evaluate(async reference=>{
      const expected=new Image();
      expected.src=reference;
      await expected.decode();
      const canvas=document.createElement('canvas');
      canvas.width=64; canvas.height=36;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const pixels=image=>{
        ctx.drawImage(image,0,0,64,36);
        return ctx.getImageData(0,0,64,36).data;
      };
      const wanted=pixels(expected);
      const actual=pixels(document.querySelector('#detailTabCamera img.detail-camera'));
      let error=0;
      for(let i=0;i<actual.length;i++) if(i%4!==3) error+=Math.abs(actual[i]-wanted[i]);
      return error/(64*36*3);
    },'data:image/jpeg;base64,'+cameraReference.toString('base64'));
    assert.ok(cameraPixelError<12,
      'X1C camera colours match the simulator card (mean RGB error '+cameraPixelError.toFixed(2)+')');
    await page.locator('#printerDialog [data-detail-close]').click();
    await removeTestPrinter(x1cId);
    console.log('Chromium: virtual X1C RTSPS -> bundled decoder -> correct camera pixels PASS');


  } finally {
    await context.close();
    // Isolated controller process teardown is the safety boundary; no external
    // printer or persistent user configuration is touched by this test.
  }
}

// Authentication is a separate isolated controller: never enrol real-user or
// shared-browser test installations as a side effect of the visual suite.
async function libraryAccountSmoke({browser,context,page,url,dataDir,captureDir}){
  const operator=await browser.newContext();
  try{
    const login=await operator.request.post(url+'/api/auth/login',{headers:{origin:url},data:{username:'shopoperator',password:'Shop operator password 2026'}});
    assert.equal(login.status(),200);const credentials=await login.json();
    const upload=async(name,content)=>{
      const response=await operator.request.post(url+'/api/library',{headers:{origin:url,'x-pfc-csrf':credentials.csrf,'x-file-name':name,'content-type':'application/octet-stream'},data:content});
      assert.ok([200,201].includes(response.status()));return (await response.json()).file;
    };
    const first=await upload('account-owner.gcode','; account owner\nG1 X1\n');
    for(const [name,id] of [['legacy-owner.gcode',null],['deleted-owner.gcode','11111111-1111-4111-8111-111111111111']]){
      const item=await upload(name,'; '+name+'\nG1 X2\n');
      const metadataPath=path.join(dataDir,'print-library',item.id,'metadata.json');
      const metadata=JSON.parse(await fs.readFile(metadataPath,'utf8'));metadata.ownerId=id;metadata.uploadedById=id;
      await fs.writeFile(metadataPath,JSON.stringify(metadata));
    }
    await page.goto(url+'/library');
    const row=page.locator(`[data-library-file="${first.id}"]`);
    await row.waitFor();assert.equal(await row.locator('.library-uploader-cell').innerText(),'Uploaded by\nShop operator');
    assert.equal(await page.locator('#libraryAccountStorage').count(),0);
    await page.locator('#libraryAdvancedFilters').evaluate(element=>element.open=true);
    await page.locator('#libraryUploaderFilter').selectOption('mine');
    assert.equal(await page.locator('[data-library-file]').count(),0);
    await page.locator('#libraryUploaderFilter').selectOption('legacy');
    assert.equal(await page.locator('[data-library-file]').count(),1);
    assert.match(await page.locator('.library-uploader-cell').innerText(),/Unknown \/ legacy/);
    await page.locator('#libraryUploaderFilter').selectOption('deleted');
    assert.match(await page.locator('.library-uploader-cell').innerText(),/Deleted account/);
    await page.locator('#libraryUploaderFilter').selectOption('');
    await row.locator('[data-library-select]').click();await page.locator('#libraryOwnerSelectedBtn').click();
    const administrator=await page.evaluate(async()=> (await (await window.fetch('/api/auth/session')).json()).user);
    await page.locator('#libraryOwnerTarget').selectOption(administrator.id);await page.locator('#libraryOwnerConfirm').check();
    const saved=page.waitForResponse(response=>response.request().method()==='PUT'&&response.url().endsWith('/ownership'));
    await page.locator('#libraryOwnerForm button[type=submit]').click();assert.equal((await saved).status(),200);
    await page.locator('#libraryOwnerDialog').waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.querySelector('#libraryMyStorage')?.textContent.includes('1 file'));
    await page.waitForFunction(()=>/Library [1-9]/.test(document.querySelector('#authLibraryStorage')?.textContent||''));
    assert.match(await row.locator('.library-uploader-cell').innerText(),/Shop operator/);
    await page.locator('#libraryOwnerSelectedBtn').click();
    await page.waitForFunction(()=>document.querySelector('#libraryOwnerHistory')?.textContent.includes('Changed by Owner'));
    await page.locator('#libraryOwnerCancel').click();
    await upload('duplicate.gcode','; account owner\nG1 X1\n');
    for(const theme of ['dark','light']){
      await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
      for(const width of [1365,900,760,620,390,320]){
        await page.setViewportSize({width,height:900});
        const geometry=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));
        assert.ok(geometry.scroll<=geometry.width+1,`account library fits ${width}px ${theme}`);
        assert.equal(await row.locator('.library-uploader-cell').isVisible(),true);
        const listHeight=await page.locator('#libraryList').evaluate(element=>element.clientHeight);
        assert.ok(listHeight>=150,'expanded panels must not collapse the result list');
        if(captureDir&&[1365,390].includes(width)){
          await page.locator('#libraryAdvancedFilters').evaluate(element=>element.open=false);
          await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0);});
          await page.screenshot({path:path.join(captureDir,`library-accounts-${theme}-${width}.png`),fullPage:true,animations:'disabled'});
          await page.locator('#libraryAdvancedFilters').evaluate(element=>element.open=true);
        }
      }
    }
    await page.goto(url+'/reports');
    await page.locator('#reportingTabLibrary').click();
    await page.locator('#libraryStorageReport .library-storage-pie').waitFor();
    assert.match(await page.locator('#libraryStorageReport').innerText(),/Storage by account/);
    assert.match(await page.locator('#libraryStorageReport').innerText(),/Owner/);
    assert.equal(await page.locator('#libraryStorageReport .library-storage-point').count()>0,true);
    await page.locator('#libraryStorageRange').selectOption('7');
    await page.locator('#libraryStorageRefresh').click();
    await page.waitForFunction(()=>!document.querySelector('#libraryStorageRefresh').disabled);
    for(const theme of ['dark','light']){
      await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
      for(const width of [1365,900,760,620,390,320]){
        await page.setViewportSize({width,height:900});
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`storage reports fit ${width}px ${theme}`);
        const controls=await page.evaluate(()=>{
          const rect=selector=>{const box=document.querySelector(selector).getBoundingClientRect();return {left:box.left,right:box.right,bottom:box.bottom,width:box.width,height:box.height};};
          return {period:rect('#libraryStorageRange'),refresh:rect('#libraryStorageRefresh')};
        });
        assert.ok(controls.refresh.width<160,`library storage Refresh stays content-sized at ${width}px`);
        assert.ok(controls.period.width<=220&&controls.refresh.left>=controls.period.right,
          'library storage controls stay compact and side by side');
        assert.ok(Math.abs(controls.refresh.bottom-controls.period.bottom)<=2,
          'Refresh aligns with the Period selector');
        assert.equal(await page.locator('#libraryStorageReport .library-storage-pie').isVisible(),true);
        if(captureDir&&[1365,390].includes(width))await page.screenshot({path:path.join(captureDir,`library-storage-${theme}-${width}.png`),fullPage:true,animations:'disabled'});
      }
    }
    const fallback=await context.newPage();
    try{
      await fallback.route('**/dashboard-preact.js',route=>route.abort());await fallback.goto(url+'/library');
      await fallback.locator(`[data-library-file="${first.id}"]`).waitFor();
      assert.match(await fallback.locator(`[data-library-file="${first.id}"] .library-uploader-cell`).innerText(),/Shop operator/);
      await fallback.locator(`[data-library-select="${first.id}"]`).click();
      assert.equal(await fallback.locator('#libraryOwnerSelectedBtn').isVisible(),true);
      await fallback.goto(url+'/reports');await fallback.locator('#reportingTabLibrary').click();
      await fallback.locator('#libraryStorageReport .library-storage-pie').waitFor();
    }finally{await fallback.close();}
    const operatorPage=await operator.newPage();await operatorPage.goto(url+'/library');
    assert.equal(await operatorPage.locator('#simulatorBtn').isVisible(),false,
      'operator navigation excludes simulator management');
    await operatorPage.locator(`[data-library-file="${first.id}"]`).waitFor();
    await operatorPage.locator(`[data-library-select="${first.id}"]`).click();
    assert.equal(await operatorPage.locator('#libraryOwnerSelectedBtn').isVisible(),false);
    assert.equal(await operatorPage.locator('#libraryAccountStorage').isVisible(),false);
    assert.match(await operatorPage.locator('#libraryMyStorage').innerText(),/0 files/);
    await operatorPage.goto(url+'/reports');
    assert.equal(await operatorPage.locator('#reportingTabLibrary').isVisible(),false);
    await operatorPage.waitForFunction(()=>document.querySelector('#authLibraryStorage')?.textContent.includes('Library 0 B'));
    await operatorPage.locator('#authLibraryStorage').waitFor({state:'visible'});
    assert.match(await operatorPage.locator('#authLibraryStorage').innerText(),/Library 0 B/);
    const queuedForDeletion=await page.evaluate(async libraryFileId=>{
      const response=await fetch('/api/queue',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({assignmentMode:'automatic',libraryFileId})});
      if(!response.ok)throw new Error('Unable to create linked deletion history');return (await response.json()).job;
    },first.id);
    await page.goto(url+'/library');await page.locator(`[data-library-select="${first.id}"]`).click();
    assert.equal(await page.locator('#libraryDeleteSelectedBtn').isDisabled(),true,'pending work keeps Delete disabled');
    await page.evaluate(async id=>{const response=await fetch('/api/queue/'+id,{method:'DELETE'});if(!response.ok)throw new Error('Unable to cancel deletion fixture');},queuedForDeletion.id);
    await page.reload();await page.locator(`[data-library-select="${first.id}"]`).click();
    assert.equal(await page.locator('#libraryDeleteSelectedBtn').isEnabled(),true,'finished history no longer blocks Delete');
    let deletionConfirmation='';page.once('dialog',dialog=>{deletionConfirmation=dialog.message();void dialog.accept();});
    const removed=page.waitForResponse(response=>response.url()===url+'/api/library/'+first.id&&response.request().method()==='DELETE');
    await page.locator('#libraryDeleteSelectedBtn').click();assert.equal((await removed).status(),200);
    assert.match(deletionConfirmation,/linked completed, failed and cancelled print history/);
    await page.waitForFunction(id=>!document.querySelector(`[data-library-file="${id}"]`),first.id);
    const remainingQueue=await (await page.request.get(url+'/api/queue')).json();
    assert.equal(remainingQueue.jobs.some(job=>job.id===queuedForDeletion.id),false);
    console.log('Chromium: library uploader column, filters, quota transfer/audit, role boundary and fallback PASS');
    await page.setViewportSize({width:1280,height:800});await page.evaluate(()=>document.documentElement.dataset.theme='dark');
    await page.goto(url+'/users');await page.locator('#authUserList th[scope=row]').filter({hasText:'owner'}).waitFor();
  }finally{await operator.close();}
}

async function authenticatedSimulatorSmoke(context,url){
  const page=await context.newPage();
  try{
    await page.setViewportSize({width:1280,height:800});
    await page.goto(url+'/');
    await page.waitForFunction(()=>window.__PFC_FRONTEND_BOOTED__===true);
    const sidebar=page.locator('#controllerSidebar');
    const simulatorEntry=sidebar.getByRole('button',{name:'Printer simulator',exact:true});
    const simulator=page.frameLocator('#simulatorFrame');
    const enable=simulator.getByRole('button',{name:'Enable simulator',exact:true});
    const disable=simulator.getByRole('button',{name:'Disable simulator',exact:true});
    await sidebar.evaluate(node=>{window.sidebarBeforeSimulator=node;});
    await simulatorEntry.click();
    await page.waitForURL(url+'/simulator');
    await enable.waitFor();
    assert.equal(await sidebar.evaluate(node=>node===window.sidebarBeforeSimulator),true,
      'the same controller sidebar stays mounted while opening the simulator');
    assert.equal(await simulatorEntry.getAttribute('aria-current'),'page');
    assert.ok(await sidebar.getByRole('button',{name:'Printer map',exact:true}).isVisible());
    assert.equal(await simulator.locator('nav, aside').count(),0,'simulator controls have no separate navigation');
    const oldTheme=await page.locator('html').getAttribute('data-theme');
    await page.locator('#themeToggle').click();
    const currentTheme=oldTheme==='dark'?'light':'dark';
    await simulator.locator(`html[data-theme="${currentTheme}"]`).waitFor({state:'attached'});
    assert.ok(await simulator.locator('#theme-toggle').isHidden());
    await page.locator('#themeToggle').click();
    const enabled=page.waitForResponse(response=>response.url()===url+'/api/emulator/status'&&response.request().method()==='POST');
    await enable.click();
    const enableResponse=await enabled;assert.equal(enableResponse.status(),200);
    assert.ok(enableResponse.request().headers()['x-pfc-csrf'],'simulator enable sends the current CSRF token');
    await disable.waitFor();
    await simulator.locator('#show-add').click();
    await simulator.locator('#profile').selectOption('flashforge-ad5m-pro');
    await simulator.locator('#printer-name').fill('Authenticated simulator test');
    const printersUrl=url+'/api/emulator/printers';
    // Give this fixture its own protocol ports when another controller's simulator is running.
    await page.route(printersUrl,route=>{
      const request=route.request();
      if(request.method()!=='POST') return route.continue();
      return route.continue({postData:{
        ...request.postDataJSON(),ports:{httpPort:0,tcpPort:0,cameraPort:0}
      }});
    });
    const created=page.waitForResponse(response=>response.url()===printersUrl&&response.request().method()==='POST');
    await simulator.locator('#add-form button[type=submit]').click();
    const createResponse=await created;
    assert.equal(createResponse.status(),201,createResponse.ok()?undefined:(await createResponse.json()).error);
    assert.ok(createResponse.request().headers()['x-pfc-csrf'],'printer creation sends the current CSRF token');
    await simulator.locator('.printer-title').filter({hasText:'Authenticated simulator test'}).waitFor();
    const disabled=page.waitForResponse(response=>response.url()===url+'/api/emulator/status'&&response.request().method()==='POST');
    await disable.click();
    assert.equal((await disabled).status(),200);
    await enable.waitFor();
    await page.setViewportSize({width:390,height:750});
    await page.getByRole('button',{name:'Open navigation',exact:true}).click();
    await sidebar.getByRole('button',{name:'Printer map',exact:true}).click();
    await page.waitForURL(url+'/printer-map');
    assert.equal(await page.locator('#simulatorFrame').count(),0,'leaving the simulator unloads its frame');
    await page.goBack();
    await page.waitForURL(url+'/simulator');
    await enable.waitFor();
    assert.equal(await sidebar.evaluate(node=>node===window.sidebarBeforeSimulator),true);
    await page.setViewportSize({width:1280,height:800});
    await sidebar.getByRole('button',{name:'Dashboard',exact:true}).click();
    await page.locator('#addPrinterBtn').click();
    await page.locator('#openSimulatorBtn').click();
    await page.waitForURL(url+'/simulator');
    assert.equal(await page.locator('#addPrinterDialog').isVisible(),false);
    await enable.waitFor();
    await page.goto(url+'/simulator/');
    await enable.waitFor();
    assert.equal(await simulatorEntry.getAttribute('aria-current'),'page');
    console.log('Chromium: shared simulator navigation, authenticated enable, printer creation and disable PASS');
  }finally{await page.close();}
}

async function nativeAuthenticationSmoke(browser){
  console.log('Chromium: native login, administrator user management and sign-out');
  const rootDir=await fs.mkdtemp(path.join(os.tmpdir(),'pfc-auth-browser-'));
  const dataDir=path.join(rootDir,'data');
  const logs=[];
  let child=null,context=null;
  try{
    const url='http://127.0.0.1:'+(await portNumber());
    child=spawn(process.execPath,['src/server.js'],{
      cwd:root,env:{...process.env,HOST:'127.0.0.1',PORT:url.split(':').at(-1),
        DATA_DIR:dataDir,LOG_DIR:path.join(rootDir,'logs'),
        DISCOVERY_SUBNET:'',EMULATOR_NO_DEFAULTS:'1',PFC_AUTH_ALLOW_HTTP:'1',PFC_MAX_STREAMS_PER_IP:'40'},
      stdio:['ignore','pipe','pipe']
    });
    child.stdout.on('data',x=>logs.push(String(x)));
    child.stderr.on('data',x=>logs.push(String(x)));
    await waitForController(url,child,logs);
    context=await browser.newContext({viewport:{width:1280,height:800}});
    // Plain Playwright library has no default action timeout. A missing
    // role-specific control must fail instead of stalling GitHub CI indefinitely.
    context.setDefaultTimeout(15000);
    context.setDefaultNavigationTimeout(25000);
    const page=await context.newPage();
    const errorLog=[];
    page.on('pageerror',error=>errorLog.push(error.message));
    await page.goto(url+'/');
    await page.locator('#authOverlay').waitFor({state:'visible'});
    assert.equal(await page.locator('body.auth-locked').count(),1,'workspace locked before login');
    const authVisualDir=process.env.PFC_VISUAL_CAPTURE_DIR
      ? path.resolve(process.env.PFC_VISUAL_CAPTURE_DIR):null;
    if(authVisualDir){
      await fs.mkdir(authVisualDir,{recursive:true});
      await page.screenshot({path:path.join(authVisualDir,'auth-setup-dark-desktop.png'),
        animations:'disabled',fullPage:true});
    }
    // The same geometry drives deposited material AND the hotend tip.
    const desktop=await page.evaluate(()=>{
      const a=document.querySelector('.auth-story').getBoundingClientRect();
      const b=document.querySelector('.auth-access-area').getBoundingClientRect();
      const path=document.querySelector('#authExtrusionPath');
      const head=document.querySelector('#authPrinterHead');
      const total=path.getTotalLength();
      const offset=Number(path.style.strokeDashoffset);
      const point=path.getPointAtLength(total-offset);
      const matrix=head.transform.baseVal.consolidate().matrix;
      const brand=document.querySelector('.auth-brand .stacked-layers-mark');
      return {story:a.toJSON(),access:b.toJSON(),
        artwork:Boolean(document.querySelector('.auth-printer-art svg')),
        exactLogo:Boolean(brand&&brand.querySelectorAll('polygon').length===3),
        nozzle:Boolean(head.querySelector('.auth-head-guide')&&head.querySelector('.auth-heat-block')
          &&head.querySelector('.auth-printer-nozzle')),
        grid:Boolean(document.querySelector('.auth-build-grid')),
        clippedGrid:document.querySelector('#authBuildGrid')?.getAttribute('clip-path')===
          'url(#authBuildPlateCrop)',
        quietBackdrop:getComputedStyle(document.querySelector('.auth-story'),'::before')
          .backgroundImage==='none',
        radialGlow:getComputedStyle(document.querySelector('.auth-story'))
          .backgroundImage.includes('radial-gradient'),
        plateShadow:Boolean(document.querySelector('.auth-bed-shadow')),
        contactShadow:Boolean(document.querySelector('.auth-pyramid-contact-shadow')),
        progressMeter:Boolean(document.querySelector('.auth-printer-illustration')
          ?.contains(document.querySelector('#authLayerProgress'))
          &&document.querySelector('.auth-layer-progress-track')),
        removedDemoHeading:document.querySelector('.auth-print-telemetry-heading')===null,
        pathLength:total,nozzleError:Math.hypot(point.x-matrix.e,point.y-matrix.f)};
    });
    assert.ok(desktop.story.right<=desktop.access.left+2,
      'branding panel must sit beside, not on top of, the login');
    assert.ok(desktop.artwork,'the local printer illustration renders');
    assert.ok(desktop.exactLogo,'sign-in uses the actual layered controller brand mark');
    assert.ok(desktop.nozzle,'minimal amber nozzle and guide are present on the print bed');
    assert.ok(desktop.grid,'45-degree isometric grid is rendered behind the pyramid');
    assert.ok(desktop.clippedGrid,'only the isometric build plate contains the grid');
    assert.ok(desktop.quietBackdrop,'no square graph-paper overlay remains');
    assert.ok(desktop.radialGlow,'subtle radial illumination replaces the square grid');
    assert.ok(desktop.plateShadow&&desktop.contactShadow,
      'plate and printed layers have restrained depth');
    assert.ok(desktop.progressMeter,'the layer counter has a compact progress meter');
    assert.equal(desktop.removedDemoHeading,true,
      'no Pyramid Build – Demo heading should appear over the animation');
    assert.ok(desktop.pathLength>550,'first pyramid layer spans a complete isometric perimeter');
    assert.ok(desktop.nozzleError<.5,'nozzle tip must touch the exact traced extrusion line');
    const initial=await page.locator('#authPrinterHead').getAttribute('transform');
    await page.waitForFunction(initial=>document.querySelector('#authPrinterHead')
      ?.getAttribute('transform')!==initial,initial,{timeout:6000});
    const alignment=await page.evaluate(()=>{
      const path=document.querySelector('#authExtrusionPath');
      const len=path.getTotalLength();
      const drawn=len-Number(path.style.strokeDashoffset);
      const point=path.getPointAtLength(drawn);
      const head=document.querySelector('#authPrinterHead').transform.baseVal.consolidate().matrix;
      return Math.hypot(point.x-head.e,point.y-head.f);
    });
    assert.ok(alignment<.5,'moving nozzle must stay aligned with its visible extrusion point');
    const startWidth=await page.locator('#authExtrusionPath').evaluate(el=>el.getBBox().width);
    await page.waitForFunction(()=>Number(document.querySelector('#authPyramidLayers')
      ?.dataset.demoCompletedLayers)>=3,null,{timeout:8000});
    const build=await page.evaluate(()=>{
      const group=document.querySelector('#authPyramidLayers');
      const shells=[...group.querySelectorAll('.auth-pyramid-shell')];
      const footprints=shells.map(shell=>
        shell.querySelector('.auth-pyramid-finished-ring').getBBox().width);
      const active=document.querySelector('#authExtrusionPath');
      const pathLength=active.getTotalLength();
      const p=active.getPointAtLength(pathLength-Number(active.style.strokeDashoffset));
      const tip=document.querySelector('#authPrinterHead').transform.baseVal.consolidate().matrix;
      const grid=[...document.querySelectorAll('#authBuildGrid .auth-grid-line')];
      const counter=Number(document.querySelector('#authPrintLayer').textContent);
      return {shells:shells.length,footprints,activeWidth:active.getBBox().width,
        layer:counter,tipError:Math.hypot(p.x-tip.e,p.y-tip.f),
        grid:grid.length,
        progressWidth:Number(document.querySelector('#authLayerProgress')?.getAttribute('width')),
        startsWith45DegreeAngles:grid.some(line=>{
          const box=line.getBBox();
          return box.width>100&&box.height>40;
        })};
    });
    assert.ok(build.shells>=3,'the animation must construct completed pyramid layers');
    assert.ok(build.footprints.every((w,i)=>i===0||w<build.footprints[i-1]),
      'successive pyramid tiers must visibly shrink instead of repeating a rectangle');
    assert.ok(build.activeWidth<startWidth,
      'the moving nozzle prints successively narrower pyramid contours');
    assert.equal(build.layer,build.shells+1,
      'the demo layer counter must advance as each actual tier is completed');
    assert.ok(build.progressWidth>184*build.shells/18
      &&build.progressWidth<184*(build.shells+1)/18,
      'layer progress advances in sync with the active deposited perimeter');
    assert.ok(build.tipError<.5,'the nozzle stays on the shrinking active perimeter');
    assert.ok(build.grid>=20&&build.startsWith45DegreeAngles,
      'bed grid lines must share the pyramid’s angled isometric projection');
    if(authVisualDir){
      // Record a genuinely half-built pyramid, not a one-layer first frame.
      // The screenshot is a visual QA artifact and never contains farm data.
      await page.waitForFunction(()=>Number(document.querySelector('#authPyramidLayers')
        ?.dataset.demoCompletedLayers)>=9,null,{timeout:18000});
      const beforeTheme=await page.evaluate(()=>document.documentElement.dataset.theme);
      await page.evaluate(()=>document.documentElement.dataset.theme='dark');
      await page.screenshot({path:path.join(authVisualDir,'auth-pyramid-half-built-dark.png'),
        animations:'disabled',fullPage:true});
      await page.evaluate(theme=>document.documentElement.dataset.theme=theme,beforeTheme);
    }
    // Unlike the previous 3D gantry, the reference-inspired scene has no
    // raised printer frame. All perimeter points and the full slim nozzle
    // must remain inside the technical print-bed diagram.
    const clearance=await page.evaluate(()=>{
      const path=document.querySelector('#authExtrusionPath');
      const length=path.getTotalLength();
      let safelyInside=true;
      for(let i=0;i<=120;i++){
        const p=path.getPointAtLength(length*i/120);
        if(p.x-11<=56||p.x+11>=609||p.y-51<=58||p.y+2>=347){
          safelyInside=false;break;
        }
      }
      return safelyInside;
    });
    assert.equal(clearance,true,'the complete nozzle remains inside the print bed');
    assert.equal(await page.locator('.auth-printer-base,.auth-printer-rail').count(),0,
      'reference visualization must not show a printer gantry or frame');
    assert.match(await page.locator('#authSoloPrinter .auth-print-telemetry-layer').textContent(),
      /Layer \d{2} \/ 18/,'the demo layer counter remains legible');
    assert.equal(await page.locator('#authMotionToggle').count(),0,
      'login must no longer show a pause animation button');
    await page.emulateMedia({reducedMotion:'reduce'});
    const initialOffset=await page.locator('#authExtrusionPath').evaluate(el=>
      el.style.strokeDashoffset);
    await page.waitForFunction(initial=>document.querySelector('#authExtrusionPath')
      ?.style.strokeDashoffset!==initial,initial,{timeout:5000});
    assert.equal(await page.locator('#authPrinterHead').isVisible(),true,
      'the printhead still animates automatically in Windows Chrome');
    await page.emulateMedia({reducedMotion:'no-preference'});
    // Restart only the decorative timer to check the exact layer-04 trigger;
    // the animation must begin revealing the farm after THREE finished layers.
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForFunction(()=>document.querySelector('.auth-printer-illustration')
      ?.dataset.demoStage==='zoom',null,{timeout:8000});
    const zoomStart=await page.evaluate(()=>({
      layer:Number(document.querySelector('#authPrintLayer').textContent),
      completed:Number(document.querySelector('#authPyramidLayers').dataset.demoCompletedLayers),
      stage:document.querySelector('.auth-printer-illustration').dataset.demoStage,
      extrusion:Number(document.querySelector('#authLayerProgress').getAttribute('width'))
    }));
    assert.equal(zoomStart.layer,4,'zoom starts while the fourth layer is actively printing');
    assert.equal(zoomStart.completed,3,'zoom starts after exactly three complete layers');
    assert.ok(zoomStart.extrusion>184*3/18&&zoomStart.extrusion<184*4/18,
      'first printer continues depositing the fourth layer during zoom');
    // The original printer shrinks into a four-bed layout connected to
    // one common controller, without stopping its print.
    await page.waitForFunction(()=>document.querySelector('.auth-printer-illustration')
      ?.dataset.demoStage==='farm',null,{timeout:9000});
    const farmScene=await page.evaluate(()=>{
      const svg=document.querySelector('.auth-printer-illustration');
      const first=document.querySelector('#authSoloPrinter');
      const copies=[...document.querySelectorAll('.auth-farm-printer')];
      const machines=[first,...copies];
      const layers=machines.map(node=>Number(node.querySelector('.auth-print-telemetry-layer tspan').textContent));
      const tipErrors=machines.map(node=>{
        const path=node.querySelector('.auth-printer-trace');
        const length=path.getTotalLength();
        const offset=Number(path.style.strokeDashoffset);
        const point=path.getPointAtLength(length-offset);
        const nozzle=node.querySelector('.auth-printer-head-motion')
          .transform.baseVal.consolidate().matrix;
        return Math.hypot(nozzle.e-point.x,nozzle.f-point.y);
      });
      const ids=[...svg.querySelectorAll('[id]')].map(node=>node.id);
      const names=[...svg.querySelectorAll('.auth-farm-printer-label')];
      const labelClearances=names.map((label,i)=>{
        const track=machines[i].querySelector('.auth-layer-progress-track');
        return label.getBoundingClientRect().top-track.getBoundingClientRect().bottom;
      });
      return {
        stage:svg.dataset.demoStage,
        firstTransform:first.getAttribute('transform'),
        copies:copies.length,links:svg.querySelectorAll('.auth-farm-link').length,
        hub:svg.querySelector('.auth-farm-hub-label')?.textContent,
        visible:document.querySelector('#authFarmConnections').getAttribute('visibility')==='visible'
          &&document.querySelector('#authFarmReplicas').getAttribute('visibility')==='visible',
        layers,tipErrors,labelClearances,uniqueIds:new Set(ids).size===ids.length
      };
    });
    assert.equal(farmScene.copies,3,'three additional animated printers join the first');
    assert.equal(farmScene.links,4,'every printer has a path to the same controller');
    assert.equal(farmScene.hub,'ONE CONTROLLER','the common controller is clearly identified');
    assert.ok(farmScene.visible,'the connected farm must appear after zooming');
    assert.ok(farmScene.firstTransform.includes('scale(0.4000)'),
      'the first printer shrinks into the farm rather than disappearing');
    assert.ok(new Set(farmScene.layers).size>=3,
      'the printers depict independently staggered, active print jobs');
    assert.ok(farmScene.tipErrors.every(error=>error<.5),
      'every miniature nozzle traces its own exact extrusion perimeter');
    assert.ok(farmScene.labelClearances.every(gap=>gap>=5),
      'each printer name must have visible clearance below its own layer progress bar');
    assert.ok(farmScene.uniqueIds,'cloned SVG printers cannot duplicate DOM IDs');
    if(authVisualDir){
      await page.screenshot({path:path.join(authVisualDir,'auth-connected-farm-dark.png'),
        animations:'disabled',fullPage:true});
      await page.evaluate(()=>document.documentElement.dataset.theme='light');
      await page.screenshot({path:path.join(authVisualDir,'auth-connected-farm-light.png'),
        animations:'disabled',fullPage:true});
      await page.evaluate(()=>document.documentElement.dataset.theme='dark');
    }
    await page.setViewportSize({width:820,height:844});
    // The matchMedia change event is delivered asynchronously after resizing.
    // Wait for the renderer to switch scenes instead of racing that event.
    await page.waitForFunction(()=>document.querySelector('.auth-printer-illustration')
      ?.dataset.demoStage==='solo',null,{timeout:4000});
    assert.equal(await page.locator('.auth-printer-art').isVisible(),true,
      'compact laptop viewport retains visible printer animation');
    await page.evaluate(()=>document.documentElement.dataset.theme='light');
    assert.equal(await page.locator('.auth-story').evaluate(element=>
      getComputedStyle(element).backgroundColor),'rgb(246, 249, 253)',
      'access branding inherits the light theme');
    await page.evaluate(()=>document.documentElement.dataset.theme='dark');
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator('.auth-printer-art').isVisible(),false,
      'phone layout hides the large printer art');
    assert.equal(await page.locator('.auth-brand-symbol').evaluate(element=>
      getComputedStyle(element,'::after').animationName),'auth-logo-layer',
      'phone layout has a subtle animated brand layer');
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await page.locator('.auth-brand-symbol').evaluate(el=>
      getComputedStyle(el,'::after').animationName),'auth-logo-layer',
      'mobile brand line remains subtle and automatic without extra controls');
    await page.emulateMedia({reducedMotion:'no-preference'});
    const mobile=await page.evaluate(()=>({
      scroll:document.documentElement.scrollWidth,
      width:innerWidth,
      form:document.querySelector('.auth-login-card').getBoundingClientRect().toJSON()
    }));
    assert.ok(mobile.scroll<=mobile.width+1,'mobile auth gate must not overflow horizontally');
    assert.ok(mobile.form.left>=0&&mobile.form.right<=mobile.width,
      'mobile setup form stays within viewport');
    await page.setViewportSize({width:1280,height:800});
    assert.equal(await page.locator('#authSetupForm').isVisible(),true,
      'default HTTP setup must be visible without any environment override');
    assert.equal(await page.locator('#authTransportNotice').isVisible(),true,
      'unencrypted credentials must show an explicit warning');
    const code=logs.join('').match(/One-time enrollment code \(private\): ([0-9A-F]{48})/)?.[1];
    assert.ok(code,'setup code must appear in protected controller startup output');
    assert.equal((await page.locator('body').innerText()).includes(code),false,
      'setup code must never be emitted to the browser');
    await page.locator('#authSetupForm [name=code]').fill(code);
    await page.locator('#authSetupForm [name=username]').fill('owner');
    await page.locator('#authSetupForm [name=displayName]').fill('Owner');
    await page.locator('#authSetupForm [name=password]').fill('Admin password for tests 2026');
    await page.locator('#authSetupForm [name=confirmPassword]').fill('Admin password for tests 2026');
    await page.locator('#authSetupForm button[type=submit]').click();
    await page.locator('#authLoginForm').waitFor({state:'visible'});
    assert.equal(await page.locator('#authTransportNotice').isVisible(),true);
    if(authVisualDir){
      await page.screenshot({path:path.join(authVisualDir,'auth-login-dark-desktop.png'),
        animations:'disabled',fullPage:true});
      await page.evaluate(()=>document.documentElement.dataset.theme='light');
      await page.screenshot({path:path.join(authVisualDir,'auth-login-light-desktop.png'),
        animations:'disabled',fullPage:true});
      await page.setViewportSize({width:390,height:844});
      await page.screenshot({path:path.join(authVisualDir,'auth-login-mobile.png'),
        animations:'disabled',fullPage:true});
      await page.setViewportSize({width:1280,height:800});
      await page.evaluate(()=>document.documentElement.dataset.theme='dark');
    }
    await page.locator('#authLoginForm [name=username]').fill('owner');
    await page.locator('#authLoginForm [name=password]').fill('Admin password for tests 2026');
    await page.locator('#authPasswordToggle').click();
    assert.equal(await page.locator('#authLoginForm [name=password]').getAttribute('type'),'text');
    assert.equal(await page.locator('#authPasswordToggle').getAttribute('aria-pressed'),'true');
    await page.locator('#authPasswordToggle').click();
    assert.equal(await page.locator('#authLoginForm [name=password]').getAttribute('type'),'password');
    assert.equal(await page.locator('#authPasswordToggle').getAttribute('aria-pressed'),'false');
    await page.locator('#authLoginForm button[type=submit]').click();
    await page.waitForFunction(()=>window.__PFC_FRONTEND_BOOTED__===true
      && document.body.dataset.authRole==='administrator',{},{timeout:25000});
    assert.equal(await page.locator('#usersBtn').isVisible(),true);
    assert.equal(await page.locator('#authIdentity').isVisible(),true);
    const diagnosticLevels=['INFO','WARN','ERROR'];
    const diagnosticsRoute='**/api/diagnostics?*';
    const mockDiagnostics=route=>route.fulfill({json:{
      status:{level:'info'},
      entries:diagnosticLevels.map(level=>({level,message:`${level} test event`}))
    }});
    await page.route(diagnosticsRoute,mockDiagnostics);
    await page.locator('#diagnosticsBtn').click();
    for(const level of diagnosticLevels){
      const label=page.locator(`.diagnostic-${level.toLowerCase()} .diagnostic-level`);
      await label.waitFor({state:'visible'});
      assert.equal(await label.innerText(),level);
    }
    const originalTheme=await page.locator('html').getAttribute('data-theme');
    try{
      for(const theme of ['dark','light']){
        await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
        const borders=await page.locator('#diagnosticsLog .diagnostic-entry').evaluateAll(rows=>rows.map(row=>{
          const style=getComputedStyle(row);
          return {accent:style.borderLeftColor,outline:style.borderTopColor};
        }));
        assert.ok(borders.every(({accent,outline})=>accent!==outline),`${theme} diagnostics must retain severity accents`);
        assert.equal(new Set(borders.map(({accent})=>accent)).size,3,`${theme} severity accents must be distinct`);
      }
    }finally{
      await page.evaluate(theme=>{
        if(theme===null)delete document.documentElement.dataset.theme;
        else document.documentElement.dataset.theme=theme;
      },originalTheme);
      await page.unroute(diagnosticsRoute,mockDiagnostics);
    }
    assert.equal(await page.locator('#diagnosticsVerboseBtn').count(),0);
    assert.equal(await page.locator('#diagnosticsLevel option[value=DEBUG]').count(),0);
    assert.equal(await page.locator('#diagnosticsBundleBtn').isVisible(),true);
    await page.locator('#diagnosticsLevel').selectOption('WARN');
    await page.locator('#diagnosticsSearch').fill('printer-operation');
    await page.locator('#diagnosticsRefreshBtn').click();
    await page.locator('#diagnosticsLevel').selectOption('');
    await page.locator('#diagnosticsSearch').fill('');
    const bundleRoute='**/api/diagnostics/bundle';
    const bundleButton=page.locator('#diagnosticsBundleBtn');
    const bundleStatus=page.locator('#diagnosticsBundleStatus');
    let failBundle;
    const allowFailure=new Promise(resolve=>{failBundle=resolve;});
    await page.route(bundleRoute, async route=>{
      await allowFailure;
      await route.abort('connectionreset');
    });
    await bundleButton.click();
    await bundleStatus.getByText('Preparing diagnostic bundle…').waitFor();
    assert.equal(await bundleButton.isDisabled(),true);
    failBundle();
    await bundleStatus.getByText(/download from the controller was interrupted/i).waitFor();
    assert.equal(await bundleButton.isEnabled(),true);
    await page.unroute(bundleRoute);

    let releaseStalledBundle;
    const stalledBundle=new Promise(resolve=>{releaseStalledBundle=resolve;});
    const stallBundle=async route=>{
      await stalledBundle;
      await route.abort().catch(()=>{});
    };
    await page.route(bundleRoute,stallBundle);
    await page.evaluate(()=>{
      const timeout=AbortSignal.timeout;
      AbortSignal.timeout=function(ms){
        if (ms !== 120_000) return timeout.call(this,ms);
        AbortSignal.timeout=timeout;
        return timeout.call(this,500);
      };
    });
    try {
      await bundleButton.click();
      await bundleStatus.getByText(/diagnostic bundle download timed out/i).waitFor();
      assert.equal(await bundleButton.isEnabled(),true);
    } finally {
      releaseStalledBundle();
      await page.unroute(bundleRoute,stallBundle);
    }

    const downloadPromise=page.waitForEvent('download');
    await bundleButton.click();
    const diagnosticDownload=await downloadPromise;
    assert.equal(await diagnosticDownload.failure(),null,'administrator can download diagnostic ZIP');
    assert.match(diagnosticDownload.suggestedFilename(),/^PrintFarmController-Diagnostics-.+\.zip$/);
    const diagnosticZip=await fs.readFile(await diagnosticDownload.path());
    assert.equal(diagnosticZip.readUInt32LE(0),0x04034b50);
    assert.equal(diagnosticZip.readUInt32LE(diagnosticZip.length-22),0x06054b50);

    await page.locator('#usersBtn').click();
    await page.locator('#authUserAddForm').waitFor({state:'visible'});
    assert.equal((await page.locator('#usersBtn').innerText()).trim(),'Users & settings');
    assert.equal(await page.locator('#usersDialog .ui-page-title').innerText(),'Users & settings');
    assert.equal(await page.locator('#topbarContextTitle').innerText(),'Users & settings');
    assert.equal(await page.locator('#topbarContextSubtitle').innerText(),'Manage user accounts and controller settings');
    assert.equal(await page.locator('#usersDialog .ui-page-description').innerText(),'Manage user accounts, secure connections and controller resource limits.');
    // The native account-list fetch is asynchronous. Wait for its initial
    // response before creating a user so a late initial list render cannot
    // overwrite the refreshed list and cause a false browser regression.
    await page.locator('#authUserList tbody tr').filter({hasText:'owner'})
      .waitFor({state:'visible'});
    assert.equal(await page.locator('#authAdminTabs').isVisible(),true,
      'Users & settings must offer dedicated Users and HTTPS tabs');
    assert.equal(await page.locator('#authTabUsers').getAttribute('aria-selected'),'true');
    assert.equal(await page.locator('#authTabHttps').getAttribute('aria-selected'),'false');
    assert.equal(await page.locator('#authTabHttps').innerText(),'Connection settings');
    await page.locator('#authTabUsers').focus();
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowLeft');
    await page.locator('#resourceLimitsForm input[name=PFC_MAX_UPLOADS]').waitFor({state:'visible'});
    assert.equal(await page.locator('#authTabLimits').getAttribute('aria-selected'),'true');
    assert.equal(await page.locator('#authUsersPanel').isVisible(),false);
    assert.equal(await page.locator('#resourceLimitsForm input[name=PFC_MAX_STREAMS_PER_IP]').isDisabled(),true);
    assert.equal(await page.locator('#resourceLimitsForm input[name=PFC_MAX_STREAMS_PER_IP]').inputValue(),'40');
    assert.match(await page.locator('#limit-PFC_MAX_STREAMS_PER_IP-help').innerText(),/Managed by host/);
    const perUserSessions=page.locator('#limit-PFC_MAX_SESSIONS_PER_USER');
    await perUserSessions.fill('1.5');await page.locator('#resourceLimitsSave').click();
    assert.match(await page.locator('#resourceLimitsStatus').innerText(),/Counts must be whole numbers/);
    assert.equal(await perUserSessions.getAttribute('aria-invalid'),'true');
    await perUserSessions.fill('21');
    assert.equal(await perUserSessions.getAttribute('aria-invalid'),null);
    await page.locator('#authTabUsers').click();
    await page.locator('#authTabLimits').click();
    assert.equal(await perUserSessions.inputValue(),'21','tab changes preserve pending edits');
    const saveLimits=page.waitForResponse(response=>response.url().endsWith('/api/settings/resource-limits')&&response.request().method()==='PUT');
    await page.locator('#resourceLimitsSave').click();
    assert.equal((await saveLimits).status(),200);
    await page.waitForFunction(()=>document.querySelector('#resourceLimitsRestart').textContent.includes('waiting for'));
    assert.match(await page.locator('#limit-PFC_MAX_SESSIONS_PER_USER-help').innerText(),/Active: 20/);
    await page.reload();
    await page.locator('#usersBtn').click();await page.locator('#authTabLimits').click();
    await page.locator('#limit-PFC_MAX_SESSIONS_PER_USER').waitFor({state:'visible'});
    assert.equal(await perUserSessions.inputValue(),'21','saved values survive a browser reload');
    for(const theme of ['dark','light']){
      await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
      for(const width of [1365,900,760,620,390,320]){
        await page.setViewportSize({width,height:900});
        const geometry=await page.locator('#resourceLimitsSettings').evaluate(panel=>({
          width:innerWidth,pageWidth:document.documentElement.scrollWidth,
          inputs:[...panel.querySelectorAll('input')].map(input=>input.getBoundingClientRect().toJSON())
        }));
        assert.ok(geometry.pageWidth<=width+1,`resource settings overflow at ${width}px in ${theme}`);
        assert.ok(geometry.inputs.every(rect=>rect.width>80&&rect.left>=0&&rect.right<=width),
          `resource fields remain readable at ${width}px in ${theme}`);
        if(authVisualDir&&[1365,390].includes(width))await page.screenshot({path:path.join(authVisualDir,`resource-limits-${theme}-${width}.png`),fullPage:true,animations:'disabled'});
      }
    }
    await page.setViewportSize({width:1280,height:800});
    await page.evaluate(()=>document.documentElement.dataset.theme='dark');
    const fallback=await context.newPage();
    try{
      await fallback.route('**/dashboard-preact.js',route=>route.abort());
      await fallback.goto(url+'/');await fallback.locator('#usersBtn').click();
      await fallback.locator('#authTabLimits').click();
      await fallback.locator('#limit-PFC_MAX_SESSIONS_PER_USER').waitFor({state:'visible'});
      assert.equal(await fallback.locator('#limit-PFC_MAX_SESSIONS_PER_USER').inputValue(),'21');
      assert.equal(await fallback.locator('#limit-PFC_MAX_STREAMS_PER_IP').isDisabled(),true);
      await fallback.locator('#authTabLimits').focus();await fallback.keyboard.press('ArrowLeft');
      assert.equal(await fallback.locator('#authTabHttps').getAttribute('aria-selected'),'true');
    }finally{await fallback.close();}
    await page.locator('#resourceLimitsDefaults').click();
    assert.equal(await perUserSessions.inputValue(),'20');
    assert.equal(await page.locator('#limit-PFC_MAX_STREAMS_PER_IP').inputValue(),'40','defaults retain host policy');
    const resetLimits=page.waitForResponse(response=>response.url().endsWith('/api/settings/resource-limits')&&response.request().method()==='PUT');
    await page.locator('#resourceLimitsSave').click();assert.equal((await resetLimits).status(),200);
    await page.waitForFunction(()=>document.querySelector('#resourceLimitsRestart').textContent.startsWith('Saved limits are active.'));
    console.log('Chromium: administrator resource limits, restart notice, drafts, host locks, themes/mobile and fallback PASS');
    await page.locator('#authTabHttps').click();
    assert.equal(await page.locator('#tlsSettingsHeading').innerText(),'Connection settings');
    await page.locator('#tlsConfigureForm').waitFor({state:'visible'});
    await page.waitForFunction(()=>document.querySelector('#tlsMode')?.textContent
      .includes('HTTP / HTTPS not configured'));
    const listenerPort=Number(new URL(url).port);
    assert.equal(await page.locator('#tlsHttpPort').innerText(),String(listenerPort),
      'HTTP summary shows the actual controller listener, not a hypothetical external port');
    assert.equal(await page.locator('#tlsPort').innerText(),String(listenerPort+1)+' · inactive',
      'HTTPS summary shows the inactive fixed partner listener');
    assert.doesNotMatch(await page.locator('#tlsSettings').innerText(),/MetalLB/i,
      'Connection settings must remain load-balancer agnostic');
    assert.equal(await page.locator('#authUserAddForm').isVisible(),false,
      'Users form must be hidden while HTTPS tab is selected');
    assert.equal(await page.locator('#tlsRegenerateBtn').isVisible(),false,
      'regeneration is unavailable until the SAVED mode is self-signed HTTPS');
    assert.equal(await page.locator('#tlsConfigureBtn').isVisible(),true);
    const sectionOrder=await page.locator('#tlsSettings').evaluate(root=>{
      const a=root.querySelector('#tlsSummaryHeading');
      const b=root.querySelector('#tlsConfigureForm');
      const c=root.querySelector('#tlsMaintenance');
      return Boolean(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING)
        &&Boolean(b.compareDocumentPosition(c)&Node.DOCUMENT_POSITION_FOLLOWING);
    });
    assert.equal(sectionOrder,true,
      'HTTPS sections must follow Summary, Settings, Replacement even while the last is hidden');
    await page.locator('#tlsConfigureMode').selectOption('provided');
    assert.equal(await page.locator('#tlsConfigureCertificatePem').isVisible(),true);
    assert.equal(await page.locator('#tlsConfigurePrivateKeyPem').isVisible(),true);
    assert.equal(await page.locator('#tlsConfigureBtn').isDisabled(),true,
      'pasted PEM private keys may only be submitted over HTTPS');
    assert.match(await page.locator('#tlsPemTransportWarning').innerText(),
      /first enable a controller-managed certificate/i);
    assert.equal(await page.locator('#tlsMaintenance').isVisible(),false,
      'replacement section hidden when stored mode is not managed');
    assert.equal(await page.locator('#tlsConfigureCertPath,#tlsConfigureKeyPath').count(),0,
      'external certificates must be supplied by PEM paste, never file paths');
    await page.locator('#tlsConfigureMode').selectOption('self-signed');
    assert.equal(await page.locator('#tlsRegenerateBtn').isVisible(),false,
      'drafting managed mode must not enable renewal until configuration is applied');
    await page.locator('#authTabHttps').focus();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator('#authTabUsers').getAttribute('aria-selected'),'true');
    assert.equal(await page.locator('#authUserAddForm').isVisible(),true,
      'arrow-key navigation switches the tab panel');
    await page.locator('#authTabUsers').press('End');
    assert.equal(await page.locator('#authTabUpdates').getAttribute('aria-selected'),'true');
    const updateStatus = page.locator('#controllerUpdateStatus');
    const updateStatusRoute = '**/api/controller-updates';
    await page.route(updateStatusRoute, route => {
      if (route.request().method() !== 'POST') return route.continue();
      return route.fulfill({json:{installedVersion:'0.67.2', status:'checked',
        checkedAt:'2026-11-16T10:00:00.000Z', updateAvailable:true,
        latest:{version:'0.68.0', releaseUrl:'https://github.com/Andy-Knight/Print-Farm-Controller/releases/tag/v0.68.0',
          downloadUrl:'https://github.com/Andy-Knight/Print-Farm-Controller/releases/download/v0.68.0/PrintFarmController-Setup-v0.68.0.exe'}
      }});
    });
    await page.locator('#controllerUpdateCheck').click();
    await updateStatus.getByText('Version 0.68.0 is available.').waitFor();
    assert.match(await page.locator('#controllerUpdateDownload').getAttribute('href'), /0\.68\.0\.exe$/);
    assert.match(await page.locator('#controllerUpdateBadge').innerText(), /v0\.68\.0/);
    await page.unroute(updateStatusRoute);
    assert.equal(await page.locator('#controllerUpgradeStart').isVisible(), false, 'Windows updates use the installer link');
    const upgradeRoute = '**/api/controller-upgrade';
    const targetImage = 'ghcr.io/andy-knight/print-farm-controller:0.69.0';
    let upgradeJob = null;
    let upgradeMode = 'disabled';
    let rejectUpgrade = true;
    const blockedMessage = 'Upgrade when the farm is idle. U1-1: active print.';
    const upgradeHandler = route => {
      if (upgradeMode === 'unavailable') return route.fulfill({status:503,json:{error:'Upgrade ConfigMap unavailable'}});
      if (route.request().method() === 'POST') {
        assert.deepEqual(route.request().postDataJSON(), {image:targetImage});
        if (rejectUpgrade) return route.fulfill({status:409,json:{error:blockedMessage}});
        upgradeJob = {id:'upgrade-fixture',phase:'requested',image:targetImage};
      }
      return route.fulfill({json:{enabled:upgradeMode === 'enabled',job:upgradeJob}});
    };
    await page.route(upgradeRoute, upgradeHandler);
    const containerUpdateHandler = route => route.fulfill({json:{
      installedVersion:controllerVersion,status:'checked',updateAvailable:true,
      latest:{version:'0.69.0',image:targetImage,
        packageUrl:'https://github.com/Andy-Knight/Print-Farm-Controller/pkgs/container/print-farm-controller'}
    }});
    await page.route(updateStatusRoute, containerUpdateHandler);
    await page.locator('#controllerUpdateCheck').click();
    const upgradeButton = page.locator('#controllerUpgradeStart');
    await upgradeButton.waitFor({state:'visible'});
    const upgradeNotice = page.locator('#controllerUpgradeStatus');
    const upgradeSetup = page.locator('#controllerUpgradeSetup');
    await upgradeNotice.getByText(/optional Kubernetes\/K3s updater/).waitFor();
    assert.equal(await upgradeButton.isDisabled(),true);
    assert.equal(await upgradeSetup.isVisible(),true);
    assert.match(await upgradeSetup.getAttribute('href'),/docs\/KUBERNETES_UPGRADES\.md$/);
    upgradeMode = 'unavailable';
    await page.locator('#controllerUpdateCheck').click();
    await upgradeNotice.getByText(/Cannot read container upgrade status/).waitFor();
    assert.equal(await upgradeButton.isDisabled(),true);
    upgradeMode = 'enabled';
    await page.locator('#controllerUpdateCheck').click();
    await page.waitForFunction(()=>!document.getElementById('controllerUpgradeStart').disabled);
    assert.equal(await upgradeSetup.isVisible(),false);
    const assertBlockedUpgrade = async (view, renderer) => {
      view.once('dialog', dialog => dialog.accept());
      await view.locator('#controllerUpgradeStart').click();
      const alert = view.locator('#controllerUpgradeError');
      await alert.getByText(`Controller upgrade was not started. ${blockedMessage}`,{exact:true}).waitFor();
      assert.equal(await alert.getAttribute('role'),'alert');
      assert.equal(await alert.evaluate(node=>node===document.activeElement),true,'focus moves to the rejection');
      upgradeJob = {id:`previous-${renderer}`,phase:'failed',message:'Earlier rollout failed'};
      await view.locator('#controllerUpgradeStatus').getByText('Earlier rollout failed',{exact:true}).waitFor();
      assert.equal(await alert.isVisible(),true,'polling does not erase the rejected attempt');
      const viewport = view.viewportSize();
      const originalTheme = await view.evaluate(()=>document.documentElement.dataset.theme);
      for (const theme of ['dark','light']) {
        await view.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
        for (const width of [1365,900,760,620,390,320]) {
          await view.setViewportSize({width,height:900});
          await alert.scrollIntoViewIfNeeded();
          assert.ok(await view.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${renderer} upgrade alert fits ${width}px`);
          if(authVisualDir&&[1365,390].includes(width)) await view.screenshot({
            path:path.join(authVisualDir,`upgrade-blocked-${renderer}-${theme}-${width}.png`),fullPage:true,animations:'disabled'
          });
        }
      }
      await view.setViewportSize(viewport);
      await view.evaluate(theme=>document.documentElement.dataset.theme=theme,originalTheme);
    };
    await assertBlockedUpgrade(page,'preact');
    const upgradeFallback = await context.newPage();
    try {
      await upgradeFallback.route('**/dashboard-preact.js', route=>route.abort());
      await upgradeFallback.route(upgradeRoute,upgradeHandler);
      await upgradeFallback.route(updateStatusRoute,containerUpdateHandler);
      await upgradeFallback.goto(url+'/users');
      await upgradeFallback.locator('#authTabUpdates').click();
      await upgradeFallback.locator('#controllerUpdateCheck').click();
      await upgradeFallback.waitForFunction(()=>!document.getElementById('controllerUpgradeStart').disabled);
      await assertBlockedUpgrade(upgradeFallback,'fallback');
    } finally {await upgradeFallback.close();}
    rejectUpgrade = false;
    page.once('dialog', async dialog => {
      assert.ok(dialog.message().includes(targetImage));
      await dialog.accept();
    });
    await upgradeButton.click();
    await upgradeNotice.getByText(/Upgrade requested/).waitFor();
    assert.equal(await page.locator('#controllerUpgradeError').isVisible(),false,'retry clears the previous rejection');
    assert.equal(await upgradeButton.isDisabled(), true);
    upgradeJob = {...upgradeJob,phase:'succeeded',previousImage:'ghcr.io/andy-knight/print-farm-controller:0.68.0'};
    await upgradeNotice.getByText(/replacement controller container is healthy/).waitFor();
    await page.unroute(upgradeRoute);
    await page.unroute(updateStatusRoute);
    await page.locator('#authTabUpdates').press('Home');
    assert.equal(await page.locator('#authTabUsers').getAttribute('aria-selected'),'true');
    await page.locator('#authUserAddForm [name=username]').fill('shiftoperator');
    await page.locator('#authUserAddForm [name=displayName]').fill('Shift operator');
    await page.locator('#authUserAddForm [name=role]').selectOption('operator');
    await page.locator('#authUserAddForm [name=password]').fill('Operator password for tests 2026');
    await page.locator('#authUserAddForm button[type=submit]').click();
    await page.locator('#authUserList tbody tr').filter({hasText:'shiftoperator'}).waitFor();
    await page.locator('#authUserAddForm [name=username]').fill('viewer');
    await page.locator('#authUserAddForm [name=displayName]').fill('Viewer');
    await page.locator('#authUserAddForm [name=role]').selectOption('viewer');
    await page.locator('#authUserAddForm [name=password]').fill('Viewer password for tests 2026');
    await page.locator('#authUserAddForm button[type=submit]').click();
    await page.locator('#authUserList tbody tr').filter({
      has:page.locator('th[scope="row"]:text-is("viewer")')
    }).waitFor();
    console.log('Chromium auth: viewer created; creating production operator');
    await page.locator('#authUserAddForm [name=username]').fill('shopoperator');
    await page.locator('#authUserAddForm [name=displayName]').fill('Shop operator');
    await page.locator('#authUserAddForm [name=role]').selectOption('operator');
    await page.locator('#authUserAddForm [name=password]').fill('Shop operator password 2026');
    await page.locator('#authUserAddForm button[type=submit]').click();
    await page.locator('#authUserList th[scope=row]').filter({hasText:'shopoperator'}).waitFor();
    await authenticatedSimulatorSmoke(context,url);
    await libraryAccountSmoke({browser,context,page,url,dataDir,captureDir:authVisualDir});
    console.log('Chromium auth: operator created; switching shift operator role');
    const row=page.locator('#authUserList tbody tr').filter({hasText:'shiftoperator'});
    assert.equal(await row.locator('select').inputValue(),'operator');
    await row.locator('select').selectOption('viewer');
    // Selecting a draft value is not evidence that Save finished. The PATCH
    // triggers a GET which temporarily replaces the entire table with Loading.
    const roleSaved=page.waitForResponse(response=>response.request().method()==='PATCH'
      && new URL(response.url()).pathname.startsWith('/api/auth/users/'));
    const usersRefreshed=page.waitForResponse(response=>response.request().method()==='GET'
      && new URL(response.url()).pathname==='/api/auth/users');
    await row.locator('button').filter({hasText:'Save'}).click();
    assert.equal((await roleSaved).status(),200,'role update succeeds on the server');
    const refreshed=await usersRefreshed;
    assert.equal(refreshed.status(),200,'user list reload succeeds');
    assert.equal((await refreshed.json()).users.find(user=>user.username==='shiftoperator')?.role,
      'viewer','the refreshed server list contains the saved role');
    await row.waitFor({state:'visible'});
    assert.equal(await row.locator('select').inputValue(),'viewer');
    const ownerRow=page.locator('#authUserList tbody tr').filter({
      has:page.locator('th[scope="row"]:text-is("owner")')
    });
    assert.equal(await ownerRow.locator('button.auth-user-delete').isDisabled(),true,
      'administrators cannot delete their own signed-in account');
    const removable=page.locator('#authUserList tbody tr').filter({
      has:page.locator('th[scope="row"]:text-is("shiftoperator")')
    });
    assert.equal(await removable.locator('button.auth-user-delete').isVisible(),true,
      'administrators can delete other users');
    page.once('dialog',dialog=>{
      assert.match(dialog.message(),/shiftoperator/,'deletion must name the affected user');
      void dialog.dismiss();
    });
    await removable.locator('button.auth-user-delete').click();
    assert.equal(await removable.count(),1,'cancelled deletion preserves the account');
    page.once('dialog',dialog=>{void dialog.accept();});
    await removable.locator('button.auth-user-delete').click();
    await page.waitForFunction(()=>[...document.querySelectorAll('#authUserList tbody tr th[scope=row]')]
      .some(cell=>cell.textContent==='shopoperator')
      &&![...document.querySelectorAll('#authUserList tbody tr th[scope=row]')]
        .some(cell=>cell.textContent==='shiftoperator'));
    assert.equal(await removable.count(),0,'deleted account row is removed from the user list');
    await page.locator('#authAccountBtn').click();
    await page.locator('#authLogoutBtn').click();
    await page.locator('#authOverlay').waitFor({state:'visible'});
    console.log('Chromium auth: admin signed out; signing in viewer');
    await page.locator('#authLoginForm [name=username]').fill('viewer');
    await page.locator('#authLoginForm [name=password]').fill('Viewer password for tests 2026');
    await page.locator('#authLoginForm button[type=submit]').click();
    await page.waitForFunction(()=>window.__PFC_FRONTEND_BOOTED__===true
      && document.body.dataset.authRole==='viewer',null,{timeout:25000});
    assert.equal(await page.locator('#usersBtn').isVisible(),false,'viewer cannot see user admin');
    console.log('Chromium auth: viewer signed in; opening account dialog to sign out');
    await page.locator('#authAccountBtn').click();
    await page.locator('#authLogoutBtn').click();
    await page.locator('#authOverlay').waitFor({state:'visible'});
    console.log('Chromium auth: viewer signed out; signing in production operator');
    await page.locator('#authLoginForm [name=username]').fill('shopoperator');
    await page.locator('#authLoginForm [name=password]').fill('Shop operator password 2026');
    await page.locator('#authLoginForm button[type=submit]').click();
    await page.waitForFunction(()=>window.__PFC_FRONTEND_BOOTED__===true
      && document.body.dataset.authRole==='operator',null,{timeout:25000});
    console.log('Chromium auth: production operator signed in; checking permissions');
    assert.equal(await page.locator('#clearQueueHistoryBtn').isVisible(),false,
      'operators cannot purge queue history');
    assert.equal(await page.locator('#libraryDeleteSelectedBtn').isVisible(),false,
      'operators cannot delete library records');
    assert.equal(await page.locator('#filamentForm').isVisible(),false,
      'operators cannot edit the shared filament cost catalogue');
    assert.equal(await page.locator('#reportsBtn').isVisible(),true,
      'operators retain read access to reporting');
    assert.deepEqual(errorLog,[],'native login UI must have no uncaught browser errors');
    console.log('Chromium: native login, role-based user administration and sign-out PASS');
  }catch(error){
    console.error('Auth browser server tail:',logs.join('').slice(-3000));
    if(context){
      const pages=context.pages();
      const p=pages[0];
      if(p){
        console.error('Auth browser client state:',await p.evaluate(()=>({
          role:document.body.dataset.authRole,
          locked:document.body.classList.contains('auth-locked'),
          userError:document.querySelector('#authUserAddError')?.textContent,
          loginError:document.querySelector('#authLoginError')?.textContent,
          route:location.pathname,
          accountList:document.querySelector('#authUserList')?.textContent?.slice(0,450),
          usersHidden:document.querySelector('#authUsersLayout')?.hidden,
          usersButtonHidden:document.querySelector('#usersBtn')?.hidden
        })).catch(()=>({unavailable:true})));
        // A hung UI account-list fetch can otherwise look like an unrelated
        // menu failure. Compare network access from browser and API context.
        console.error('Auth users HTTP probe:',await p.request.get(new URL('/api/auth/users',p.url()).toString(),
          {timeout:4500}).then(async response=>({
          status:response.status(),preview:(await response.text()).slice(0,180)
        })).catch(error=>({error:String(error).slice(0,220)})));
      }
    }
    throw error;
  }finally{
    await context?.close().catch(()=>{});
    await stopIsolatedController(child,'authentication fixture');
    await fs.rm(rootDir,{recursive:true,force:true}).catch(()=>{});
  }
}

/** The UI fixtures spawn real Node servers. SIGTERM may hang while clearing
 * active SSE or printer streams; always reap child processes after testing. */
async function stopIsolatedController(child,label){
  if(!child)return;
  if(child.exitCode!==null||child.signalCode!==null)return;
  child.kill('SIGTERM');
  await new Promise(resolve=>{
    if(child.exitCode!==null||child.signalCode!==null)return resolve();
    const timer=setTimeout(()=>{
      console.warn('Chromium: forcing exit of '+label+' after graceful shutdown deadline');
      child.kill('SIGKILL');
      resolve();
    },3000);
    child.once('exit',()=>{clearTimeout(timer);resolve();});
  });
}

async function main() {
  const externalUrl=process.env.PFC_BROWSER_TEST_BASE_URL||null;
  const dir=externalUrl?null:await fs.mkdtemp(path.join(os.tmpdir(),'pfc-chromium-'));
  const logs=[],errors=[];
  let processHandle=null,browser=null,page=null;
  try {
    const url=externalUrl||('http://127.0.0.1:'+(await portNumber()));
    if (!externalUrl) {
      processHandle=spawn(process.execPath,['src/server.js'],{
        cwd:root,env:{...process.env,HOST:'127.0.0.1',PORT:url.split(':').at(-1),
          DATA_DIR:path.join(dir,'data'),LOG_DIR:path.join(dir,'logs'),DISCOVERY_SUBNET:'',EMULATOR_NO_DEFAULTS:'1',
          PFC_AUTH_ALLOW_HTTP:'1',PFC_AUTH_REQUIRED:'0'},
        stdio:['ignore','pipe','pipe']
      });
      processHandle.stdout.on('data',(x)=>logs.push(String(x)));
      processHandle.stderr.on('data',(x)=>logs.push(String(x)));
      await waitForController(url,processHandle,logs);
    }
    const response=await fetch(url+'/dashboard-preact.js');
    assert.equal(response.status,200,'frontend bundle must exist: npm run build:frontend');
    assert.match(response.headers.get('content-type')||'',/javascript/,
      'SPA HTML is not a valid Preact bundle');

    browser=await chromium.launch({headless:true,args:process.platform==='linux'?['--no-sandbox']:[]});
    const context=await browser.newContext({viewport:{width:1365,height:900}});
    page=await context.newPage();
    page.on('pageerror',(e)=>errors.push(e.message));
    await queueCompatibilitySmoke(browser,url);
    await printerMapSmoke(browser,url);
    await a1ArtworkSmoke(browser,url);
    await designSystemSmoke(browser,url);
    await dashboardProductionQueueSmoke(browser,url);
    await dashboardBedClearanceLayoutSmoke(browser,url);
    await dashboardPhase3Smoke(browser,url);
    await dashboardCompactTableSmoke(browser,url);
    await workspaceShellSmoke(browser,url);
    await workspaceHeadingSmoke(page,url);
    await sharedTabNavigationSmoke(page,url);
    await maintenanceActionWidthSmoke(page,url);
    await libraryCostSmoke(page,url);
    await libraryCompactTableSmoke(page,url);
    await librarySelectionSmoke(page,url,{ mutateFixture:!externalUrl });
    await libraryPricingSmoke(page,url,{ mutateFixture:!externalUrl });
    await libraryScrollingSmoke(page,url);
    await libraryAvailabilityBadgeSmoke(page,url);
    await routeSmoke(page,url);
    await queueClickSmoke(browser,url);
    await groupEditorSmoke(browser,url);
    if(!externalUrl) await bambuA1Smoke(browser,url);
    if(!externalUrl) await simulatorSseSmoke(browser,url);
    if(!externalUrl) await nativeAuthenticationSmoke(browser);
    assert.deepEqual(errors,[],'browser Javascript errors');
    console.log('Chromium browser regression: PASSED');
  } catch (error) {
    console.error('Chromium regression FAILED:',error.stack||error);
    if (errors.length) console.error('Page errors:',errors);
    if (logs.length) console.error('Server tail:',logs.join('').slice(-3000));
    if (page) {
      await fs.mkdir(path.join(root,'test-artifacts'),{recursive:true});
      await page.screenshot({path:path.join(root,'test-artifacts/browser-failure.png'),fullPage:true}).catch(()=>{});
    }
    process.exitCode=1;
  } finally {
    console.log('Chromium: closing browser and isolated controller');
    if(browser){
      let timer;
      try {
        await Promise.race([
          browser.close(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Chromium browser close timed out')),10000);})
        ]);
      }catch(error){
        process.exitCode=1;
        console.error('Chromium cleanup error:',error.message);
      }finally{clearTimeout(timer);}
    }
    await stopIsolatedController(processHandle,'visual test controller');
    if(dir)await fs.rm(dir,{recursive:true,force:true}).catch(()=>{});
    console.log('Chromium: browser regression cleanup complete');
  }
}

// Standalone smoke-test CLI: an orphaned Chromium transport or SSE socket
// must not make a PASS run appear stuck until the GitHub job times out.
await main();
process.exit(process.exitCode||0);
