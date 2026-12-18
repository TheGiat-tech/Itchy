# Itchy editorial rebuild

The old daily publication workflow was paused on main. The original article collection is retained in branch archive/pre-editorial-rebuild-20261216.

## Run
- Configure the existing GEMINI_API_KEY and explicitly set GEMINI_IMAGE_MODEL to an image-generation model authorized for this account (e.g. gemini-2.5-flash-image if supported). Do not enable paid billing automatically. EDITORIAL_TEXT_MODEL and EDITORIAL_REVIEW_MODEL are optional; the default is gemini-2.5-flash, not Lite. Model availability and billing must be verified in a live run.
- After merging, Actions → Itchy editorial publishing → Run workflow → seed, initially batch 1. Inspect the actual staged article, image and run logs. Continue with batches up to 5. The seed consumes only separately written JSON manuscripts in content/editorial-authored; it never generates substitute manuscripts. The first batch contains four completed manuscripts; the rest must be added before the library can be activated. Optionally set EDITORIAL_AUTO_SEED=true to build staging daily in batches of five; this does not publish daily articles. Disable the variable if costs are not acceptable.
- The seed inventory is derived from all current pest encyclopedia pages plus explicit missing/common groups. The inventory is a working editorial scope, not a verified exhaustive list of all Israeli sanitary pests. Review taxonomy and scope; generation refuses unsupported material claims. Exactly two distinct guides are planned per entry.
- Only when every seed guide has passed the automated text and visual reviews and its local image exists does the workflow replace all old articles in a single commit after a successful site build. The encyclopedia pages and other site features are not deleted. Retired URLs return not found rather than misleading redirects. Existing external links and search rankings may be affected.
- The Sunday schedule creates at most one seasonal article per week in Israel time after activation. If the text, research or image fails review, nothing is published. No stock-photo fallback. A generated illustration is explicitly identified as such.
- AI scores and source metadata do not establish human expert verification. Review the first live samples and monitor failures. The workflow is intentionally fail-closed. No API call is made in PR validation.
- Rollback: stop the workflow first, then revert the migration commit; the archive branch retains the original collection. Do not re-enable the old daily generator.


### Final offline library (2026-12-18)
The owner's final seven-image exception permits only the exact licensed documentary photos in the publication policy. These are locally hosted, individually attributed, and explicitly identified as documentary photographs. The remaining 143 seed images are generated illustrations; the normal weekly workflow still has no stock-photo fallback. All 150 reviews are required before the offline state is activated. Weekly automation consumes reviewed packages without calling a paid API.
