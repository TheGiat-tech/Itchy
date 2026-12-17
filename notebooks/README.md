# Itchy – original images, no paid AI API

- `itchy-flux-pilot.ipynb` is a self-contained **private** Kaggle notebook with 150 contextual image briefs and three initial candidate IDs: kitchen ants, cockroaches, mosquitoes. No repository token, secret, full article texts, paid inference API or publishing access is embedded.
- Before launching, verify the authenticated Kaggle account has sufficient **free** GPU allowance and no other reserved/running notebook. Do not consume quota reserved for DoodleNet. Use a private notebook, one free CUDA GPU, and internet only for downloading open weights and official packages.
- The worker loads Black Forest Labs FLUX.2 Klein 4B via Diffusers and records the Hugging Face revision and Apache-2.0 license. It uses local inference, 4 sampling steps, 1344×768 WebP, reproducible per-article seed and a SHA-256 hash. Initial notebook has a 30-minute worker limit. T4 FP16 is explicitly a **pending runtime smoke test**, not a claimed verified result.
- Each output is an unreviewed image candidate with a JSON sidecar. Inspect every image and fact-review the manuscript. Reject wrong species, context, anatomy, scale, duplicate content or overlay. Generate a different variant if needed. Never promote a candidate solely because the script produced it.
- Approved image and review record go into `public/images/articles/generated/` and `content/editorial-reviewed/`. See the verified kitchen-ant review record and `scripts/editorial-offline.mjs` for the exact schema. The site keeps legacy articles until all 150 distinct records and actual image hashes pass plus the site build succeeds.
- For later weekly posts, `scripts/flux-editorial.py --weekly-draft path/to/season-draft.json --output candidates --max-images 1` generates one candidate for a complete seasonal article. No auto-approval. The weekly article must additionally pass the seasonal and seven-day publication gate.
- Model card: https://huggingface.co/black-forest-labs/FLUX.2-klein-4B
- Official inference implementation: https://github.com/black-forest-labs/flux2

GPU execution and quota are not established by notebook syntax verification; only an actual authenticated, free, idle GPU run can establish them.
