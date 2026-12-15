/**
 * Nightly Hugging Face Public API Trending AI Model Auto-Fetcher ($0, no API key required)
 * Automatically discovers newly trending open-weight LLMs and adds them to data/models.json.
 */
const fs = require('fs');
const path = require('path');

const MODELS_PATH = path.resolve(__dirname, '../data/models.json');
const HF_URL =
  'https://huggingface.co/api/models?pipeline_tag=text-generation&sort=trendingScore&limit=35&expand[]=safetensors';

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 55);
}

function extractParamsB(item) {
  if (item.safetensors && typeof item.safetensors.total === 'number' && item.safetensors.total > 5e8) {
    return +(item.safetensors.total / 1e9).toFixed(1);
  }
  const match = item.id.match(/(?:^|[-_/])(\d+(?:\.\d+)?)\s*[bB](?:[-_/.]|$)/);
  if (match) {
    const val = parseFloat(match[1]);
    if (val >= 1 && val <= 1000) return val;
  }
  return null;
}

function extractMoEActiveB(repoId, totalB) {
  // Matches patterns like 30B-A3B or 235B-A22B
  const moeMatch = repoId.match(/[aA](\d+(?:\.\d+)?)[bB]\b/);
  if (moeMatch) {
    const act = parseFloat(moeMatch[1]);
    if (act > 0 && act < totalB) return act;
  }
  return null;
}

function buildAutoSummary(name, creator, paramsB, isMoE) {
  const q4GB = +(paramsB * 0.62 + 1.2).toFixed(1);
  if (q4GB <= 8) {
    return `Trending ${paramsB}B open-weight model by ${creator}. Needs ~${q4GB}GB in 4-bit mode—runs well on 8GB+ GPUs and 16GB Macs.`;
  }
  if (q4GB <= 16) {
    return `Trending ${paramsB}B AI model by ${creator}. Requires ~${q4GB}GB VRAM in 4-bit mode—overflows 8GB laptops, ideal for 16GB GPUs or Cloud GPUs.`;
  }
  if (q4GB <= 24) {
    return `High-demand ${paramsB}B${isMoE ? ' MoE' : ''} model from ${creator}. Needs ~${q4GB}GB memory—requires an RTX 3090/4090 (24GB), 32GB+ Mac, or instant Cloud GPU.`;
  }
  return `Heavyweight ${paramsB}B${isMoE ? ' MoE' : ''} frontier release by ${creator} needing ~${q4GB}GB+ memory—best run on 48GB–80GB Cloud GPUs.`;
}

(async () => {
  const existing = JSON.parse(fs.readFileSync(MODELS_PATH, 'utf8'));
  const knownRepos = new Set(existing.map(m => (m.hfRepo || '').toLowerCase()));
  const knownIds = new Set(existing.map(m => m.id));

  console.log(`Checking Hugging Face public API for newly trending AI models (currently tracking ${existing.length} models)...`);

  let items = [];
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(HF_URL, {
      signal: controller.signal,
      headers: { 'User-Agent': 'CanIRunThisAI-AutoUpdater/1.0' }
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    items = await res.json();
  } catch (err) {
    console.log(`Note: Hugging Face live fetch skipped (${err.message}). Proceeding with existing ${existing.length} models.`);
    process.exit(0);
  }

  let added = 0;
  const today = new Date().toISOString().slice(0, 10);

  for (const item of items) {
    if (!item || !item.id) continue;
    const repoLower = item.id.toLowerCase();
    if (knownRepos.has(repoLower)) continue;
    // Skip pure duplicate quant repos (GGUF/AWQ/GPTQ wrappers) since our engine computes all quantizations from the base model
    if (/(-gguf|-awq|-gptq|-exl2|-fp8|-mlx)$/i.test(item.id)) continue;

    const paramsB = extractParamsB(item);
    if (!paramsB || paramsB < 1.5) continue;

    const [creatorRaw, modelRaw] = item.id.split('/');
    if (!modelRaw) continue;

    const id = slugify(modelRaw);
    if (knownIds.has(id)) continue;

    const activeMoE = extractMoEActiveB(item.id, paramsB);
    const isMoE = Boolean(activeMoE);
    const cleanName = modelRaw.replace(/[-_]+/g, ' ');

    existing.unshift({
      id,
      name: `${cleanName} (${paramsB}B)`,
      creator: creatorRaw,
      category: isMoE ? 'Trending MoE LLM' : 'Trending Open LLM',
      paramsB,
      activeParamsB: activeMoE || paramsB,
      isMoE,
      modality: 'llm',
      ollamaCmd: `huggingface-cli download ${item.id}`,
      hfRepo: item.id,
      summary: buildAutoSummary(cleanName, creatorRaw, paramsB, isMoE),
      trending: true,
      updatedAt: today
    });

    knownRepos.add(repoLower);
    knownIds.add(id);
    added++;
    if (added >= 8) break; // Add up to 8 genuinely new trending base models per nightly run
  }

  if (added > 0) {
    fs.writeFileSync(MODELS_PATH, JSON.stringify(existing, null, 2) + '\n', 'utf8');
    console.log(`Added ${added} newly trending Hugging Face models! Total models: ${existing.length}`);
  } else {
    console.log('No brand-new trending base models today — database already up to date.');
  }
})();
