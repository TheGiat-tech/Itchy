#!/usr/bin/env python3
"""Generate ORIGINAL image candidates with local FLUX weights. Never publishes or approves."""
import argparse
import hashlib
import json
import os
import re
from pathlib import Path

MODEL = "black-forest-labs/FLUX.2-klein-4B"
MODEL_LICENSE = "Apache-2.0"

def sha(data):
    return hashlib.sha256(data).hexdigest()

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--repo", type=Path, default=Path("."))
    p.add_argument("--output", type=Path, required=True)
    p.add_argument("--max-images", type=int, default=1)
    p.add_argument("--id", action="append")
    p.add_argument("--variant", type=int, default=0)
    p.add_argument("--weekly-draft", type=Path, help="One season-* article JSON; candidate only")
    p.add_argument("--revision", help="Exact Hugging Face commit; otherwise resolve once and record")
    a = p.parse_args()
    if not 1 <= a.max_images <= 150 or a.variant < 0:
        raise SystemExit("Use a bounded batch of 1-150 and a nonnegative variant.")
    import torch
    from diffusers import Flux2KleinPipeline
    from huggingface_hub import model_info
    if not torch.cuda.is_available():
        raise SystemExit("No local CUDA GPU. Do not invoke a hosted inference API or paid runner.")
    info = model_info(MODEL, revision=a.revision)
    license_id = getattr(info.card_data, "license", None)
    if license_id != "apache-2.0" or not info.sha:
        raise SystemExit("Model revision/license could not be verified.")
    revision = info.sha
    a.output.mkdir(parents=True, exist_ok=True)
    records = {}
    if a.weekly_draft:
        d = json.loads(a.weekly_draft.read_text(encoding="utf-8"))
        if not isinstance(d, dict) or not isinstance(d.get("id"), str) or not re.fullmatch(r"season-[0-9]{4}-[a-z0-9-]+",d["id"]) or not isinstance(d.get("imageBrief"), str) or len(d["imageBrief"]) < 150:
            raise SystemExit("Expected one dated weekly editorial draft and contextual image brief.")
        if a.max_images != 1:
            raise SystemExit("Weekly generation is limited to one image candidate.")
        records[d["id"]] = d
    else:
        for f in sorted((a.repo/"content/editorial-authored").glob("*.json")):
            for d in json.loads(f.read_text(encoding="utf-8")):
                if d["id"] in records:
                    raise SystemExit("Duplicate authored ID")
                records[d["id"]] = d
        if len(records) != 150:
            raise SystemExit("Expected the complete 150-article inventory.")
    if a.id and any(i not in records for i in a.id):
        raise SystemExit("Unknown requested article ID.")
    choices = [records[i] for i in (a.id or sorted(records))]
    choices = [d for d in choices if not (a.repo/"content/editorial-reviewed"/(d["id"]+".json")).exists()
               and not (a.output/(d["id"]+"-v"+str(a.variant)+".candidate.json")).exists()][:a.max_images]
    if not choices:
        print("No unmatched candidate requested."); return
    dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    pipe = Flux2KleinPipeline.from_pretrained(MODEL, revision=revision, torch_dtype=dtype)
    pipe.enable_model_cpu_offload()
    for d in choices:
        seed = int(sha((d["id"]+"#"+str(a.variant)).encode())[:8], 16)
        prompt = ("Original photorealistic landscape editorial illustration for an Israeli home pest magazine. "
                  "Real natural scale, credible anatomy, recognizable environmental context; no text, logos, watermarks, "
                  "pesticide application or exaggerated infestation. Not an isolated macro. " + d["imageBrief"])
        image = pipe(prompt=prompt, height=768, width=1344, guidance_scale=1.0,
                     num_inference_steps=4, generator=torch.Generator(device="cuda").manual_seed(seed)).images[0]
        if image.size != (1344,768):
            raise RuntimeError("Unexpected image resolution")
        temp = a.output/(d["id"]+".tmp.webp")
        image.convert("RGB").save(temp,format="WEBP",quality=88)
        data = temp.read_bytes()
        digest = sha(data)
        if not 15000 <= len(data) <= 5000000:
            raise RuntimeError("Unexpected encoded image size")
        name = d["id"]+"-"+digest[:12]+".webp"
        os.replace(temp,a.output/name)
        meta = {"schema":1,"id":d["id"],"status":"candidate-unreviewed","image":{
            "provider":"flux2-klein-4b","model":MODEL,"revision":revision,"license":MODEL_LICENSE,
            "seed":seed,"prompt":prompt,"sha256":digest,"path":"/images/articles/generated/"+name},
            "dimensions":[1344,768],"variant":a.variant}
        dest = a.output/(d["id"]+"-v"+str(a.variant)+".candidate.json")
        dest.write_text(json.dumps(meta,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        print(f"Generated {name}; pending factual and visual review",flush=True)

if __name__ == "__main__":
    main()
