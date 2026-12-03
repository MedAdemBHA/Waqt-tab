#!/usr/bin/env python3
"""Build store zips for Chrome and Firefox from this folder.
   python3 tools/build.py  ->  dist/waqt-chrome-<v>.zip and dist/waqt-firefox-<v>.zip"""
import json, os, zipfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {".git", "tools", "dist", "screenshots", ".claude"}
SKIP_FILES = {"README.md", ".gitignore", ".DS_Store", "seed.json", "seed.html", "seed.js"}
man = json.load(open(os.path.join(ROOT, "manifest.json")))
v = man["version"]

def files():
    for d, dirs, fs in os.walk(ROOT):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS and not x.startswith(".")]
        for f in fs:
            if f in SKIP_FILES or f.startswith(".") or f == "manifest.json": continue
            p = os.path.join(d, f); yield p, os.path.relpath(p, ROOT)

def build(name, manifest):
    os.makedirs(os.path.join(ROOT, "dist"), exist_ok=True)
    out = os.path.join(ROOT, "dist", f"waqt-{name}-{v}.zip")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(manifest, indent=2, ensure_ascii=False))
        for p, rel in files(): z.write(p, rel)
    print(out)

build("chrome", man)
ff = json.loads(json.dumps(man))
ff["background"] = {"scripts": ["prayer.js", "defaults.js", "sound.js", "background.js"]}
ff["permissions"] = [p for p in ff["permissions"] if p not in ("favicon", "offscreen", "tabGroups")]
ff["browser_specific_settings"] = {"gecko": {"id": "waqt@medadembha.github.io", "strict_min_version": "128.0"}}
ff["host_permissions"] = ff.get("host_permissions", []) + ["https://cdn.aladhan.com/*", "https://cdn.islamic.network/*"]
build("firefox", ff)
