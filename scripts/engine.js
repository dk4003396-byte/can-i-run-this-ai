/**
 * Shared VRAM, Memory Bandwidth Speed & Recommendation Engine
 * Runs both in Node.js (at static SEO build time) and in the Browser (interactive checker).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AICheckerEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {

  function calcModelRequirements(model) {
    if (model.fixedVramGB) {
      return {
        q4: +model.fixedVramGB.q4.toFixed(1),
        q8: +model.fixedVramGB.q8.toFixed(1),
        fp16: +model.fixedVramGB.fp16.toFixed(1)
      };
    }
    const p = model.paramsB || 8;
    // Realistic GGUF / Ollama memory math: weights + ~10% runtime buffers + 8k context KV cache
    return {
      q4: +(p * 0.62 + 1.2).toFixed(1),
      q8: +(p * 1.08 + 1.6).toFixed(1),
      fp16: +(p * 2.10 + 2.2).toFixed(1)
    };
  }

  function recommendCloudGpu(reqQ4) {
    if (reqQ4 <= 22) {
      return {
        gpuName: 'NVIDIA RTX 4090 / A5000 (24GB VRAM)',
        priceHr: '$0.29/hr',
        speedNote: '45–95 tokens/sec • Instant 1-Click Ollama / WebUI template'
      };
    }
    if (reqQ4 <= 46) {
      return {
        gpuName: 'NVIDIA A40 / L40S (48GB VRAM)',
        priceHr: '$0.59/hr',
        speedNote: '30–60 tokens/sec • Runs 32B–70B models with zero lag'
      };
    }
    if (reqQ4 <= 78) {
      return {
        gpuName: 'NVIDIA A100 (80GB High-Bandwidth VRAM)',
        priceHr: '$1.19/hr',
        speedNote: '40+ tokens/sec on 70B–109B models • Pay by the minute'
      };
    }
    return {
      gpuName: 'Multi-GPU H100 / A100 Cloud Node',
      priceHr: '$2.89/hr',
      speedNote: 'Runs massive 400B–671B frontier models impossible on home PCs'
    };
  }

  function recommendUpgrade(reqQ4, hw) {
    const isAppleOrLaptop = hw && (hw.brand === 'Apple Silicon' || hw.tier.includes('Laptop') || hw.unifiedMemory);

    if (reqQ4 <= 11.5) {
      if (isAppleOrLaptop) {
        return {
          productName: 'Apple Mac Mini M4 (16GB Unified Memory)',
          searchQuery: 'Apple Mac Mini M4 16GB',
          why: 'Silent desktop with 16GB fast unified memory—runs 7B–14B AI models effortlessly.'
        };
      }
      return {
        productName: 'NVIDIA GeForce RTX 3060 12GB Graphics Card',
        searchQuery: 'NVIDIA GeForce RTX 3060 12GB GPU',
        why: 'Best-value 12GB VRAM card on the market for local 8B–14B LLMs and FLUX image models.'
      };
    }

    if (reqQ4 <= 15.8) {
      if (isAppleOrLaptop) {
        return {
          productName: 'Apple Mac Mini M4 (24GB Unified Memory)',
          searchQuery: 'Apple Mac Mini M4 24GB',
          why: '24GB unified pool unlocks 14B–24B local models without loud GPU fans.'
        };
      }
      return {
        productName: 'NVIDIA GeForce RTX 4060 Ti 16GB / RTX 4070 Ti Super 16GB',
        searchQuery: 'GeForce RTX 4060 Ti 16GB GPU',
        why: '16GB dedicated VRAM runs 14B–24B models and quantized video/image models at full GPU speed.'
      };
    }

    if (reqQ4 <= 23.5) {
      if (isAppleOrLaptop) {
        return {
          productName: 'Apple Mac Mini / MacBook Pro M4 Pro (48GB Unified)',
          searchQuery: 'Apple Mac Mini M4 Pro 48GB',
          why: 'Massive 48GB unified memory easily runs 32B coding and reasoning models locally.'
        };
      }
      return {
        productName: 'NVIDIA GeForce RTX 3090 / RTX 4090 (24GB VRAM)',
        searchQuery: 'GeForce RTX 4090 24GB GPU',
        why: '24GB ultra-fast VRAM is the gold standard for 32B coding LLMs, FLUX, and Wan Video.'
      };
    }

    if (reqQ4 <= 46) {
      return {
        productName: 'Apple MacBook Pro / Mac Mini M4 Pro (48GB–64GB Unified)',
        searchQuery: 'Apple MacBook Pro M4 Pro 48GB',
        why: 'Consumer PC graphics cards cap out at 24GB–32GB; Unified Memory Macs run 70B Q4 models on a desk.'
      };
    }

    return {
      productName: 'Apple Mac Studio M4 Max (128GB Unified Memory)',
      searchQuery: 'Apple Mac Studio 128GB',
      why: 'Only 128GB+ workstations hold 100B+ models locally—renting a Cloud GPU for $1/hr is 99% cheaper!'
    };
  }

  function evaluateMatch(model, hw) {
    const req = calcModelRequirements(model);
    const cloud = recommendCloudGpu(req.q4);
    const upgrade = recommendUpgrade(req.q4, hw);
    const availVram = hw.vramGB;
    const totalPool = hw.unifiedMemory ? hw.vramGB : +(hw.vramGB + hw.systemRamGB * 0.65).toFixed(1);

    let status = 'CANNOT_RUN';
    let badgeText = 'CANNOT RUN LOCALLY';
    let headline = `${hw.shortName} does not have enough memory for ${model.name}`;
    let bestQuant = 'None (Exceeds Memory)';
    let speedLabel = '0 tok/s (Out of Memory)';
    let numericTokSec = 0;
    let explanation = '';

    const activeB = model.activeParamsB || model.paramsB || 8;

    if (availVram >= req.q4) {
      status = 'CAN_RUN';
      let bitsFactor = 0.58;
      if (availVram >= req.fp16) {
        bestQuant = 'FP16 (Full Precision)';
        bitsFactor = 2.0;
      } else if (availVram >= req.q8) {
        bestQuant = 'Q8_0 (8-Bit Near-Lossless)';
        bitsFactor = 1.05;
      } else {
        bestQuant = 'Q4_K_M (4-Bit Recommended)';
        bitsFactor = 0.58;
      }

      if (model.modality === 'image') {
        const secPerImg = Math.max(3, Math.round(2200 / hw.bandwidthGBs));
        speedLabel = `~${secPerImg}–${secPerImg + 5} sec / image`;
        numericTokSec = 40;
      } else if (model.modality === 'video') {
        const minPerClip = Math.max(1, Math.round(3200 / hw.bandwidthGBs));
        speedLabel = `~${minPerClip}–${minPerClip + 2} min / 5s clip`;
        numericTokSec = 25;
      } else {
        const activeFootprint = Math.max(1.5, activeB * bitsFactor);
        numericTokSec = Math.min(185, Math.max(5, Math.round((hw.bandwidthGBs * 0.68) / activeFootprint)));
        speedLabel = `~${numericTokSec} tokens / sec`;
      }

      badgeText = numericTokSec >= 18 ? 'RUNS SMOOTHLY' : 'RUNS LOCALLY (MODERATE SPEED)';
      headline = `Yes! ${hw.shortName} can run ${model.name} (${bestQuant})`;
      explanation = `Your ${availVram}GB usable ${hw.unifiedMemory ? 'unified memory' : 'VRAM'} fits the ${req.q4}GB 4-bit model comfortably with room for context. Estimated speed: ${speedLabel}.`;
    } else if (!hw.unifiedMemory && totalPool >= req.q4 && req.q4 <= availVram * 1.85) {
      status = 'TIGHT_OFFLOAD';
      badgeText = 'VERY SLOW (CPU + RAM OFFLOAD)';
      bestQuant = 'Q4_K_M (Partial CPU Offload)';
      const shortfall = +(req.q4 - availVram).toFixed(1);
      numericTokSec = Math.max(2, Math.min(7, Math.round(45 / Math.max(4, activeB * 0.58))));
      speedLabel = model.modality === 'llm' ? `~${numericTokSec} tokens / sec (Lagging)` : 'Extremely Slow (15–40+ mins)';
      headline = `Barely — ${model.name} overflows your ${availVram}GB VRAM by ${shortfall}GB`;
      explanation = `It can technically load by spilling ${shortfall}GB into normal system RAM, but system RAM is 5x–10x slower than GPU VRAM. Expect heavy lag (${speedLabel}).`;
    } else {
      status = 'CANNOT_RUN';
      badgeText = 'NOT ENOUGH VRAM / MEMORY';
      const shortfall = +(req.q4 - availVram).toFixed(1);
      headline = `No — ${hw.shortName} is ${shortfall}GB short for ${model.name}`;
      explanation = `${model.name} requires at least ${req.q4}GB of memory even in compressed 4-bit (Q4_K_M) format, while your ${hw.shortName} has ${availVram}GB usable ${hw.unifiedMemory ? 'unified memory' : 'VRAM'}.`;
    }

    return {
      status,
      badgeText,
      headline,
      explanation,
      bestQuant,
      speedLabel,
      numericTokSec,
      req,
      availVram,
      shortfallGB: Math.max(0, +(req.q4 - availVram).toFixed(1)),
      usagePct: Math.min(100, Math.round((req.q4 / Math.max(1, availVram)) * 100)),
      cloud,
      upgrade
    };
  }

  return {
    calcModelRequirements,
    recommendCloudGpu,
    recommendUpgrade,
    evaluateMatch
  };
});
