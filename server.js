const http = require('http');
const https = require('https');
const url = require('url');

const PORT = process.env.PORT || 8080;
const cache = new Map();
const rateLimits = new Map();

const POS_WORDS = ['good','great','amazing','best','love','awesome','excellent','positive','win','success','fantastic','wonderful','brilliant','happy','joy','super','top','favorite','incredible','perfect','smart','genius','epic','legend','beauty','beautiful','proud','strong','growth','gain','gainz','profit','bullish','moon','hope','excited','glad','nice','cool','right'];
const NEG_WORDS = ['bad','worst','terrible','horrible','hate','awful','poor','failure','fail','negative','loss','lost','sad','angry','mad','stupid','idiot','dump','bearish','crash','crisis','panic','fear','wrong','ugly','sick','pain','hurt','dead','death','risk','danger','warning','fraud','scam','trash','garbage','toxic','suicide','murder','fight'];

function cleanQuery(q) {
  return typeof q === 'string' ? q.trim().slice(0, 80) : '';
}

function analyzeSentiment(texts) {
  let pos = 0, neg = 0;
  for (const t of texts) {
    if (!t) continue;
    const words = t.toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/);
    for (const w of words) {
      if (POS_WORDS.includes(w)) pos++;
      if (NEG_WORDS.includes(w)) neg++;
    }
  }
  const total = pos + neg;
  if (total === 0) return { score: 50, label: 'Neutral' };
  const ratio = (pos / total) * 100;
  let label = 'Balanced';
  if (ratio > 70) label = 'Overly Positive';
  if (ratio < 30) label = 'Overly Negative';
  return { score: Math.round(ratio), label };
}

function fetchApi(endpoint, bodyData) {
  return new Promise((resolve) => {
    const dataStr = JSON.stringify(bodyData);
    const options = {
      hostname: 'api.mindcase.co',
      path: endpoint,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.MINDCASE_API_KEY || ''}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(dataStr)
      }
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            const json = JSON.parse(data);
            resolve(json.data || json.posts || json.tweets || json.videos || []);
          } else {
            resolve(null);
          }
        } catch { resolve(null); }
      });
    });
    req.on('error', () => resolve(null));
    setTimeout(() => { req.destroy(); resolve(null); }, 24000);
    req.write(dataStr);
    req.end();
  });
}

async function getAuditData(q) {
  const hasKey = !!process.env.MINDCASE_API_KEY;
  let tw = null, tk = null, yt = null;
  if (hasKey) {
    [tw, tk, yt] = await Promise.all([
      fetchApi('/v1/data/twitter/tweets/run?wait=true', { params: { query: q, maxResults: 20 } }),
      fetchApi('/v1/data/tiktok/posts/run?wait=true', { params: { searchQueries: q, resultsPerPage: 10 } }),
      fetchApi('/v1/data/youtube/videos/run?wait=true', { params: { query: q, maxResults: 10 } })
    ]);
  }
  if (!tw || !tk || !yt || (tw.length === 0 && tk.length === 0 && yt.length === 0)) {
    return {
      demo: true,
      twitter: [
        { text: `Everyone is talking about ${q}. Incredible breakthrough!`, likes: 1200, views: 15000, url: 'https://twitter.com' },
        { text: `Absolute game changer for ${q}. Bullish sentiment everywhere.`, likes: 850, views: 9000, url: 'https://twitter.com' },
        { text: `Unstoppable momentum for ${q} today.`, likes: 430, views: 5000, url: 'https://twitter.com' }
      ],
      tiktok: [
        { caption: `Why ${q} is taking over FYP! Best thing ever.`, likes: 5400, views: 82000, url: 'https://tiktok.com', author: 'creator1' },
        { caption: `Testing ${q} so you don't have to. So good.`, likes: 3200, views: 45000, url: 'https://tiktok.com', author: 'creator2' },
        { caption: `POV: you finally discovered ${q}.`, likes: 1900, views: 23000, url: 'https://tiktok.com', author: 'creator3' }
      ],
      youtube: [
        { title: `The Truth About ${q} (Must Watch)`, likes: 9800, views: 120000, url: 'https://youtube.com', channel: 'TechLead' },
        { title: `Why ${q} Is Changing Everything`, likes: 6400, views: 89000, url: 'https://youtube.com', channel: 'Reviewer' },
        { title: `Deep Dive into ${q}`, likes: 2100, views: 34000, url: 'https://youtube.com', channel: 'Analyst' }
      ]
    };
  }
  return {
    demo: false,
    twitter: tw.map(x => ({ text: x.tweetText || '', likes: x.likes || 0, views: x.views || 0, url: x.tweetUrl || '#' })),
    tiktok: tk.map(x => ({ caption: x.caption || '', likes: x.likes || 0, views: x.views || 0, url: x.postUrl || '#', author: x.author || '' })),
    youtube: yt.map(x => ({ title: x.title || '', likes: x.likes || 0, views: x.views || 0, url: x.videoUrl || '#', channel: x.channel || '' }))
  };
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');

  if (req.method === 'GET' && parsedUrl.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>EchoAudit — Break Your Feed</title>
<script src="https://api.mindcase.co/badge.js" data-key="7f5b565c1ec8416eba91b45270026828" defer></script>
<style>
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; max-width: 800px; margin: 0 auto; padding: 2rem 1rem; }
h1 { font-size: 2.25rem; margin-bottom: 0.25rem; background: linear-gradient(to right, #38bdf8, #818cf8); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
p.sub { color: #94a3b8; margin-top: 0; }
.card { background: #1e293b; border-radius: 1rem; padding: 1.5rem; margin-bottom: 1.5rem; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); border: 1px solid #334155; }
input[type="text"] { width: calc(100% - 130px); padding: 0.75rem 1rem; border-radius: 0.5rem; border: 1px solid #475569; background: #0f172a; color: #fff; font-size: 1rem; outline: none; }
input[type="text"]:focus { border-color: #38bdf8; }
button { width: 120px; padding: 0.75rem; border-radius: 0.5rem; border: none; background: #38bdf8; color: #0f172a; font-weight: bold; font-size: 1rem; cursor: pointer; transition: background 0.2s; }
button:hover { background: #7dd3fc; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1rem; margin-bottom: 1rem; }
.stat-box { background: #0f172a; padding: 1rem; border-radius: 0.5rem; border: 1px solid #334155; text-align: center; }
.stat-val { font-size: 1.5rem; font-weight: bold; color: #38bdf8; margin-top: 0.25rem; }
.post-item { background: #0f172a; padding: 0.75rem; border-radius: 0.5rem; margin-bottom: 0.5rem; font-size: 0.9rem; border: 1px solid #334155; }
.post-item a { color: #38bdf8; text-decoration: none; }
.post-item a:hover { text-decoration: underline; }
.share-btn { display: inline-block; margin-top: 1rem; padding: 0.5rem 1rem; background: #000; color: #fff; border-radius: 0.5rem; text-decoration: none; font-weight: bold; border: 1px solid #334155; }
footer { text-align: center; color: #64748b; margin-top: 3rem; font-size: 0.875rem; }
.badge { display: inline-block; padding: 0.25rem 0.5rem; border-radius: 0.25rem; font-size: 0.75rem; font-weight: bold; background: #eab308; color: #000; margin-bottom: 1rem; }
.loader { display: none; text-align: center; color: #94a3b8; padding: 2rem; }
</style>
</head>
<body>
<h1>EchoAudit</h1>
<p class="sub">Break Your Feed — Expose algorithmic echo chambers across platforms.</p>

<div class="card">
  <div style="display: flex; gap: 0.5rem;">
    <input type="text" id="queryInput" placeholder="Enter topic (e.g. AI, Crypto, Fitness)..." maxlength="80">
    <button id="auditBtn" onclick="runAudit()">Audit</button>
  </div>
</div>

<div id="loader" class="loader">Analyzing live platform algorithms & echo chambers...</div>

<div id="results" style="display:none;">
  <div id="demoBadge" class="badge" style="display:none;">DEMO MODE (Set MINDCASE_API_KEY for live data)</div>
  
  <div class="card">
    <h2>Audit Summary</h2>
    <div class="grid">
      <div class="stat-box"><div>Echo Score</div><div id="resEcho" class="stat-val">-</div></div>
      <div class="stat-box"><div>Sentiment</div><div id="resSentiment" class="stat-val">-</div></div>
      <div class="stat-box"><div>Total Reach (Views)</div><div id="resViews" class="stat-val">-</div></div>
    </div>
  </div>

  <div class="card">
    <h2>Platform Split</h2>
    <div class="grid" id="resSplit"></div>
  </div>

  <div class="card">
    <h2>Top Echo Posts</h2>
    <div id="resTopPosts"></div>
    <a id="shareX" class="share-btn" target="_blank" rel="noopener">Share on X</a>
  </div>
</div>

<footer>Powered by Mindcase API · Break the Feed badge counts completed audits (bot check + scrambled IP)</footer>

<script>
async function runAudit() {
  const q = document.getElementById('queryInput').value.trim();
  if (!q) return;
  
  window.mindcase?.start();
  document.getElementById('loader').style.display = 'block';
  document.getElementById('results').style.display = 'none';
  document.getElementById('auditBtn').disabled = true;

  try {
    const res = await fetch('/api/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: q })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');

    document.getElementById('loader').style.display = 'none';
    document.getElementById('results').style.display = 'block';

    if (data.demo) {
      document.getElementById('demoBadge').style.display = 'inline-block';
    } else {
      document.getElementById('demoBadge').style.display = 'none';
    }

    document.getElementById('resEcho').textContent = data.echoScore + '/100';
    document.getElementById('resSentiment').textContent = data.sentiment.label + ' (' + data.sentiment.score + '%)';
    document.getElementById('resViews').textContent = data.totalViews.toLocaleString();

    const splitDiv = document.getElementById('resSplit');
    splitDiv.textContent = '';
    for (const [plat, count] of Object.entries(data.platformSplit)) {
      const box = document.createElement('div');
      box.className = 'stat-box';
      const title = document.createElement('div');
      title.textContent = plat.toUpperCase();
      const val = document.createElement('div');
      val.className = 'stat-val';
      val.textContent = count;
      box.appendChild(title);
      box.appendChild(val);
      splitDiv.appendChild(box);
    }

    const postsDiv = document.getElementById('resTopPosts');
    postsDiv.textContent = '';
    data.topPosts.forEach(p => {
      const item = document.createElement('div');
      item.className = 'post-item';
      
      const badge = document.createElement('span');
      badge.style.fontWeight = 'bold';
      badge.textContent = '[' + p.platform.toUpperCase() + '] ';
      item.appendChild(badge);

      const textNode = document.createElement('span');
      textNode.textContent = p.text + ' ';
      item.appendChild(textNode);

      const link = document.createElement('a');
      link.href = p.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = '(View)';
      item.appendChild(link);

      postsDiv.appendChild(item);
    });

    const tweetText = encodeURIComponent('My echo chamber score for "' + q + '" is ' + data.echoScore + '/100 (' + data.sentiment.label + ') via EchoAudit. Break your feed!');
    document.getElementById('shareX').href = 'https://twitter.com/intent/tweet?text=' + tweetText;
    window.mindcase?.finish();

  } catch (err) {
    alert('Error: ' + err.message);
    document.getElementById('loader').style.display = 'none';
  } finally {
    document.getElementById('auditBtn').disabled = false;
  }
}
</script>
</body>
</html>`);
    return;
  }

  if (req.method === 'POST' && parsedUrl.pathname === '/api/audit') {
    const ip = req.socket.remoteAddress || '127.0.0.1';
    const now = Date.now();
    const limitData = rateLimits.get(ip) || { count: 0, reset: now + 60000 };
    if (now > limitData.reset) {
      limitData.count = 0;
      limitData.reset = now + 60000;
    }
    limitData.count++;
    rateLimits.set(ip, limitData);
    if (limitData.count > 10) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Rate limit exceeded (10 req/min)' }));
      return;
    }

    let body = '';
    let bodyLen = 0;
    req.on('data', chunk => {
      bodyLen += chunk.length;
      if (bodyLen > 4096) {
        req.destroy();
        return;
      }
      body += chunk;
    });

    req.on('end', async () => {
      try {
        const json = JSON.parse(body);
        const q = cleanQuery(json.query);
        if (!q) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid query' }));
          return;
        }

        const cacheKey = q.toLowerCase();
        let auditResult;
        const cached = cache.get(cacheKey);
        if (cached && (Date.now() - cached.time < 600000)) {
          auditResult = cached.data;
        } else {
          const raw = await getAuditData(q);
          
          const allTexts = [
            ...raw.twitter.map(x => x.text),
            ...raw.tiktok.map(x => x.caption),
            ...raw.youtube.map(x => x.title)
          ];

          const sentiment = analyzeSentiment(allTexts);
          
          let totalViews = 0;
          raw.twitter.forEach(x => totalViews += x.views);
          raw.tiktok.forEach(x => totalViews += x.views);
          raw.youtube.forEach(x => totalViews += x.views);

          const platformSplit = {
            twitter: raw.twitter.length,
            tiktok: raw.tiktok.length,
            youtube: raw.youtube.length
          };

          const echoScore = Math.abs(sentiment.score - 50) * 2;

          const topPosts = [
            ...raw.twitter.map(x => ({ platform: 'twitter', text: x.text, likes: x.likes, url: x.url })),
            ...raw.tiktok.map(x => ({ platform: 'tiktok', text: x.caption, likes: x.likes, url: x.url })),
            ...raw.youtube.map(x => ({ platform: 'youtube', text: x.title, likes: x.likes, url: x.url }))
          ].sort((a, b) => b.likes - a.likes).slice(0, 5);

          auditResult = {
            demo: raw.demo,
            echoScore,
            sentiment,
            totalViews,
            platformSplit,
            topPosts
          };

          cache.set(cacheKey, { time: Date.now(), data: auditResult });
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(auditResult));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
});

server.listen(PORT);