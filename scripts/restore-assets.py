#!/usr/bin/env python3
"""Reassemble exact original GLBs stored as contiguous binary parts."""
import hashlib, json, pathlib
root=pathlib.Path(__file__).resolve().parent.parent
manifest=json.loads((root/'asset-parts/manifest.json').read_text())
for rel, meta in manifest.items():
    out=root/rel
    if out.exists() and out.stat().st_size==meta['size'] and hashlib.sha256(out.read_bytes()).hexdigest()==meta['sha256']:
        continue
    out.parent.mkdir(parents=True,exist_ok=True)
    tmp=out.with_suffix(out.suffix+'.tmp'); h=hashlib.sha256(); length=0
    with tmp.open('wb') as f:
        for part in meta['parts']:
            data=(root/part).read_bytes();f.write(data);h.update(data);length+=len(data)
    if length!=meta['size'] or h.hexdigest()!=meta['sha256']:
        tmp.unlink();raise RuntimeError(f'Asset checksum mismatch: {rel}')
    tmp.replace(out);print(f'Restored {rel} ({length} bytes)')
