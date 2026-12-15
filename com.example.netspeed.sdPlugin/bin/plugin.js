'use strict';
const WebSocket = require('ws');
const { spawn } = require('child_process');
const { buildSvg } = require('./render');

const argv = process.argv.slice(2);
const args = {};
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^-+/, '')] = argv[i + 1];
const { port, pluginUUID, registerEvent } = args;

const DEFAULTS = {
  mode: 'both',        // both | download | upload
  adapter: 'auto',     // auto = alle physischen Adapter, sonst Adaptername
  unit: 'bytes',       // bytes | bits
  base: '1000',        // 1000 | 1024
  dlColor: '#2ecc71',
  ulColor: '#ff9f1a',
  bgColor: '#000000',
  arrows: true,
  cycle: false         // Tastendruck wechselt Anzeige
};

const instances = new Map();
let prev = null;
let rates = null;     // { auto:{rx,tx}, byName:{name:{rx,tx}} }
let adapterNames = [];

const ws = new WebSocket(`ws://127.0.0.1:${port}`);
const send = (o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };

ws.on('open', () => {
  send({ event: registerEvent, uuid: pluginUUID });
  startSampler();
});
ws.on('close', () => process.exit(0));

ws.on('message', (raw) => {
  let m; try { m = JSON.parse(raw); } catch { return; }
  switch (m.event) {
    case 'willAppear':
    case 'didReceiveSettings':
      instances.set(m.context, { ...DEFAULTS, ...((m.payload && m.payload.settings) || {}) });
      if (m.event === 'willAppear') send({ event: 'setTitle', context: m.context, payload: { title: '', target: 0 } });
      render(m.context);
      break;
    case 'willDisappear':
      instances.delete(m.context);
      break;
    case 'propertyInspectorDidAppear':
      send({ event: 'sendToPropertyInspector', action: m.action, context: m.context, payload: { adapters: adapterNames } });
      break;
    case 'keyDown': {
      const st = instances.get(m.context);
      if (st && st.cycle) {
        const order = ['both', 'download', 'upload'];
        st.mode = order[(order.indexOf(st.mode) + 1) % 3];
        send({ event: 'setSettings', context: m.context, payload: st });
        render(m.context);
      }
      break;
    }
  }
});

function render(context) {
  const st = instances.get(context);
  if (!st) return;
  let r = null;
  if (rates) r = st.adapter === 'auto' ? rates.auto : (rates.byName[st.adapter] || { rx: 0, tx: 0 });
  const svg = buildSvg(r, st);
  send({
    event: 'setImage', context,
    payload: { image: 'data:image/svg+xml;charset=utf8,' + encodeURIComponent(svg), target: 0 }
  });
}

// ---- Sampler: ein dauerhaft laufender PowerShell-Prozess, liest Windows-Zaehler ----
const PS_SCRIPT = `
$ProgressPreference = 'SilentlyContinue'
while ($true) {
  try {
    $ad = @(Get-NetAdapter | Where-Object { $_.Status -eq 'Up' })
    $st = @(Get-NetAdapterStatistics)
    $o = @(foreach ($a in $ad) {
      $s = $st | Where-Object { $_.Name -eq $a.Name } | Select-Object -First 1
      if ($s) { [pscustomobject]@{ n = [string]$a.Name; hw = [bool]$a.HardwareInterface; rx = [double]$s.ReceivedBytes; tx = [double]$s.SentBytes } }
    })
    $t = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $json = ConvertTo-Json -InputObject ([pscustomobject]@{ t = $t; a = $o }) -Compress -Depth 4
    [Console]::Out.WriteLine($json)
    [Console]::Out.Flush()
  } catch { }
  Start-Sleep -Milliseconds 700
}
`;

let ps = null;
function startSampler() {
  const enc = Buffer.from(PS_SCRIPT, 'utf16le').toString('base64');
  ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], { windowsHide: true });
  let buf = '';
  ps.stdout.on('data', (d) => {
    buf += d.toString();
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onSample(line);
    }
  });
  ps.on('error', () => {});
  ps.on('exit', () => setTimeout(startSampler, 3000));
}
process.on('exit', () => { try { ps && ps.kill(); } catch {} });

function onSample(line) {
  let d; try { d = JSON.parse(line); } catch { return; }
  const list = Array.isArray(d.a) ? d.a : (d.a ? [d.a] : []);
  const cur = { t: d.t, map: {} };
  for (const x of list) cur.map[x.n] = x;
  adapterNames = list.map((x) => x.n);

  if (prev) {
    const dt = (cur.t - prev.t) / 1000;
    if (dt > 0) {
      const byName = {};
      let hwRx = 0, hwTx = 0, allRx = 0, allTx = 0, hwCount = 0;
      for (const x of list) {
        const p = prev.map[x.n];
        const rx = p ? Math.max(0, (x.rx - p.rx) / dt) : 0;
        const tx = p ? Math.max(0, (x.tx - p.tx) / dt) : 0;
        byName[x.n] = { rx, tx };
        allRx += rx; allTx += tx;
        if (x.hw) { hwRx += rx; hwTx += tx; hwCount++; }
      }
      rates = { byName, auto: hwCount ? { rx: hwRx, tx: hwTx } : { rx: allRx, tx: allTx } };
      for (const ctx of instances.keys()) render(ctx);
    }
  }
  prev = cur;
}
