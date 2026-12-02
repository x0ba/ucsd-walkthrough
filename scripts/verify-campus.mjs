import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CHROME_PATH =
  '/home/daniel/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const OUT_DIR = '/tmp/ucsd-verify';
const PORT = 4175;
const CDP_PORT = 9225;

fs.mkdirSync(OUT_DIR, { recursive: true });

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

  const checkRes = await send('Runtime.evaluate', {
    expression: `(() => {
      const u = window.__ucsd;
      const jGround = u.terrain.getGroundHeight(216.3, -55.3);
      const jTop = u.buildings.getBuildingTopY('jacobs hall');
      const blockedSpawns = [];
      for (const p of (u.stuart?.pieces || [])) {
        if (u.buildings.isInsideAnyBuilding(p.spawnX, p.spawnZ, 0.5)) {
          blockedSpawns.push('stuart:' + p.id);
        }
      }
      for (const z of (u.zones || [])) {
        if (u.buildings.isInsideAnyBuilding(z.spawnX, z.spawnZ, 0.5)) {
          blockedSpawns.push('zone:' + z.id);
        }
      }
      return {
        hasAerialGround: u.terrain.hasAerialGround,
        geiselForumBlocked: u.buildings.isInsideAnyBuilding(0, 28, 0.5),
        epsteinBlocked: u.buildings.isInsideAnyBuilding(410, 207, 0.5),
        jacobsRelHeight: jTop !== null ? +(jTop - jGround).toFixed(1) : null,
        stuartCount: u.stuart?.pieces?.length ?? 0,
        zonesCount: u.zones?.length ?? 0,
        blockedSpawns,
      };
    })()`,
    returnByValue: true,
  });

  const checks = checkRes.result?.value;
  console.log('World checks:', checks);

  const evalJs = async (expression) => {
    await send('Runtime.evaluate', { expression, awaitPromise: true });
  };

  const shot = async (name, js, hideHud = true) => {
    await evalJs(`
      ${js}
      document.getElementById('in-game-hud')?.classList.toggle('photo-hidden', ${hideHud});
      document.getElementById('discovery-toast')?.classList.remove('visible');
    `);
    await new Promise((r) => setTimeout(r, 950));
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const outPath = path.join(OUT_DIR, `${name}.png`);
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    console.log('Captured', outPath);
  };

  await evalJs(`window.__ucsd.enterGame();`);

  // 1. Geisel Library & Baldessari portal from Library Walk (HUD visible)
  await shot(
    '01-geisel-walk',
    `window.__ucsd.player.mode = 'walk';
     window.__ucsd.cameraSys.pitch = -0.06;
     window.__ucsd.teleport(2.4, 72, 0.02);`,
    false,
  );

  // 2. Geisel aerial view showing H-penthouse, 16 flared piers, Snake Path & Garden of Eden
  await shot(
    '02-geisel-aerial',
    `window.__ucsd.teleport(95, 58, 0.85);
     window.__ucsd.player.mode = 'glide';
     window.__ucsd.player.position.y += 28;
     window.__ucsd.cameraSys.pitch = 0.28;
     window.__ucsd.cameraSys.snapToGame(window.__ucsd.player, window.__ucsd.terrain);`,
  );

  // 3. Library Walk, Price Center warm masonry, Cascading Granite Fountain & King Triton
  await shot(
    '03-library-walk-price',
    `window.__ucsd.player.mode = 'walk';
     window.__ucsd.cameraSys.pitch = 0.04;
     window.__ucsd.teleport(3.5, 195, -0.52);`,
  );

  // 4. Sun God Lawn with upgraded helical vines, grounded trees & Muir brutalist concrete
  await shot(
    '04-sun-god',
    `window.__ucsd.cameraSys.pitch = -0.06;
     window.__ucsd.teleport(-182, 300, 0.72);`,
  );

  // 5. Warren Mall showing Jacobs Hall fluted concrete + Fallen Star SW cantilever + Bear
  await shot(
    '05-warren-fallen-star',
    `window.__ucsd.cameraSys.pitch = -0.18;
     window.__ucsd.teleport(176, 8, -0.82);`,
  );

  // 6. Fixed hollow terraced Epstein Amphitheater, 3-car Siemens S700 Trolley & DIB
  await shot(
    '06-trolley-epstein',
    `window.__ucsd.player.mode = 'glide';
     window.__ucsd.teleport(382, 272, -1.08);
     window.__ucsd.player.position.y += 24;
     window.__ucsd.cameraSys.pitch = 0.24;
     window.__ucsd.cameraSys.snapToGame(window.__ucsd.player, window.__ucsd.terrain);`,
  );

  // 7. Revelle Plaza Fountain, Urey Hall cerulean tile bands & 60m What Hath God Wrought tower
  await shot(
    '07-revelle-fountain',
    `window.__ucsd.player.mode = 'walk';
     window.__ucsd.cameraSys.pitch = -0.04;
     window.__ucsd.teleport(-280, 738, 0.65);`,
  );

  // 8. RIMAC Arena oriented barrel vault, single-lined RIMAC Field & Triton Track stadium
  await shot(
    '08-rimac-track',
    `window.__ucsd.player.mode = 'glide';
     window.__ucsd.teleport(-120, -680, 0.42);
     window.__ucsd.player.position.y += 28;
     window.__ucsd.cameraSys.pitch = 0.24;
     window.__ucsd.cameraSys.snapToGame(window.__ucsd.player, window.__ucsd.terrain);`,
  );

  // 9. Salk Institute twin brutalist wings, travertine plaza & River of Life toward the Pacific
  await shot(
    '09-salk-institute',
    `window.__ucsd.player.mode = 'walk';
     window.__ucsd.cameraSys.pitch = 0.02;
     window.__ucsd.teleport(-756, -660.7, Math.PI / 2);`,
  );

  // 10. Torrey Pines Gliderport compacted sandstone dirt bluff, sailplanes, cliffs & surf
  await shot(
    '10-coast-gliderport',
    `window.__ucsd.player.mode = 'glide';
     window.__ucsd.teleport(-1080, -900, 1.05);
     window.__ucsd.player.position.y += 24;
     window.__ucsd.cameraSys.pitch = 0.18;
     window.__ucsd.cameraSys.snapToGame(window.__ucsd.player, window.__ucsd.terrain);`,
  );

  // 11. Eighth College towers, Red Shoe & La Jolla Project at exact OSM locations
  await shot(
    '11-eighth-redshoe',
    `window.__ucsd.player.mode = 'walk';
     window.__ucsd.cameraSys.pitch = -0.05;
     window.__ucsd.teleport(-456, 1110, 2.32);`,
  );

  // 12. Triton Night: sparse lit windows, glowing Geisel lantern, Vices & Virtues + Morse beacon
  await shot(
    '12-night-vices-geisel',
    `window.__ucsd.setPreset('night');
     window.__ucsd.player.mode = 'glide';
     window.__ucsd.teleport(195, 72, -0.92);
     window.__ucsd.player.position.y += 12;
     window.__ucsd.cameraSys.pitch = -0.08;
     window.__ucsd.cameraSys.snapToGame(window.__ucsd.player, window.__ucsd.terrain);`,
  );

  console.log('Runtime errors:', runtimeErrors);
  console.log('Console errors:', consoleErrors);
  console.log('Failed requests:', failedRequests);

  ws.close();

  if (
    checks?.hasAerialGround !== false ||
    checks?.geiselForumBlocked ||
    checks?.epsteinBlocked ||
    (checks?.blockedSpawns?.length ?? 0) > 0 ||
    runtimeErrors.length ||
    consoleErrors.length ||
    failedRequests.length
  ) {
    process.exitCode = 1;
  }
} finally {
  chrome.kill();
  srv.kill();
}
