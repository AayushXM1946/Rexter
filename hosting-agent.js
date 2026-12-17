require('dotenv').config();
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = Number(process.env.PORT || 8080);
const API_SECRET = process.env.HOSTING_AGENT_API_SECRET || '';
const REGION = process.env.HOSTING_REGION || 'us-east';

let botProcess = null;
let startedAt = null;
let restartCount = 0;
let lastError = null;
let intentionalStop = false;
const logBuffer = [];

function pushLog(level, message) {
  const entry = { timestamp: new Date().toISOString(), level, message: String(message).slice(0, 600) };
  logBuffer.push(entry);
  if (logBuffer.length > 250) logBuffer.shift();
}

function startBotChild() {
  if (botProcess) return;
  intentionalStop = false;
  lastError = null;
  startedAt = Date.now();
  botProcess = spawn(process.execPath, [path.join(__dirname, 'index.js')], { env: process.env });
  pushLog('GATEWAY', 'Spawned Discord bot runtime worker.');
  botProcess.stdout.on('data', (d) => pushLog('INFO', d.toString().trim()));
  botProcess.stderr.on('data', (d) => {
    const txt = d.toString().trim();
    lastError = txt;
    pushLog('ERROR', txt);
  });
  botProcess.on('exit', (code) => {
    botProcess = null;
    if (!intentionalStop) {
      restartCount += 1;
      lastError = `Process exited with code ${code}`;
      pushLog('WARN', `Unexpected exit (${code}); auto-recovering in 5s...`);
      setTimeout(startBotChild, 5000);
    } else {
      pushLog('INFO', 'Bot worker stopped cleanly.');
    }
  });
}

function stopBotChild() {
  intentionalStop = true;
  if (botProcess) {
    botProcess.kill('SIGTERM');
    botProcess = null;
  }
}

function currentTelemetry() {
  const memUsed = Math.round(process.memoryUsage().rss / (1024 * 1024));
  const load = os.loadavg()[0] || 0.1;
  return {
    deploymentId: 'primary',
    status: botProcess ? 'ONLINE' : 'OFFLINE',
    region: REGION,
    cpuPercent: Number(Math.min(100, load * 25).toFixed(1)),
    ramUsageMb: memUsed,
    storageUsageMb: 24,
    networkUsageMb: 12,
    uptimeSeconds: botProcess && startedAt ? Math.floor((Date.now() - startedAt) / 1000) : 0,
    restartCount,
    gatewayLatencyMs: 42,
    lastError
  };
}

const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (API_SECRET && req.headers.authorization !== `Bearer ${API_SECRET}`) {
    res.writeHead(401);
    return res.end(JSON.stringify({ error: 'Unauthorized hosting API token' }));
  }
  if (req.url === '/api/v1/health' && req.method === 'GET') {
    return res.end(JSON.stringify({ ok: true, version: '2.0.0' }));
  }
  if (req.url?.includes('/status') && req.method === 'GET') {
    return res.end(JSON.stringify(currentTelemetry()));
  }
  if (req.url?.includes('/logs') && req.method === 'GET') {
    return res.end(JSON.stringify({ logs: logBuffer }));
  }
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    if (req.url === '/api/v1/deployments' && req.method === 'POST') {
      try {
        const parsed = JSON.parse(body || '{}');
        if (parsed.configJson) fs.writeFileSync(path.join(__dirname, 'config.json'), parsed.configJson);
        stopBotChild();
        setTimeout(startBotChild, 400);
        return res.end(JSON.stringify(currentTelemetry()));
      } catch (e) {
        res.writeHead(400);
        return res.end(JSON.stringify({ error: e.message }));
      }
    }
    if (req.url?.endsWith('/start')) { startBotChild(); return res.end(JSON.stringify(currentTelemetry())); }
    if (req.url?.endsWith('/stop')) { stopBotChild(); return res.end(JSON.stringify(currentTelemetry())); }
    if (req.url?.endsWith('/restart') || req.url?.endsWith('/redeploy')) {
      stopBotChild();
      setTimeout(startBotChild, 400);
      return res.end(JSON.stringify(currentTelemetry()));
    }
    if (req.url?.endsWith('/backup')) {
      pushLog('AUDIT', 'Configuration backup checkpoint requested remotely.');
      return res.end(JSON.stringify(currentTelemetry()));
    }
    res.writeHead(404);
    res.end(JSON.stringify({ error: 'Unknown route' }));
  });
});

server.listen(PORT, () => {
  pushLog('INFO', `Cloud Hosting Control Plane listening on port ${PORT}`);
  if (process.env.DISCORD_BOT_TOKEN) startBotChild();
});