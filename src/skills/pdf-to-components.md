---
name: pdf-to-components
description: Rebuild an imported PDF into a good design file — detect repeated elements and promote them to reusable components
category: convert
trigger: on-import
inputs: pdf
version: 1.0.0
---

# Skill: PDF → components

Turn a traced PDF (flat nodes) into a real design file with a reusable component
library. This is the semantic rebuild, done automatically.

## Steps
1. Import the PDF — each page becomes an artboard of editable rectangle / path / text nodes.
2. Signature every node and group: structural fingerprint (type + size bucket + fill/stroke family + child signatures), position ignored.
3. Cluster by signature; buckets with ≥ 2 near-identical members are component candidates (a nav bar, a status pill, a table row, a card).
4. Rank candidates by (count × structural richness); name each from its text content ("Verified" → "Status pill") or a generic ("Card", "Row").
5. Promote: capture one member of each accepted cluster as a master, replace the rest with instances that sync.

## Result
A design file whose repeated parts are one component used many times — edit the
master once, every instance follows. Not a dumb trace.
