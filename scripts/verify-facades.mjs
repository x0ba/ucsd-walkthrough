import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CHROME_PATH =
  '/home/daniel/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const OUT_DIR = '/tmp/ucsd-verify/facades';
const SHOTS_DIR = path.join(OUT_DIR, 'shots');
const MANIFEST_PATH = path.resolve('.cache/ucsd-sources/wikimedia/facades/manifest.json');
const PORT = 4177;
const CDP_PORT = 9227;

fs.mkdirSync(SHOTS_DIR, { recursive: true });

// 18 street-level unobstructed building facade viewpoints across the entire UCSD campus
const VIEWPOINTS = [
  { id: '01-geisel-library', sx: 1.5, sz: 74, tx: 0.8, tz: -2, pitch: -0.14 },
  { id: '02-price-center', sx: -2, sz: 192, tx: 52, tz: 154, pitch: -0.06 },
  { id: '03-muir-college', sx: -485, sz: 245, tx: -542.7, tz: 227.3, pitch: -0.18 },
  { id: '04-revelle-plaza', sx: -275, sz: 722, tx: -348.8, tz: 623.2, pitch: -0.1 },
  { id: '05-jacobs-fallen-star', sx: 162, sz: 12, tx: 215.5, tz: -55.5, pitch: -0.2 },
  { id: '06-cse-warren', sx: 292, sz: 22, tx: 350.5, tz: -72.2, pitch: -0.12 },
  { id: '07-franklin-antonio-atkinson', sx: 310, sz: -210, tx: 275.4, tz: -152.1, pitch: -0.16 },
  { id: '08-salk-institute', sx: -754, sz: -660.7, tx: -855, tz: -660.7, pitch: -0.05 },
  { id: '09-sixth-ntplln', sx: -358, sz: 12, tx: -397.4, tz: 42, pitch: -0.22 },
  { id: '10-marshall-rwn', sx: -252, sz: -145, tx: -186.1, tz: -157.6, pitch: -0.22 },
  { id: '11-seventh-village', sx: -406, sz: -805, tx: -437.8, tz: -820.2, pitch: -0.22 },
  { id: '12-rimac-rady-sdsc', sx: -258, sz: -608, tx: -324, tz: -630, pitch: -0.08 },
  { id: '13-erc-college', sx: -442, sz: -492, tx: -485, tz: -545, pitch: -0.08 },
  { id: '14-eighth-theatre', sx: -428, sz: 858, tx: -445, tz: 942, pitch: -0.16 },
  { id: '15-dib-trolley-epstein', sx: 445, sz: 245, tx: 505, tz: 205, pitch: -0.1 },
  { id: '16-sme-prebys-center', sx: 228, sz: 280, tx: 273, tz: 346.4, pitch: -0.1 },
  { id: '17-med-brf2-tata', sx: 202, sz: 695, tx: 248, tz: 740, pitch: -0.16 },
  { id: '18-east-health-jacobs-med', sx: 965, sz: 452, tx: 1045.9, tz: 387.7, pitch: -0.16 },
];

const srv = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
  stdio: 'ignore',
});

await new Promise((r) => setTimeout(r, 1500));

const chrome = spawn(
  CHROME_PATH,
  [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    '--window-size=1280,720',
    '--use-gl=angle',
    '--use-angle=swiftshader-webgl',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    `http://127.0.0.1:${PORT}/`,
  ],
  { stdio: 'ignore' },
);

try {
  let wsUrl = null;
  for (let i = 0; i < 45; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!wsUrl) throw new Error('Could not connect to headless Chrome CDP');

  const ws = new WebSocket(wsUrl);
  await new Promise((res) => ws.addEventListener('open', res));

  let seq = 1;
  const pending = new Map();
  const runtimeErrors = [];
  const consoleErrors = [];
  const failedRequests = [];

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      runtimeErrors.push(msg.params.exceptionDetails?.text || 'Runtime exception');
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      const txt = msg.params.args?.map((a) => a.value ?? a.description ?? '').join(' ');
      consoleErrors.push(txt || 'console.error');
    } else if (msg.method === 'Network.responseReceived') {
      const { url, status } = msg.params.response;
      if (status >= 400 && url.startsWith(`http://127.0.0.1:${PORT}`)) {
        failedRequests.push(`${status} ${url}`);
      }
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = seq++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');

  for (let i = 0; i < 80; i++) {
    const r = await send('Runtime.evaluate', {
      expression: 'Boolean(window.__ucsd)',
      returnByValue: true,
    });
    if (r.result?.value) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  await new Promise((r) => setTimeout(r, 1500));

  const evalJs = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    return res.result?.value;
  };

  await evalJs(`
    window.__ucsd.enterGame();
    window.__ucsd.setPreset('noon');
    window.__ucsd.player.mode = 'walk';
    window.__ucsd.cameraSys.perspective = 'first';
    document.getElementById('in-game-hud')?.classList.add('photo-hidden');
  `);

  for (const vp of VIEWPOINTS) {
    const yaw = Math.atan2(-(vp.tx - vp.sx), -(vp.tz - vp.sz));
    const check = await evalJs(`(() => {
      const u = window.__ucsd;
      let sx = ${vp.sx};
      let sz = ${vp.sz};
      const blocked = u.buildings.isInsideAnyBuilding(sx, sz, 0.8);
      if (blocked) {
        for (let r = 4; r <= 32 && u.buildings.isInsideAnyBuilding(sx, sz, 0.8); r += 4) {
          for (let a = 0; a < 12; a++) {
            const ang = (a / 12) * Math.PI * 2;
            const nx = ${vp.sx} + Math.cos(ang) * r;
            const nz = ${vp.sz} + Math.sin(ang) * r;
            if (!u.buildings.isInsideAnyBuilding(nx, nz, 0.8)) {
              sx = nx; sz = nz; break;
            }
          }
        }
      }
      u.cameraSys.pitch = ${vp.pitch};
      u.teleport(sx, sz, ${yaw});
      document.getElementById('in-game-hud')?.classList.add('photo-hidden');
      document.getElementById('discovery-toast')?.classList.remove('visible');
      return { blocked, sx, sz };
    })()`);
    if (check?.blocked) {
      console.log(`Nudged blocked camera ${vp.id} -> (${check.sx.toFixed(1)}, ${check.sz.toFixed(1)})`);
    }
    await new Promise((r) => setTimeout(r, 700));
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const outPath = path.join(SHOTS_DIR, `${vp.id}.png`);
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    console.log('Captured facade shot:', outPath);
  }

  // Generate 6 side-by-side HTML -> PNG comparison sheets (3 districts per sheet)
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'));
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1260,
    deviceScaleFactor: 1,
    mobile: false,
  });

  for (let sheetIdx = 0; sheetIdx < 6; sheetIdx++) {
    const slice = VIEWPOINTS.slice(sheetIdx * 3, sheetIdx * 3 + 3);
    const rowsHtml = slice
      .map((vp) => {
        const entry = manifest[vp.id] || { label: vp.id, photos: [] };
        const photo = entry.photos?.[0];
        const wmSrc = photo && fs.existsSync(photo.file)
          ? `data:image/jpeg;base64,${fs.readFileSync(photo.file).toString('base64')}`
          : '';
        const simPath = path.join(SHOTS_DIR, `${vp.id}.png`);
        const simSrc = `data:image/png;base64,${fs.readFileSync(simPath).toString('base64')}`;
        const wmTitle = photo ? photo.title.replace(/^File:/, '') : 'No reference image';
        return `
          <div class="row">
            <div class="hdr">
              <span class="badge">${vp.id}</span>
              <span class="title">${entry.label}</span>
              <span class="meta">Ref: ${wmTitle} · Cam (${vp.sx}, ${vp.sz})</span>
            </div>
            <div class="cols">
              <div class="cell">
                <div class="tag ref">REAL WIKIMEDIA GROUND PHOTO</div>
                ${wmSrc ? `<img src="${wmSrc}"/>` : '<div class="missing">Missing</div>'}
              </div>
              <div class="cell">
                <div class="tag sim">3D STREET-LEVEL RENDER</div>
                <img src="${simSrc}"/>
              </div>
            </div>
          </div>`;
      })
      .join('\n');

    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { background: #10151c; color: #f2f5f8; font-family: Inter, system-ui, sans-serif; padding: 14px; width: 1440px; height: 1260px; display: flex; flex-direction: column; gap: 12px; }
      .row { background: #18202b; border: 1px solid #2b3848; border-radius: 10px; padding: 10px 12px; flex: 1; display: flex; flex-direction: column; gap: 8px; overflow: hidden; }
      .hdr { display: flex; align-items: center; gap: 10px; font-size: 14px; }
      .badge { background: #00629b; color: #ffcd00; font-weight: 700; padding: 2px 8px; border-radius: 5px; font-size: 12px; }
      .title { font-weight: 700; font-size: 15px; }
      .meta { margin-left: auto; color: #9db0c4; font-size: 12px; max-width: 620px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; flex: 1; min-height: 0; }
      .cell { position: relative; background: #0b0f14; border-radius: 7px; overflow: hidden; display: flex; align-items: center; justify-content: center; }
      .cell img { width: 100%; height: 100%; object-fit: cover; }
      .tag { position: absolute; top: 8px; left: 8px; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 4px; letter-spacing: 0.4px; }
      .tag.ref { background: rgba(16, 120, 74, 0.9); color: #fff; }
      .tag.sim { background: rgba(0, 98, 155, 0.9); color: #ffcd00; }
    </style></head><body>${rowsHtml}</body></html>`;

    const htmlPath = path.join(OUT_DIR, `sheet_${sheetIdx + 1}.html`);
    fs.writeFileSync(htmlPath, html);
    await send('Page.navigate', { url: `file://${htmlPath}` });
    await new Promise((r) => setTimeout(r, 400));
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const sheetPng = path.join(OUT_DIR, `sheet_${sheetIdx + 1}.png`);
    fs.writeFileSync(sheetPng, Buffer.from(data, 'base64'));
    console.log('Generated comparison sheet:', sheetPng);
  }

  console.log('Runtime errors:', runtimeErrors);
  console.log('Console errors:', consoleErrors);
  console.log('Failed requests:', failedRequests);

  ws.close();
  if (runtimeErrors.length || consoleErrors.length || failedRequests.length) {
    process.exitCode = 1;
  }
} finally {
  chrome.kill();
  srv.kill();
}
