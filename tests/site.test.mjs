import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const pages=['index.html','about/index.html','robots-in-action/index.html','contact/index.html','privacy/index.html','404.html'];
test('Every generated page has one main heading and valid local assets and navigation',async()=>{
for(const page of pages){const html=await readFile(`dist/${page}`,'utf8');assert.equal((html.match(/<h1[ >]/g)||[]).length,1,page);for(const [,href] of html.matchAll(/(?:href|src)="(\/[^"?#]*)(?:[?#][^"]*)?"/g)){const file=resolve('dist','.'+href+(href.endsWith('/')?'index.html':''));assert.ok((await stat(file)).isFile(),`${page}: ${href}`);}}
});
test('Both robot options are actual options and contact remains explicit about sending',async()=>{const html=await readFile('dist/contact/index.html','utf8');assert.match(html,/<option value="r1">Unitree R1 Air<\/option>/);assert.match(html,/<option value="g1">Unitree G1 EDU U9<\/option>/);assert.doesNotMatch(html,/<\/option\s/);assert.match(html,/Nothing is sent or booked/);assert.match(html,/Copying a brief does not send it/);});
test('Gallery does not invent client deployments when content is empty',async()=>{const html=await readFile('dist/robots-in-action/index.html','utf8');assert.match(html,/There are no client stories published yet/);assert.doesNotMatch(html,/<video/);});
test('Preview stays out of search and uses no external scripts',async()=>{for(const page of pages){const html=await readFile(`dist/${page}`,'utf8');assert.match(html,/noindex,nofollow/);assert.doesNotMatch(html,/<script[^>]*src="https?:/);}});
test('Robot renders directly in canvas with continuous live motion',async()=>{const html=await readFile('dist/index.html','utf8');assert.match(html,/<canvas id="robot-canvas"/);assert.doesNotMatch(html,/<iframe|spline-shell/);const scene=await readFile('robot-scene.mjs','utf8');assert.ok(scene.includes('@splinetool/runtime')||scene.includes('spline'));const headers=await readFile('dist/_headers','utf8');assert.match(headers,/frame-src 'none'/);});
test('About page renders team introductions cleanly and navigation includes /about/',async()=>{const html=await readFile('dist/about/index.html','utf8');assert.match(html,/class="team-grid"/);assert.match(html,/class="team-card"/);const home=await readFile('dist/index.html','utf8');assert.match(home,/href="\/about\/"/);});
test('Only the homepage loads the 3D code and its entry file stays small',async()=>{for(const page of pages){const html=await readFile(`dist/${page}`,'utf8');(page==='index.html'?assert.match:assert.doesNotMatch)(html,/src="\/scene\.js"/,page);}assert.ok((await stat('dist/scene.js')).size<50_000,'scene.js should load Spline on demand, not bundle it');});
test('Robot scene, helpers and still image are self-hosted',async()=>{for(const file of ['robot.splinecode','robot-poster.webp','spline/bevel.wasm','spline/process.wasm'])assert.ok((await stat(`dist/assets/${file}`)).isFile(),file);const headers=await readFile('dist/_headers','utf8');assert.doesNotMatch(headers,/https:\/\//);});
test('Every page has one decorative mesh and motion controls', async () => {
  for (const page of pages) {
    const html = await readFile('dist/' + page, 'utf8');
    assert.equal(html.split('<canvas id="mesh" aria-hidden="true">').length, 2, page);
    assert.match(html, /class="motion-switch"/);
  }
  const css = await readFile('dist/style.css', 'utf8');
  assert.doesNotMatch(css, /matrix[.]svg|circuit-flow/);
  assert.match(css, /motion-running #mesh\{animation-play-state:running/);
  assert.match(css, /#mesh\{[^}]*pointer-events:none/);
  assert.match(await readFile('dist/scene.js', 'utf8'), /[.]setGlobalEvents\(/);
});

test('Hero controls stay outside the animated projection and all effect assets ship', async () => {
  const html = await readFile('dist/index.html', 'utf8');
  assert.match(html, /class="scan"[^>]*><\/div><\/div><div class="hero-controls">/);
  assert.match(html, /id="scene-settings"[^>]*aria-expanded="false" aria-controls="scene-options"/);
  const panel = html.match(/<div id="scene-options" hidden>(.*?)<\/div>/)[1];
  assert.match(panel, /id="start-robot"/);
  assert.match(panel, /id="effects-level"/);
  assert.match(panel, /id="motion-toggle"/);
  const css = await readFile('dist/style.css', 'utf8');
  assert.ok(css.includes('/assets/orbit.svg'));
  assert.ok((await stat('dist/assets/orbit.svg')).size < 4096);
});
