/**
 * Static Programmatic SEO Website Builder (Zero external npm dependencies)
 * Builds:
 *   - dist/index.html (Main Interactive Checker)
 *   - dist/models/<model>/index.html (Dedicated Model VRAM & GPU Tables)
 *   - dist/check/<model>-on-<hw>/index.html (300+ Long-Tail Google Search Buyer Pages + FAQ Rich Schema)
 *   - dist/sitemap.xml & dist/robots.txt
 */
const fs = require('fs');
const path = require('path');
const Engine = require('./engine.js');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const models = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/models.json'), 'utf8'));
const hardware = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/hardware.json'), 'utf8'));

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderTopbar(relRoot) {
  return `
  <header class="topbar">
    <div class="container topbar-inner">
      <a class="brand" href="${relRoot}index.html">
        <span class="brand-icon">AI</span>
        <span>${escapeHtml(config.siteName)}</span>
      </a>
      <div class="topbar-right">
        <span style="color:#94a3b8;">Local Store:</span>
        <select id="store-select" class="store-select" aria-label="Select Regional Store">
          <option value="US">[US] Amazon.com (Global)</option>
          <option value="IN">[IN] Amazon.in (India)</option>
          <option value="UK">[UK] Amazon.co.uk (UK)</option>
          <option value="CA">[CA] Amazon.ca (Canada)</option>
          <option value="DE">[DE] Amazon.de (Europe)</option>
          <option value="AU">[AU] Amazon.com.au (Australia)</option>
        </select>
      </div>
    </div>
  </header>`;
}

function renderCheckerWidget(selectedModelId, selectedHwId) {
  const quickModels = models.filter(m => m.trending).slice(0, 5);
  const quickHws = hardware.filter(h => h.popular).slice(0, 5);

  return `
  <section class="checker-shell" id="checker">
    <div class="selector-grid">
      <div class="field-group">
        <label for="model-select">
          <span>1. Choose AI Model</span>
          <span style="color:#818cf8; font-size:11px;">${models.length} Trending Models</span>
        </label>
        <select id="model-select" class="big-select">
          ${models.map(m => `
            <option value="${escapeHtml(m.id)}"${m.id === selectedModelId ? ' selected' : ''}>
              ${escapeHtml(m.name)} (${m.paramsB}B • ${escapeHtml(m.category)})
            </option>
          `).join('')}
        </select>
        <div class="quick-pills">
          ${quickModels.map(m => `
            <button type="button" class="pill-btn" data-pick-model="${escapeHtml(m.id)}">${escapeHtml(m.name.split(' (')[0])}</button>
          `).join('')}
        </div>
      </div>

      <div class="field-group">
        <label for="hw-select">
          <span>2. Your GPU / Mac / Laptop</span>
          <button type="button" class="detect-btn" id="detect-gpu-btn">⚡ Auto-Detect My Device</button>
        </label>
        <select id="hw-select" class="big-select">
          ${hardware.map(h => `
            <option value="${escapeHtml(h.id)}"${h.id === selectedHwId ? ' selected' : ''}>
              ${escapeHtml(h.name)} — ${h.vramGB}GB ${h.unifiedMemory ? 'Unified' : 'VRAM'}
            </option>
          `).join('')}
        </select>
        <div class="quick-pills">
          ${quickHws.map(h => `
            <button type="button" class="pill-btn" data-pick-hw="${escapeHtml(h.id)}">${escapeHtml(h.shortName)}</button>
          `).join('')}
        </div>
      </div>
    </div>

    <div id="verdict-root">
      <noscript>Please enable JavaScript to use the live interactive speed &amp; VRAM calculator.</noscript>
    </div>
  </section>`;
}

function renderDataScript(relRoot, initialModelId, initialHwId) {
  const payload = JSON.stringify({
    models,
    hardware,
    config,
    initialModelId,
    initialHwId
  });
  return `
  <script>window.__AI_CHECKER_DATA__ = ${payload};</script>
  <script src="${relRoot}assets/engine.js"></script>
  <script src="${relRoot}assets/app.js"></script>`;
}

function renderFooter(relRoot) {
  const today = new Date().toISOString().slice(0, 10);
  return `
  <footer class="site-footer">
    <div class="container">
      <p><strong>${escapeHtml(config.siteName)}</strong> — Auto-updated daily from public Hugging Face model specs (Last build: ${today}).</p>
      <p style="margin-top:6px;">Memory numbers include 4-bit/8-bit GGUF weights + 8K context KV cache overhead. Some outbound links are partner links that support this free ad-free tool at zero extra cost to you.</p>
      <p style="margin-top:8px;"><a href="${relRoot}index.html">Home Calculator</a> • <a href="${relRoot}sitemap.xml">Sitemap</a></p>
    </div>
  </footer>`;
}

// 1. Clean & prepare dist/assets
ensureDir(path.join(DIST, 'assets'));
fs.copyFileSync(path.join(ROOT, 'src/styles.css'), path.join(DIST, 'assets/styles.css'));
fs.copyFileSync(path.join(ROOT, 'scripts/engine.js'), path.join(DIST, 'assets/engine.js'));
fs.copyFileSync(path.join(ROOT, 'src/app.js'), path.join(DIST, 'assets/app.js'));

const sitemapUrls = [];
const baseUrl = (config.siteUrl || 'https://example.com').replace(/\/+$/, '');

// Popular hardware subset used for high-intent programmatic SEO pages (17 most-searched devices x all models = 340+ pages)
const popularHardware = hardware.filter(h => h.popular);

// 2. Build Homepage (dist/index.html)
{
  const featuredChecks = [];
  const topModels = models.slice(0, 6);
  const topGpus = popularHardware.slice(0, 4);
  for (const m of topModels) {
    for (const h of topGpus.slice(0, 2)) {
      const ev = Engine.evaluateMatch(m, h);
      featuredChecks.push({ m, h, ev, slug: `${m.id}-on-${h.id}` });
    }
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(config.siteName)} — Free Local AI VRAM, RAM &amp; GPU Speed Calculator</title>
  <meta name="description" content="Check in 1 click if your GPU, Laptop, or Apple Silicon Mac can run DeepSeek-R1, Qwen3, Llama 3.3/4, Gemma 3, FLUX, and Wan Video locally—with exact VRAM math and tokens/sec speed.">
  <link rel="canonical" href="${baseUrl}/">
  <link rel="stylesheet" href="./assets/styles.css">
</head>
<body>
  ${renderTopbar('./')}
  <main class="container">
    <section class="hero">
      <div class="live-pill"><span class="pulse-dot"></span> Auto-Updated Nightly from Hugging Face</div>
      <h1>Can My Computer Run This AI Model?</h1>
      <p>Pick any trending open-source AI model and your GPU or Mac below to check exact VRAM needed, estimated speed (tokens/sec), and the fastest way to run it.</p>
    </section>

    ${renderCheckerWidget(models[0].id, hardware[1].id)}

    <section class="section-block">
      <h2>Trending AI Models — VRAM &amp; Hardware Guides</h2>
      <div class="link-grid">
        ${models.map(m => {
          const req = Engine.calcModelRequirements(m);
          return `
          <a class="link-card" href="./models/${encodeURIComponent(m.id)}/index.html">
            <div class="link-card-title">${escapeHtml(m.name)}</div>
            <div class="link-card-sub">Needs <strong>${req.q4} GB</strong> (4-bit) • ${escapeHtml(m.category)}</div>
          </a>`;
        }).join('')}
      </div>
    </section>

    <section class="section-block">
      <h2>Most Searched PC &amp; Mac Compatibility Checks</h2>
      <div class="link-grid">
        ${featuredChecks.map(fc => `
          <a class="link-card" href="./check/${encodeURIComponent(fc.slug)}/index.html">
            <div class="link-card-title">Can ${escapeHtml(fc.h.shortName)} run ${escapeHtml(fc.m.name)}?</div>
            <div class="link-card-sub">${escapeHtml(fc.ev.badgeText)} • Needs ${fc.ev.req.q4}GB vs ${fc.h.vramGB}GB</div>
          </a>
        `).join('')}
      </div>
    </section>

    <section class="section-block">
      <h2>How Local AI Memory (VRAM) Works — In Simple Words</h2>
      <div class="faq-item">
        <h3>Why does an AI model fail or run painfully slow on my laptop?</h3>
        <p>Local AI models must fit entirely inside fast graphics memory (VRAM) or Apple Unified Memory to generate text and images quickly. When a model is even 2GB larger than your VRAM, it spills onto regular system RAM—dropping speed by 5x to 10x—or crashes outright.</p>
      </div>
      <div class="faq-item">
        <h3>What is the cheapest way to run 32B, 70B, or Video AI models without buying a $2,000 GPU?</h3>
        <p>Renting an on-demand Cloud GPU (like an RTX 4090 24GB or A40 48GB) costs around $0.29–$0.59 per hour with Ollama and WebUI pre-installed. You can run heavy coding, reasoning, or video sessions for a few hours for less than the price of a coffee.</p>
      </div>
    </section>
  </main>
  ${renderFooter('./')}
  ${renderDataScript('./', models[0].id, hardware[1].id)}
</body>
</html>`;

  fs.writeFileSync(path.join(DIST, 'index.html'), html, 'utf8');
  sitemapUrls.push(`${baseUrl}/`);
}

// 3. Build Dedicated Model Pages (dist/models/<id>/index.html)
for (const model of models) {
  const dir = path.join(DIST, 'models', model.id);
  ensureDir(dir);
  const req = Engine.calcModelRequirements(model);

  const rowsHtml = hardware.map(hw => {
    const ev = Engine.evaluateMatch(model, hw);
    const col = ev.status === 'CAN_RUN' ? '#34d399' : ev.status === 'TIGHT_OFFLOAD' ? '#fbbf24' : '#fb7185';
    const hasCheckPage = popularHardware.some(ph => ph.id === hw.id);
    const hwLink = hasCheckPage
      ? `<a href="../../check/${encodeURIComponent(model.id + '-on-' + hw.id)}/index.html">${escapeHtml(hw.name)}</a>`
      : escapeHtml(hw.name);
    return `
      <tr>
        <td><strong>${hwLink}</strong></td>
        <td>${hw.vramGB} GB</td>
        <td style="color:${col}; font-weight:700;">${escapeHtml(ev.badgeText)}</td>
        <td>${escapeHtml(ev.speedLabel)}</td>
      </tr>`;
  }).join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(model.name)} VRAM Requirements, GPU Benchmark &amp; Speed Checker</title>
  <meta name="description" content="How much VRAM and RAM do you need for ${escapeHtml(model.name)}? Requires ${req.q4}GB in 4-bit (Q4_K_M) or ${req.q8}GB in 8-bit. Test 30+ GPUs and Macs instantly.">
  <link rel="canonical" href="${baseUrl}/models/${encodeURIComponent(model.id)}/">
  <link rel="stylesheet" href="../../assets/styles.css">
</head>
<body>
  ${renderTopbar('../../')}
  <main class="container">
    <section class="hero" style="padding-bottom:18px;">
      <div class="live-pill">${escapeHtml(model.creator)} • ${escapeHtml(model.category)}</div>
      <h1>${escapeHtml(model.name)} — System &amp; VRAM Requirements</h1>
      <p>${escapeHtml(model.summary)}</p>
    </section>

    ${renderCheckerWidget(model.id, hardware[1].id)}

    <section class="section-block">
      <h2>Full GPU &amp; Apple Silicon Compatibility Table for ${escapeHtml(model.name)}</h2>
      <div style="overflow-x:auto;">
        <table class="compat-table">
          <thead>
            <tr>
              <th>GPU / Mac / Laptop</th>
              <th>Usable Memory</th>
              <th>Compatibility Verdict</th>
              <th>Estimated Speed</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    </section>
  </main>
  ${renderFooter('../../')}
  ${renderDataScript('../../', model.id, hardware[1].id)}
</body>
</html>`;

  fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
  sitemapUrls.push(`${baseUrl}/models/${encodeURIComponent(model.id)}/`);
}

// 4. Build High-Intent Long-Tail Match Pages (dist/check/<model>-on-<hw>/index.html)
let matchPagesCount = 0;
for (const model of models) {
  for (const hw of popularHardware) {
    const slug = `${model.id}-on-${hw.id}`;
    const dir = path.join(DIST, 'check', slug);
    ensureDir(dir);

    const ev = Engine.evaluateMatch(model, hw);
    const shortVerdict = ev.status === 'CAN_RUN' ? 'Yes' : ev.status === 'TIGHT_OFFLOAD' ? 'Barely (Slow Offload)' : 'No (Not Enough VRAM)';

    const faqJsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: `Can ${hw.name} run ${model.name} locally?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `${shortVerdict}. ${ev.explanation}`
          }
        },
        {
          '@type': 'Question',
          name: `How much VRAM does ${model.name} need?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `${model.name} requires ${ev.req.q4} GB of VRAM in recommended 4-bit (Q4_K_M) quantization, ${ev.req.q8} GB in 8-bit (Q8_0), and ${ev.req.fp16} GB in full 16-bit (FP16).`
          }
        }
      ]
    });

    const siblingGpus = popularHardware.filter(h => h.id !== hw.id).slice(0, 6);

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Can ${escapeHtml(hw.shortName)} Run ${escapeHtml(model.name)}? (${shortVerdict} — ${ev.req.q4}GB Needed)</title>
  <meta name="description" content="Can ${escapeHtml(hw.name)} (${hw.vramGB}GB) run ${escapeHtml(model.name)} locally? Verdict: ${escapeHtml(ev.badgeText)}. Estimated speed: ${escapeHtml(ev.speedLabel)}. See exact settings, cloud GPU cost &amp; best upgrade.">
  <link rel="canonical" href="${baseUrl}/check/${encodeURIComponent(slug)}/">
  <link rel="stylesheet" href="../../assets/styles.css">
  <script type="application/ld+json">${faqJsonLd}</script>
</head>
<body>
  ${renderTopbar('../../')}
  <main class="container">
    <section class="hero" style="padding-bottom:18px;">
      <div class="live-pill"><a href="../../models/${encodeURIComponent(model.id)}/index.html" style="color:#c7d2fe;">← All ${escapeHtml(model.name)} Benchmarks</a></div>
      <h1>Can ${escapeHtml(hw.shortName)} Run ${escapeHtml(model.name)}?</h1>
      <p>${escapeHtml(ev.explanation)}</p>
    </section>

    ${renderCheckerWidget(model.id, hw.id)}

    <section class="section-block">
      <h2>Quick FAQ: ${escapeHtml(model.name)} on ${escapeHtml(hw.shortName)}</h2>
      <div class="faq-item">
        <h3>Can ${escapeHtml(hw.name)} run ${escapeHtml(model.name)} smoothly?</h3>
        <p><strong>${shortVerdict}.</strong> ${escapeHtml(ev.explanation)} ${ev.status !== 'CAN_RUN' ? `To run it immediately without lag, you can rent a ${escapeHtml(ev.cloud.gpuName)} in the cloud for ${escapeHtml(ev.cloud.priceHr)} or upgrade to ${escapeHtml(ev.upgrade.productName)}.` : ''}</p>
      </div>
      <div class="faq-item">
        <h3>What quantization of ${escapeHtml(model.name)} should I download?</h3>
        <p>4-bit <strong>Q4_K_M</strong> (${ev.req.q4} GB) gives ~98% of the accuracy of full precision at a quarter of the memory cost. 8-bit <strong>Q8_0</strong> requires ${ev.req.q8} GB, and uncompressed <strong>FP16</strong> requires ${ev.req.fp16} GB.</p>
      </div>
    </section>

    <section class="section-block">
      <h2>Compare ${escapeHtml(model.name)} on Other Popular GPUs &amp; Macs</h2>
      <div class="link-grid">
        ${siblingGpus.map(sg => {
          const sev = Engine.evaluateMatch(model, sg);
          return `
          <a class="link-card" href="../${encodeURIComponent(model.id + '-on-' + sg.id)}/index.html">
            <div class="link-card-title">${escapeHtml(model.name)} on ${escapeHtml(sg.shortName)}</div>
            <div class="link-card-sub">${escapeHtml(sev.badgeText)} • ${escapeHtml(sev.speedLabel)}</div>
          </a>`;
        }).join('')}
      </div>
    </section>
  </main>
  ${renderFooter('../../')}
  ${renderDataScript('../../', model.id, hw.id)}
</body>
</html>`;

    fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
    sitemapUrls.push(`${baseUrl}/check/${encodeURIComponent(slug)}/`);
    matchPagesCount++;
  }
}

// 5. Generate sitemap.xml and robots.txt
const todayIso = new Date().toISOString().slice(0, 10);
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map(u => `  <url><loc>${escapeHtml(u)}</loc><lastmod>${todayIso}</lastmod></url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemapXml, 'utf8');
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`, 'utf8');

console.log(`BUILD COMPLETE:`);
console.log(`  - 1 Homepage interactive checker`);
console.log(`  - ${models.length} Model hub pages`);
console.log(`  - ${matchPagesCount} High-intent Google search buyer pages`);
console.log(`  - Total indexed URLs in sitemap.xml: ${sitemapUrls.length}`);
