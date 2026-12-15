/**
 * Interactive Client-Side App + Auto-Detect Visitor Country Referral Router
 */
(function () {
  const AMAZON_DOMAINS = {
    US: { domain: 'amazon.com', label: 'Amazon.com (US/Global)' },
    UK: { domain: 'amazon.co.uk', label: 'Amazon.co.uk (UK)' },
    CA: { domain: 'amazon.ca', label: 'Amazon.ca (Canada)' },
    DE: { domain: 'amazon.de', label: 'Amazon.de (Europe)' },
    IN: { domain: 'amazon.in', label: 'Amazon.in (India)' },
    AU: { domain: 'amazon.com.au', label: 'Amazon.com.au (Australia)' }
  };

  function detectVisitorCountry() {
    try {
      const saved = localStorage.getItem('ai_checker_country');
      if (saved && AMAZON_DOMAINS[saved]) return saved;

      const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '').toLowerCase();
      const lang = (navigator.language || '').toLowerCase();

      if (tz.includes('kolkata') || tz.includes('calcutta') || lang.endsWith('-in')) return 'IN';
      if (tz.includes('london') || lang.endsWith('-gb')) return 'UK';
      if (tz.includes('toronto') || tz.includes('vancouver') || lang.endsWith('-ca')) return 'CA';
      if (tz.includes('berlin') || tz.includes('vienna') || tz.includes('zurich') || lang.startsWith('de')) return 'DE';
      if (tz.includes('sydney') || tz.includes('melbourne') || tz.includes('perth') || lang.endsWith('-au')) return 'AU';
    } catch (e) {}
    return 'US';
  }

  function buildAmazonUrl(searchQuery, countryCode, config) {
    const info = AMAZON_DOMAINS[countryCode] || AMAZON_DOMAINS.US;
    const tags = (config && config.affiliates && config.affiliates.amazonTags) || {};
    const tag = tags[countryCode] || tags.US || '';
    const cleanTag = tag && !tag.startsWith('yourtag-') ? `&tag=${encodeURIComponent(tag)}` : '';
    return `https://www.${info.domain}/s?k=${encodeURIComponent(searchQuery)}${cleanTag}`;
  }

  function buildRunpodUrl(config) {
    const ref = config && config.affiliates && config.affiliates.runpodRef;
    if (ref && ref !== 'YOUR_RUNPOD_ID') {
      return `https://runpod.io?ref=${encodeURIComponent(ref)}`;
    }
    return 'https://www.runpod.io/console/gpu-cloud';
  }

  function buildVastUrl(config) {
    const ref = config && config.affiliates && config.affiliates.vastaiRef;
    if (ref && ref !== 'YOUR_VASTAI_ID') {
      return `https://cloud.vast.ai/?ref_id=${encodeURIComponent(ref)}`;
    }
    return 'https://cloud.vast.ai/';
  }

  function detectVisitorGpu(hardwareList) {
    try {
      const ua = navigator.userAgent || '';
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      let renderer = '';
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          renderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '';
        }
      }
      const upper = renderer.toUpperCase();
      for (const hw of hardwareList) {
        if (hw.webglMatch && hw.webglMatch.length) {
          for (const token of hw.webglMatch) {
            if (upper.includes(token.toUpperCase())) {
              return { hw, raw: renderer };
            }
          }
        }
      }
      if (/Macintosh|Mac OS X/i.test(ua)) {
        const mac = hardwareList.find(h => h.id === 'macbook-air-m2-16gb') || hardwareList[0];
        return { hw: mac, raw: renderer || 'Apple Mac detected' };
      }
      if (navigator.deviceMemory && navigator.deviceMemory <= 8) {
        const lap = hardwareList.find(h => h.id === 'integrated-laptop-8gb') || hardwareList[0];
        return { hw: lap, raw: renderer || '8GB Device detected' };
      }
    } catch (e) {}
    return null;
  }

  window.initAIChecker = function () {
    const data = window.__AI_CHECKER_DATA__;
    if (!data || !window.AICheckerEngine) return;

    const { models, hardware, config, initialModelId, initialHwId } = data;
    const modelSelect = document.getElementById('model-select');
    const hwSelect = document.getElementById('hw-select');
    const storeSelect = document.getElementById('store-select');
    const detectBtn = document.getElementById('detect-gpu-btn');
    const resultRoot = document.getElementById('verdict-root');

    if (!modelSelect || !hwSelect || !resultRoot) return;

    let currentCountry = detectVisitorCountry();
    if (storeSelect) {
      storeSelect.value = currentCountry;
      storeSelect.addEventListener('change', function () {
        currentCountry = storeSelect.value;
        try { localStorage.setItem('ai_checker_country', currentCountry); } catch (e) {}
        renderResult();
      });
    }

    // Read query params if shared link
    const params = new URLSearchParams(window.location.search);
    const qModel = params.get('model') || initialModelId || models[0].id;
    const qHw = params.get('hw') || initialHwId || hardware[0].id;

    if ( models.some(m => m.id === qModel) ) modelSelect.value = qModel;
    if ( hardware.some(h => h.id === qHw) ) hwSelect.value = qHw;

    modelSelect.addEventListener('change', renderResult);
    hwSelect.addEventListener('change', renderResult);

    // Quick pills
    document.querySelectorAll('[data-pick-model]').forEach(btn => {
      btn.addEventListener('click', () => {
        modelSelect.value = btn.getAttribute('data-pick-model');
        renderResult();
      });
    });
    document.querySelectorAll('[data-pick-hw]').forEach(btn => {
      btn.addEventListener('click', () => {
        hwSelect.value = btn.getAttribute('data-pick-hw');
        renderResult();
      });
    });

    if (detectBtn) {
      detectBtn.addEventListener('click', function () {
        const found = detectVisitorGpu(hardware);
        if (found && found.hw) {
          hwSelect.value = found.hw.id;
          detectBtn.textContent = 'Detected: ' + found.hw.shortName;
          renderResult();
        } else {
          detectBtn.textContent = 'Pick your GPU/Mac below';
        }
      });
    }

    function renderResult() {
      const model = models.find(m => m.id === modelSelect.value) || models[0];
      const hw = hardware.find(h => h.id === hwSelect.value) || hardware[0];
      const res = window.AICheckerEngine.evaluateMatch(model, hw);

      const amzInfo = AMAZON_DOMAINS[currentCountry] || AMAZON_DOMAINS.US;
      const amazonUrl = buildAmazonUrl(res.upgrade.searchQuery, currentCountry, config);
      const runpodUrl = buildRunpodUrl(config);
      const vastUrl = buildVastUrl(config);

      const barColor =
        res.status === 'CAN_RUN' ? '#10b981' :
        res.status === 'TIGHT_OFFLOAD' ? '#f59e0b' : '#f43f5e';

      const hwPctOfNeed = Math.min(100, Math.round((res.availVram / Math.max(0.5, res.req.q4)) * 100));

      const cloudEyebrow = res.status === 'CAN_RUN'
        ? 'WANT 3X FASTER SPEED OR 70B+ MODELS?'
        : 'OPTION 1 • RUN IT RIGHT NOW IN YOUR BROWSER (NO UPGRADE NEEDED)';

      const cloudTitle = res.status === 'CAN_RUN'
        ? `Burst to a Cloud ${res.cloud.gpuName} (${res.cloud.priceHr})`
        : `Rent a ${res.cloud.gpuName} for ${res.cloud.priceHr}`;

      const amazonEyebrow = res.status === 'CAN_RUN'
        ? `NEXT STEP-UP HARDWARE (${amzInfo.domain.toUpperCase()})`
        : `OPTION 2 • CHEAPEST UPGRADE THAT RUNS THIS (${amzInfo.domain.toUpperCase()})`;

      resultRoot.innerHTML = `
        <div class="verdict-panel status-${res.status}">
          <div class="verdict-top">
            <div>
              <span class="verdict-badge">${res.badgeText}</span>
              <div class="verdict-headline">${res.headline}</div>
            </div>
            <button type="button" class="share-btn" id="copy-share-btn">Copy Result Link</button>
          </div>
          <p class="verdict-explain">${res.explanation}</p>

          <div class="mem-bars">
            <div>
              <div class="stat-mini-label">Your ${hw.unifiedMemory ? 'Usable Unified RAM' : 'GPU VRAM'}</div>
              <div class="stat-mini-val">${res.availVram} GB</div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${hwPctOfNeed}%; background:${barColor};"></div>
              </div>
            </div>
            <div>
              <div class="stat-mini-label">Model Needs (4-Bit Q4)</div>
              <div class="stat-mini-val">${res.req.q4} GB</div>
              <div style="font-size:12px; color:#94a3b8; margin-top:4px;">
                ${res.shortfallGB > 0 ? `<strong style="color:#fda4af;">Short by ${res.shortfallGB} GB</strong>` : '<span style="color:#6ee7b7;">Fits in memory ✓</span>'}
              </div>
            </div>
            <div>
              <div class="stat-mini-label">Estimated Local Speed</div>
              <div class="stat-mini-val">${res.speedLabel}</div>
              <div style="font-size:12px; color:#94a3b8; margin-top:4px;">Best mode: ${res.bestQuant}</div>
            </div>
          </div>
        </div>

        <div class="cta-grid">
          <div class="cta-card highlight-cloud">
            <div>
              <div class="cta-eyebrow" style="color:#a5b4fc;">${cloudEyebrow}</div>
              <div class="cta-title">${cloudTitle}</div>
              <p class="cta-desc">${res.cloud.speedNote}. Pre-installed Ollama & WebUI—pay pennies per hour and stop anytime.</p>
            </div>
            <div class="btn-row">
              <a class="cta-btn btn-cloud-primary" href="${runpodUrl}" target="_blank" rel="noopener sponsored">
                Launch on RunPod (${res.cloud.priceHr}) →
              </a>
              <a class="cta-btn btn-cloud-sec" href="${vastUrl}" target="_blank" rel="noopener sponsored">
                Compare Vast.ai
              </a>
            </div>
          </div>

          <div class="cta-card highlight-amazon">
            <div>
              <div class="cta-eyebrow" style="color:#fcd34d;">${amazonEyebrow}</div>
              <div class="cta-title">${res.upgrade.productName}</div>
              <p class="cta-desc">${res.upgrade.why}</p>
            </div>
            <div class="btn-row">
              <a class="cta-btn btn-amazon" href="${amazonUrl}" target="_blank" rel="noopener sponsored">
                Check Price on ${amzInfo.domain} →
              </a>
            </div>
          </div>
        </div>

        <div class="quant-box">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <strong style="font-size:14px;">${model.name} — Memory Needed by Quality Level</strong>
            <span style="font-size:12px; color:#94a3b8;">${model.category} • ${model.paramsB}B Params${model.isMoE ? ' (MoE)' : ''}</span>
          </div>
          <div class="quant-grid">
            <div class="q-item">
              <div>
                <div style="font-weight:700; font-size:13px;">4-Bit (Q4_K_M)</div>
                <div style="font-size:11.5px; color:#94a3b8;">Best balance (98% quality)</div>
              </div>
              <div style="font-weight:800; color:${res.availVram >= res.req.q4 ? '#34d399' : '#fb7185'};">${res.req.q4} GB</div>
            </div>
            <div class="q-item">
              <div>
                <div style="font-weight:700; font-size:13px;">8-Bit (Q8_0)</div>
                <div style="font-size:11.5px; color:#94a3b8;">Near-lossless weights</div>
              </div>
              <div style="font-weight:800; color:${res.availVram >= res.req.q8 ? '#34d399' : '#fb7185'};">${res.req.q8} GB</div>
            </div>
            <div class="q-item">
              <div>
                <div style="font-weight:700; font-size:13px;">16-Bit (FP16)</div>
                <div style="font-size:11.5px; color:#94a3b8;">Uncompressed studio</div>
              </div>
              <div style="font-weight:800; color:${res.availVram >= res.req.fp16 ? '#34d399' : '#fb7185'};">${res.req.fp16} GB</div>
            </div>
          </div>
          <div class="cmd-bar">
            <span>$ ${model.ollamaCmd || ('ollama run ' + model.id)}</span>
            <button type="button" class="detect-btn" id="copy-cmd-btn">Copy Command</button>
          </div>
        </div>
      `;

      const shareBtn = document.getElementById('copy-share-btn');
      if (shareBtn) {
        shareBtn.addEventListener('click', function () {
          const shareUrl = `${window.location.origin}${window.location.pathname}?model=${encodeURIComponent(model.id)}&hw=${encodeURIComponent(hw.id)}`;
          if (navigator.clipboard) navigator.clipboard.writeText(shareUrl);
          shareBtn.textContent = 'Link Copied! ✓';
          setTimeout(() => { shareBtn.textContent = 'Copy Result Link'; }, 2200);
        });
      }

      const cmdBtn = document.getElementById('copy-cmd-btn');
      if (cmdBtn) {
        cmdBtn.addEventListener('click', function () {
          const cmd = model.ollamaCmd || ('ollama run ' + model.id);
          if (navigator.clipboard) navigator.clipboard.writeText(cmd);
          cmdBtn.textContent = 'Copied! ✓';
          setTimeout(() => { cmdBtn.textContent = 'Copy Command'; }, 2000);
        });
      }
    }

    renderResult();
  };

  document.addEventListener('DOMContentLoaded', window.initAIChecker);
})();
