# 🌿 DRM Garden

An interactive 3D garden for learning **Design Research Methodology** (Blessing & Chakrabarti, 2009).

**Live:** https://apratimpanwar.github.io/drm-garden/

Every concept is a glowing tree, clustered by DRM stage. Every wiki-link is a branch between ideas. Take the **5-minute guided tour** to learn the four stages in order, or wander the garden freely and click any tree to read the full note.

## The four stages

| Stage | Name | Goal |
|-------|------|------|
| **1** | Research Clarification (RC) | Find a worthwhile, realistic research goal |
| **2** | Descriptive Study I (DS-I) | Understand the current situation; find the Key Factors |
| **3** | Prescriptive Study (PS) | Build design support to improve those factors |
| **4** | Descriptive Study II (DS-II) | Evaluate whether the support actually worked |

## Features

- **Guided tour** — walks the RC → DS-I → PS → DS-II flow with goals, key questions, and the notes that matter at each stage
- **Free exploration** — orbit/zoom the 3D garden, hover trees for descriptions, click to read
- **Followable links** — hover any arc or click any link chip to traverse the knowledge graph
- **Quick search** — `Ctrl+K` to find any note instantly
- **Fullscreen** — `F` to go fullscreen

## Built with

- [Three.js](https://threejs.org/) — WebGL 3D rendering with bloom post-processing
- [marked](https://marked.js.org/) — in-browser markdown rendering
- Pure static site — no build step, hosted free on GitHub Pages

## Updating content

The notes live in `notes.json`. To regenerate it from an Obsidian vault, re-run the extraction (each note needs `title`, `folder`, `description`, `tags`, `outLinks`, `content`).

---

Built from the [Garden of Design](https://github.com/ApratimPanwar/obsidian-garden-of-design) Obsidian plugin.
Course: DRM Gurukooll 2026, Prof. Amaresh Chakrabarti, CPDM, IISc Bangalore.
