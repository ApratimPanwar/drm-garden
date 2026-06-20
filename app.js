import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

// ═══════════════════════════════════════════════════════
//  DRM stage layout + guided-tour copy
// ═══════════════════════════════════════════════════════
const CLUSTERS = {
  "Overview":  { x: 0,    z: -42, color: "#BB8FCE" },
  "RC":        { x: -60,  z: 0,   color: "#45B7D1", stage: 1 },
  "DS-1":      { x: -20,  z: 0,   color: "#4ECDC4", stage: 2 },
  "PS":        { x: 20,   z: 0,   color: "#FFEAA7", stage: 3 },
  "DS-2":      { x: 60,   z: 0,   color: "#F1948A", stage: 4 },
  "Artefacts": { x: 0,    z: 44,  color: "#F0B27A" },
  "Lectures":  { x: 0,    z: 70,  color: "#98D8C8" },
};
const DEFAULT_COLOR = "#96CEB4";

function clusterColor(folder) {
  return (CLUSTERS[folder] && CLUSTERS[folder].color) || DEFAULT_COLOR;
}

// The guided tour — the heart of "learn the stages"
const TOUR = [
  {
    key: "Overview", label: "Intro", color: "#BB8FCE",
    stageNum: "The Big Picture",
    title: "What is DRM?",
    text: "<strong>Design Research Methodology</strong> (Blessing &amp; Chakrabarti, 2009) is a framework for doing design research rigorously. It has <strong>four stages</strong> that form a cycle — you clarify what success means, study how design works today, build support to improve it, then check whether the support actually worked.",
    goal: "Make design research systematic, evidence-based, and useful.",
    question: "How can we improve design in a way we can actually prove works?",
    pick: ["DRM Overview", "DRM Research Types", "ARC Diagram"],
  },
  {
    key: "RC", label: "RC", color: "#45B7D1",
    stageNum: "Stage 1 — Research Clarification",
    title: "Research Clarification",
    text: "Find a <strong>worthwhile and realistic</strong> research goal. Mostly literature-based: you sketch the current situation (<em>Reference Model</em>) and the desired one (<em>Impact Model</em>), decide what 'success' means (<em>Success Criteria</em>), and write an Overall Research Plan.",
    goal: "A clear research focus, questions/hypotheses, and measurable success criteria.",
    question: "What is worth improving, and how will we know if we succeeded?",
    pick: ["Research Clarification (RC)", "Overall Research Plan", "Research Paradigms"],
  },
  {
    key: "DS-1", label: "DS-I", color: "#4ECDC4",
    stageNum: "Stage 2 — Descriptive Study I",
    title: "Descriptive Study I",
    text: "<strong>Understand the existing situation.</strong> An empirical study of how design actually happens, to find the <em>Key Factors</em> that influence success. This confirms or revises your Reference Model and tells you exactly what to address.",
    goal: "Identify the Key Factors worth influencing — backed by evidence.",
    question: "What really drives success in the current situation?",
    pick: ["Descriptive Study 1 (DS-1)", "Research Questions", "Data Collection Methods", "Key Factors (KFs)"],
  },
  {
    key: "PS", label: "PS", color: "#FFEAA7",
    stageNum: "Stage 3 — Prescriptive Study",
    title: "Prescriptive Study",
    text: "<strong>Build the support.</strong> Using what DS-I revealed, you systematically conceptualise, elaborate, and realise <em>Design Support</em> (a method, tool, or guideline) to address the Key Factors. You also produce the intended Impact Model and a plan to introduce the support into practice.",
    goal: "A concrete piece of Design Support + how it is meant to create impact.",
    question: "What intervention will move the Key Factors in the right direction?",
    pick: ["Prescriptive Study (PS)", "Design Support", "Impact Model (IM)", "Introduction Plan (Support)"],
  },
  {
    key: "DS-2", label: "DS-II", color: "#F1948A",
    stageNum: "Stage 4 — Descriptive Study II",
    title: "Descriptive Study II",
    text: "<strong>Evaluate the support.</strong> An empirical study checking two things: <em>Application Evaluation</em> (is the support usable and used as intended?) and <em>Success Evaluation</em> (does it actually improve the Key Factors and, ultimately, success?). The findings feed back into the whole cycle.",
    goal: "Evidence of real impact — plus suggestions to improve the support.",
    question: "Did the support work, and how do we make it better?",
    pick: ["Descriptive Study 2 (DS-2)", "Success Criteria & MSC", "Validity Types", "Causality in Research"],
  },
];

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// ═══════════════════════════════════════════════════════
class DRMGarden {
  constructor() {
    this.notes = [];
    this.noteMap = new Map();
    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2(-999, -999);
    this.hoveredNote = null;
    this.hoveredConn = null;
    this.activeConns = [];
    this.connectionGroup = new THREE.Group();
    this.tourIndex = 0;
    this.tourActive = false;
    this._dragging = false;
  }

  async init() {
    const res = await fetch("notes.json");
    const data = await res.json();
    this.notes = data.map((n) => ({
      ...n,
      color: new THREE.Color(clusterColor(n.folder)),
      group: new THREE.Group(),
      position: new THREE.Vector3(),
      topNode: null,
      height: 4,
    }));
    for (const n of this.notes) {
      this.noteMap.set(n.title.toLowerCase(), n);
    }

    this.initThree();
    this.buildGarden();
    this.buildStagePath();
    this.buildParticles();
    this.populateSidebar();
    this.bindUI();
    this.animate();

    // Reveal
    document.getElementById("loader").classList.add("hidden");
    document.getElementById("landing").classList.remove("hidden");
  }

  // ── Three.js ──
  initThree() {
    this.container = document.getElementById("canvas-wrap");
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050508);
    this.scene.fog = new THREE.FogExp2(0x050508, 0.0065);

    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 600);
    this.camera.position.set(0, 40, 110);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.15;
    this.controls.maxPolarAngle = Math.PI * 0.86;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 220;
    this.controls.target.set(0, 6, 0);
    this.controls.addEventListener("start", () => { this._dragging = true; });
    this.controls.addEventListener("end", () => { setTimeout(() => { this._dragging = false; }, 60); });

    this.scene.add(new THREE.AmbientLight(0x222233, 0.6));
    const dir = new THREE.DirectionalLight(0xffffff, 0.35);
    dir.position.set(20, 40, 20);
    this.scene.add(dir);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshStandardMaterial({ color: 0x0a0a12, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.5;
    this.scene.add(ground);

    const renderPass = new RenderPass(this.scene, this.camera);
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.85, 0.45, 0.28);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(renderPass);
    this.composer.addPass(bloom);

    this.scene.add(this.connectionGroup);
    window.addEventListener("resize", () => this.onResize());
  }

  clusterCenter(folder) {
    const c = CLUSTERS[folder] || { x: 0, z: 0 };
    return new THREE.Vector3(c.x, 0, c.z);
  }

  buildGarden() {
    const groups = new Map();
    for (const n of this.notes) {
      if (!groups.has(n.folder)) groups.set(n.folder, []);
      groups.get(n.folder).push(n);
    }

    let fi = 0;
    for (const [folder, arr] of groups) {
      const center = this.clusterCenter(folder);
      const rand = seededRandom(fi * 1000 + 42);
      arr.forEach((note, ni) => {
        const ang = (ni / arr.length) * Math.PI * 2;
        const r = 4 + rand() * 9;
        note.position.set(center.x + Math.cos(ang) * r, 0, center.z + Math.sin(ang) * r);
        note.group.position.copy(note.position);
        const height = 4 + rand() * 7;
        note.height = height;
        this.createTree(note, height, 3 + Math.floor(rand() * 4), rand);
        this.scene.add(note.group);
      });
      fi++;
    }
  }

  createTree(note, height, branches, rand) {
    const color = note.color;
    const g = note.group;

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.16, height, 6),
      new THREE.MeshStandardMaterial({
        color: color.clone().multiplyScalar(0.5),
        emissive: color.clone().multiplyScalar(0.15),
        roughness: 0.8,
      })
    );
    trunk.position.y = height / 2;
    trunk.userData.note = note;
    g.add(trunk);

    const topNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 16, 16),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending })
    );
    topNode.position.y = height + 0.4;
    topNode.userData.note = note;
    g.add(topNode);
    note.topNode = topNode;

    this.createLabel(note, height + 1.6);
    this.createBranch(g, note, new THREE.Vector3(0, height, 0), height * 0.5, branches, 0, rand);
  }

  createLabel(note, y) {
    const title = note.title.length > 24 ? note.title.slice(0, 22) + "…" : note.title;
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 72;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(5,5,8,0.72)";
    ctx.beginPath(); ctx.roundRect(8, 8, 496, 54, 10); ctx.fill();
    ctx.fillStyle = "#" + note.color.getHexString();
    ctx.font = "bold 24px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(title, 256, 48);
    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.9, depthWrite: false }));
    sprite.position.y = y;
    sprite.scale.set(12, 1.7, 1);
    sprite.userData.note = note;
    note.group.add(sprite);
  }

  createBranch(g, note, origin, length, count, depth, rand) {
    if (depth > 3 || length < 0.3) return;
    const color = note.color;
    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2;
      const pitch = Math.PI * 0.15 + rand() * Math.PI * 0.35;
      const dir = new THREE.Vector3(Math.sin(pitch) * Math.cos(angle), Math.cos(pitch), Math.sin(pitch) * Math.sin(angle));
      const end = origin.clone().add(dir.multiplyScalar(length));
      const geo = new THREE.BufferGeometry().setFromPoints([origin, end]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
        color: color.clone().multiplyScalar(0.6 + depth * 0.1),
        transparent: true, opacity: 0.7 - depth * 0.15,
      }));
      line.userData.note = note;
      g.add(line);
      if (depth >= 1) {
        const leaf = new THREE.Mesh(
          new THREE.SphereGeometry(0.14 + rand() * 0.2, 6, 6),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 + rand() * 0.3, blending: THREE.AdditiveBlending })
        );
        leaf.position.copy(end);
        leaf.userData.note = note;
        g.add(leaf);
      }
      this.createBranch(g, note, end, length * 0.6, Math.max(1, count - 1), depth + 1, rand);
    }
  }

  // ── Stage path: glowing spine RC→DS-1→PS→DS-2 ──
  buildStagePath() {
    const order = ["RC", "DS-1", "PS", "DS-2"];
    const pts = order.map((k) => {
      const c = CLUSTERS[k];
      return new THREE.Vector3(c.x, 0.05, c.z);
    });

    // Ground ribbon
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending,
      }));
      this.scene.add(line);
    }

    // Numbered stage markers
    order.forEach((k, i) => {
      const c = CLUSTERS[k];
      this.createStageMarker(i + 1, c.x, c.z, c.color);
      this.createGroundLabel(k, c.x, c.z, c.color);
    });
    // Non-stage cluster labels
    ["Overview", "Artefacts", "Lectures"].forEach((k) => {
      const c = CLUSTERS[k];
      this.createGroundLabel(k, c.x, c.z, c.color);
    });
  }

  createStageMarker(num, x, z, hex) {
    const canvas = document.createElement("canvas");
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext("2d");
    ctx.beginPath(); ctx.arc(128, 128, 110, 0, Math.PI * 2);
    ctx.strokeStyle = hex; ctx.lineWidth = 8; ctx.globalAlpha = 0.9; ctx.stroke();
    ctx.fillStyle = hex; ctx.globalAlpha = 1;
    ctx.font = "bold 150px 'Courier New', monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(num), 128, 138);
    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.85, depthWrite: false }));
    sprite.position.set(x, 22, z);
    sprite.scale.set(7, 7, 1);
    this.scene.add(sprite);
  }

  createGroundLabel(text, x, z, hex) {
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = hex; ctx.globalAlpha = 0.55;
    ctx.font = "bold 30px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(text.toUpperCase(), 256, 44);
    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.6 }));
    sprite.position.set(x, -0.1, z);
    sprite.scale.set(20, 2.5, 1);
    this.scene.add(sprite);
  }

  buildParticles() {
    const count = 900;
    const pos = new Float32Array(count * 3);
    this.pSpeed = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 200;
      pos[i * 3 + 1] = Math.random() * 55;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 200;
      this.pSpeed.push(0.004 + Math.random() * 0.018);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    this.particles = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.13, color: 0xffffff, transparent: true, opacity: 0.28,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.scene.add(this.particles);
  }

  // ── Connections ──
  showConnections(note) {
    this.clearConnections();
    const connected = new Set();
    for (const link of note.outLinks) {
      const t = this.noteMap.get(link.toLowerCase());
      if (t && t !== note) { connected.add(t); this.activeConns.push(this.drawConn(note, t, note.color, 0.72, "outgoing")); }
    }
    for (const other of this.notes) {
      if (other === note) continue;
      for (const link of other.outLinks) {
        if (link.toLowerCase() === note.title.toLowerCase()) {
          connected.add(other);
          this.activeConns.push(this.drawConn(other, note, other.color, 0.4, "incoming"));
        }
      }
    }
    for (const n of this.notes) {
      if (n === note || connected.has(n)) continue;
      n.group.traverse((c) => {
        if (c.material) {
          if (!c.material.userData) c.material.userData = {};
          if (c.material.userData.baseOp === undefined) c.material.userData.baseOp = c.material.opacity;
          c.material.opacity = 0.07;
        }
      });
    }
  }

  drawConn(from, to, color, opacity, type) {
    const s = from.position.clone(); s.y = from.height + 0.4;
    const e = to.position.clone(); e.y = to.height + 0.4;
    const dist = s.distanceTo(e);
    const mid = s.clone().add(e).multiplyScalar(0.5); mid.y += 4 + dist * 0.12;
    const curve = new THREE.QuadraticBezierCurve3(s, mid, e);
    const pts = curve.getPoints(40);
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    line.material.userData = { connBaseOp: opacity };
    this.connectionGroup.add(line);
    let hitMesh = null;
    try {
      hitMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.5, 4, false),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      this.connectionGroup.add(hitMesh);
    } catch (e) {}
    return { line, hitMesh, from, to, type };
  }

  clearConnections() {
    this.connectionGroup.traverse((c) => {
      if (c.geometry) c.geometry.dispose();
      if (c.material) c.material.dispose();
    });
    this.connectionGroup.clear();
    this.activeConns = [];
    this.hoveredConn = null;
    document.getElementById("link-hover").classList.add("hidden");
    this.restoreOpacity();
  }

  restoreOpacity() {
    for (const n of this.notes) {
      n.group.traverse((c) => {
        if (c.material && c.material.userData && c.material.userData.baseOp !== undefined) {
          c.material.opacity = c.material.userData.baseOp;
          delete c.material.userData.baseOp;
        }
      });
    }
  }

  // ── Raycasting ──
  updateRaycast() {
    this.raycaster.setFromCamera(this.mouse, this.camera);

    // connection arcs first
    const hitMeshes = this.activeConns.map((c) => c.hitMesh).filter(Boolean);
    let conn = null;
    if (hitMeshes.length) {
      const hits = this.raycaster.intersectObjects(hitMeshes, false);
      if (hits.length) conn = this.activeConns.find((c) => c.hitMesh === hits[0].object) || null;
    }
    if (conn !== this.hoveredConn) {
      if (this.hoveredConn) {
        const m = this.hoveredConn.line.material; m.opacity = m.userData.connBaseOp || 0.4;
      }
      this.hoveredConn = conn;
      if (conn) { conn.line.material.opacity = 1; this.container.style.cursor = "pointer"; }
    }
    if (this.hoveredConn) { this.container.style.cursor = "pointer"; return; }

    // trees
    let closest = null, dist = Infinity;
    for (const note of this.notes) {
      if (!note.group.visible) continue;
      const meshes = [];
      note.group.traverse((c) => { if (c.isMesh || c.isLine) meshes.push(c); });
      const hits = this.raycaster.intersectObjects(meshes, false);
      if (hits.length && hits[0].distance < dist) { dist = hits[0].distance; closest = note; }
    }
    if (closest !== this.hoveredNote) {
      if (closest) {
        this.hoveredNote = closest;
        this.showInfo(closest);
        this.showConnections(closest);
        this.container.style.cursor = "pointer";
      } else {
        this.hoveredNote = null;
        document.getElementById("info-panel").classList.add("hidden");
        if (!this.tourActive) this.clearConnections();
        this.container.style.cursor = "default";
      }
    }
  }

  showInfo(note) {
    const p = document.getElementById("info-panel");
    p.classList.remove("hidden");
    const cs = note.color.getStyle();
    p.innerHTML = `
      <div class="info-folder" style="color:${cs}">${note.folder || "Root"}</div>
      <h3 style="color:${cs}">${note.title}</h3>
      ${note.description ? `<div class="info-desc">${note.description}</div>` : ""}
      ${note.tags.length ? `<div class="info-tags">${note.tags.map((t) => `<span class="info-tag" style="color:${cs}">#${t}</span>`).join("")}</div>` : ""}
      ${note.outLinks.length ? `<div class="info-hint">${note.outLinks.length} link${note.outLinks.length > 1 ? "s" : ""} · click to read</div>` : `<div class="info-hint">Click to read</div>`}
    `;
  }

  // ── Note reading panel ──
  renderMarkdown(text) {
    const processed = text.replace(/\[\[([^\]]+)\]\]/g, (m, inner) => {
      const [target, alias] = inner.split("|");
      const tgt = target.split("#")[0].trim();
      const label = (alias || target).trim();
      const exists = this.noteMap.has(tgt.toLowerCase());
      return `<a class="wl${exists ? "" : " dead"}" data-target="${tgt.replace(/"/g, "&quot;")}">${label}</a>`;
    });
    return marked.parse(processed);
  }

  openNote(note) {
    const panel = document.getElementById("note-panel");
    const el = document.getElementById("note-content");
    panel.classList.remove("hidden");
    const cs = note.color.getStyle();

    let linkChips = "";
    if (note.outLinks.length) {
      linkChips = `<div class="note-links-row">` + note.outLinks.map((l) => {
        const t = this.noteMap.get(l.toLowerCase());
        if (t) return `<button class="link-chip" data-target="${l.replace(/"/g, "&quot;")}" style="border-color:${t.color.getStyle()};color:${t.color.getStyle()}">${l}</button>`;
        return `<button class="link-chip dead">${l}</button>`;
      }).join("") + `</div>`;
    }

    el.innerHTML = `
      <div class="note-folder-badge" style="color:${cs}">📁 ${note.folder || "Root"} ${note.tags.map((t) => "#" + t).join(" ")}</div>
      <h1 class="note-title" style="color:${cs}">${note.title}</h1>
      ${note.description ? `<div class="note-desc">${note.description}</div>` : ""}
      ${linkChips}
      <div class="note-body">${this.renderMarkdown(note.content)}</div>
    `;
    el.scrollTop = 0;
    document.querySelector(".note-panel").scrollTop = 0;

    // wire chips + inline wikilinks
    el.querySelectorAll(".link-chip[data-target]").forEach((b) => {
      b.addEventListener("click", (e) => { e.stopPropagation(); this.goToNoteByName(b.dataset.target); });
    });
    el.querySelectorAll("a.wl:not(.dead)").forEach((a) => {
      a.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); this.goToNoteByName(a.dataset.target); });
    });
  }

  goToNoteByName(name) {
    const n = this.noteMap.get(name.toLowerCase());
    if (!n) return;
    this.openNote(n);
    this.flyTo(n.position, 18);
    this.showConnections(n);
  }

  // ── Camera ──
  flyTo(target, distance = 22) {
    const dir = new THREE.Vector3().subVectors(this.camera.position, target).normalize();
    const finalPos = target.clone().add(dir.multiplyScalar(distance));
    finalPos.y = Math.max(finalPos.y, 9);
    this.controls.autoRotate = false;
    const startPos = this.camera.position.clone();
    const startTgt = this.controls.target.clone();
    const endTgt = target.clone(); endTgt.y += 4;
    let t = 0;
    const step = () => {
      t += 0.025;
      if (t >= 1) { if (!this.tourActive) { this.controls.autoRotate = true; this.controls.autoRotateSpeed = 0.1; } return; }
      const e = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(startPos, finalPos, e);
      this.controls.target.lerpVectors(startTgt, endTgt, e);
      requestAnimationFrame(step);
    };
    step();
  }

  // ── Sidebar ──
  populateSidebar() {
    const order = ["Overview", "RC", "DS-1", "PS", "DS-2", "Artefacts", "Lectures"];
    const present = [...new Set(this.notes.map((n) => n.folder))];
    const folders = order.filter((f) => present.includes(f)).concat(present.filter((f) => !order.includes(f)));
    const fl = document.getElementById("folder-list");
    fl.innerHTML = "";
    for (const f of folders) {
      const c = CLUSTERS[f] || {};
      const el = document.createElement("div");
      el.className = "folder-item";
      el.innerHTML = `<span class="dot" style="background:${clusterColor(f)}"></span>${f || "Root"}${c.stage ? `<span class="stage-num">Stage ${c.stage}</span>` : ""}`;
      el.addEventListener("click", () => this.focusFolder(f));
      el.addEventListener("mouseenter", () => this.highlightFolder(f));
      el.addEventListener("mouseleave", () => { if (!this.tourActive) this.restoreOpacity(); });
      fl.appendChild(el);
    }

    const counts = new Map();
    for (const n of this.notes) for (const t of n.tags) counts.set(t, (counts.get(t) || 0) + 1);
    const tl = document.getElementById("tag-list");
    tl.innerHTML = "";
    [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).forEach(([tag, c]) => {
      const el = document.createElement("div");
      el.className = "tag-item";
      el.textContent = `#${tag} (${c})`;
      el.addEventListener("click", () => this.focusTag(tag));
      el.addEventListener("mouseenter", () => this.highlightTag(tag));
      el.addEventListener("mouseleave", () => { if (!this.tourActive) this.restoreOpacity(); });
      tl.appendChild(el);
    });
  }

  focusFolder(folder) {
    const ns = this.notes.filter((n) => n.folder === folder);
    if (!ns.length) return;
    this.flyTo(this.clusterCenter(folder).setY(4), 34);
    this.highlightFolder(folder);
  }
  highlightFolder(folder) {
    for (const n of this.notes) {
      const dim = n.folder !== folder;
      n.group.traverse((c) => {
        if (c.material) {
          if (!c.material.userData) c.material.userData = {};
          if (c.material.userData.baseOp === undefined) c.material.userData.baseOp = c.material.opacity;
          c.material.opacity = dim ? 0.07 : c.material.userData.baseOp;
        }
      });
    }
  }
  focusTag(tag) {
    const ns = this.notes.filter((n) => n.tags.includes(tag));
    if (!ns.length) return;
    const center = new THREE.Vector3();
    ns.forEach((n) => center.add(n.position));
    center.divideScalar(ns.length).setY(4);
    this.flyTo(center, 40);
    this.highlightTag(tag);
  }
  highlightTag(tag) {
    for (const n of this.notes) {
      const has = n.tags.includes(tag);
      n.group.traverse((c) => {
        if (c.material) {
          if (!c.material.userData) c.material.userData = {};
          if (c.material.userData.baseOp === undefined) c.material.userData.baseOp = c.material.opacity;
          c.material.opacity = has ? c.material.userData.baseOp : 0.07;
        }
      });
    }
  }

  filterTrees(q) {
    q = q.toLowerCase();
    for (const n of this.notes) {
      const match = !q || n.title.toLowerCase().includes(q) || n.folder.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q)) || n.content.toLowerCase().includes(q);
      n.group.visible = match;
    }
  }

  // ── Guided Tour ──
  startTour(idx = 0) {
    this.tourActive = true;
    this.tourIndex = idx;
    document.getElementById("landing").classList.add("hidden");
    document.getElementById("note-panel").classList.add("hidden");
    document.getElementById("tour-panel").classList.remove("hidden");
    this.controls.autoRotate = false;
    this.renderTourStep();
  }
  exitTour() {
    this.tourActive = false;
    document.getElementById("tour-panel").classList.add("hidden");
    this.clearConnections();
    this.controls.autoRotate = true;
  }
  tourGo(delta) {
    const next = this.tourIndex + delta;
    if (next < 0 || next >= TOUR.length) { if (next >= TOUR.length) this.exitTour(); return; }
    this.tourIndex = next;
    this.renderTourStep();
  }
  renderTourStep() {
    const step = TOUR[this.tourIndex];
    const center = this.clusterCenter(step.key).setY(5);
    this.flyTo(center, step.key === "Overview" ? 40 : 34);

    // highlight this cluster + connections of its main note
    this.highlightFolder(step.key);
    const main = this.noteMap.get(step.pick[0].toLowerCase());
    if (main) this.showConnections(main);

    // progress
    const prog = document.getElementById("tour-progress");
    prog.innerHTML = TOUR.map((s, i) => {
      const cls = i === this.tourIndex ? "active" : (i < this.tourIndex ? "done" : "");
      return `<div class="tour-step-pill ${cls}" data-idx="${i}" style="color:${s.color}">
        <div class="tour-step-bar"></div><div class="tour-step-label">${s.label}</div></div>`;
    }).join("");
    prog.querySelectorAll(".tour-step-pill").forEach((p) => {
      p.addEventListener("click", () => { this.tourIndex = +p.dataset.idx; this.renderTourStep(); });
    });

    // body
    const chips = step.pick.map((name) => {
      const n = this.noteMap.get(name.toLowerCase());
      if (!n) return "";
      return `<button class="tour-chip" data-target="${name.replace(/"/g, "&quot;")}" style="border-color:${n.color.getStyle()};color:${n.color.getStyle()}">${name}</button>`;
    }).join("");

    document.getElementById("tour-body").innerHTML = `
      <div class="tour-stage-num" style="color:${step.color}">${step.stageNum}</div>
      <div class="tour-title" style="color:${step.color}">${step.title}</div>
      <div class="tour-text">${step.text}</div>
      <div class="tour-meta">
        <div class="tour-meta-block"><div class="tour-meta-label">Goal</div><div class="tour-meta-val">${step.goal}</div></div>
        <div class="tour-meta-block"><div class="tour-meta-label">Key question</div><div class="tour-meta-val">${step.question}</div></div>
      </div>
      <div class="tour-meta-label">Open a note ↓</div>
      <div class="tour-chips">${chips}</div>
    `;
    document.querySelectorAll(".tour-chip[data-target]").forEach((b) => {
      b.addEventListener("click", () => this.goToNoteByName(b.dataset.target));
    });

    const next = document.getElementById("tour-next");
    next.textContent = this.tourIndex === TOUR.length - 1 ? "Finish ✓" : "Next ›";
    document.getElementById("tour-prev").style.visibility = this.tourIndex === 0 ? "hidden" : "visible";
  }

  // ── UI binding ──
  bindUI() {
    const rdom = this.renderer.domElement;
    rdom.addEventListener("mousemove", (e) => {
      const r = this.container.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.mouse.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    });
    rdom.addEventListener("click", () => {
      if (this._dragging) return;
      if (this.hoveredConn) { this.showConnPanel(this.hoveredConn); return; }
      if (this.hoveredNote) { this.openNote(this.hoveredNote); this.flyTo(this.hoveredNote.position, 18); }
    });

    document.getElementById("btn-tour").addEventListener("click", () => this.startTour(0));
    document.getElementById("sidebar-tour").addEventListener("click", () => this.startTour(0));
    document.getElementById("btn-explore").addEventListener("click", () => {
      document.getElementById("landing").classList.add("hidden");
      this.controls.autoRotate = true;
    });
    document.querySelectorAll(".flow-node").forEach((el) => {
      el.addEventListener("click", () => this.startTour(+el.dataset.stage));
    });

    document.getElementById("note-close").addEventListener("click", () => {
      document.getElementById("note-panel").classList.add("hidden");
      if (!this.tourActive) this.clearConnections();
    });
    document.getElementById("tour-next").addEventListener("click", () => this.tourGo(1));
    document.getElementById("tour-prev").addEventListener("click", () => this.tourGo(-1));
    document.getElementById("tour-exit").addEventListener("click", () => this.exitTour());

    document.getElementById("btn-home").addEventListener("click", () => {
      this.exitTour();
      document.getElementById("note-panel").classList.add("hidden");
      document.getElementById("landing").classList.remove("hidden");
    });
    document.getElementById("btn-fs").addEventListener("click", () => this.toggleFS());

    document.getElementById("sidebar-search").addEventListener("input", (e) => this.filterTrees(e.target.value));

    this.bindSearchOverlay();

    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); this.openSearch(); }
      else if (e.key.toLowerCase() === "f" && !this.isTyping(e)) { this.toggleFS(); }
      else if (e.key === "Escape") {
        document.getElementById("search-overlay").classList.add("hidden");
        document.getElementById("note-panel").classList.add("hidden");
      } else if (this.tourActive && e.key === "ArrowRight") this.tourGo(1);
      else if (this.tourActive && e.key === "ArrowLeft") this.tourGo(-1);
    });
  }
  isTyping(e) {
    const t = e.target;
    return t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA");
  }

  showConnPanel(conn) {
    const p = document.getElementById("link-hover");
    p.classList.remove("hidden");
    const labels = { outgoing: "Wiki-link", incoming: "Incoming link", tag: "Shared tags" };
    p.innerHTML = `
      <div class="conn-close">✕</div>
      <div class="link-conn-label">${labels[conn.type]}</div>
      <div class="link-conn-row">
        <button class="conn-node-btn" id="conn-from" style="border-color:${conn.from.color.getStyle()};color:${conn.from.color.getStyle()}">${conn.from.title}</button>
        <div class="conn-arrow">${conn.type === "incoming" ? "←" : "→"}</div>
        <button class="conn-node-btn" id="conn-to" style="border-color:${conn.to.color.getStyle()};color:${conn.to.color.getStyle()}">${conn.to.title}</button>
      </div>`;
    p.querySelector(".conn-close").addEventListener("click", () => p.classList.add("hidden"));
    p.querySelector("#conn-from").addEventListener("click", () => { p.classList.add("hidden"); this.goToNoteByName(conn.from.title); });
    p.querySelector("#conn-to").addEventListener("click", () => { p.classList.add("hidden"); this.goToNoteByName(conn.to.title); });
  }

  bindSearchOverlay() {
    const overlay = document.getElementById("search-overlay");
    const input = document.getElementById("search-main");
    const results = document.getElementById("search-results");
    input.addEventListener("input", () => {
      const q = input.value.toLowerCase().trim();
      results.innerHTML = "";
      if (!q) return;
      const matches = this.notes.filter((n) =>
        n.title.toLowerCase().includes(q) || n.folder.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q)) || n.description.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q)).slice(0, 14);
      if (!matches.length) { results.innerHTML = `<div class="search-empty">No notes found</div>`; return; }
      matches.forEach((n) => {
        const item = document.createElement("div");
        item.className = "search-result-item";
        item.innerHTML = `
          <span class="dot" style="background:${n.color.getStyle()}"></span>
          <div class="search-result-info">
            <div class="search-result-title">${n.title}</div>
            ${n.description ? `<div class="search-result-desc">${n.description}</div>` : ""}
          </div>
          <span class="search-result-folder" style="color:${n.color.getStyle()}">${n.folder}</span>`;
        item.addEventListener("click", () => { overlay.classList.add("hidden"); this.goToNoteByName(n.title); });
        results.appendChild(item);
      });
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") overlay.classList.add("hidden");
      if (e.key === "Enter") { const f = results.querySelector(".search-result-item"); if (f) f.click(); }
    });
    overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.add("hidden"); });
  }
  openSearch() {
    const overlay = document.getElementById("search-overlay");
    overlay.classList.remove("hidden");
    const input = document.getElementById("search-main");
    input.value = ""; document.getElementById("search-results").innerHTML = "";
    setTimeout(() => input.focus(), 40);
  }

  toggleFS() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  }

  onResize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h); this.composer.setSize(w, h);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const t = this.clock.getElapsedTime();

    const pa = this.particles.geometry.attributes.position.array;
    for (let i = 0; i < this.pSpeed.length; i++) {
      pa[i * 3 + 1] += this.pSpeed[i];
      pa[i * 3] += Math.sin(t * 0.5 + i) * 0.003;
      if (pa[i * 3 + 1] > 55) { pa[i * 3 + 1] = 0; pa[i * 3] = (Math.random() - 0.5) * 200; pa[i * 3 + 2] = (Math.random() - 0.5) * 200; }
    }
    this.particles.geometry.attributes.position.needsUpdate = true;

    this.notes.forEach((n, i) => {
      n.group.rotation.y = Math.sin(t * 0.3 + i * 0.7) * 0.01;
      n.group.position.y = n.position.y + Math.sin(t * 0.5 + i * 1.3) * 0.05;
      if (n.topNode) {
        const pulse = 0.8 + 0.2 * Math.sin(t * 2.2 + i * 0.9);
        n.topNode.material.opacity = pulse;
        n.topNode.scale.setScalar(1 + 0.08 * Math.sin(t * 2.2 + i * 0.9));
      }
    });

    this.connectionGroup.children.forEach((c, i) => {
      if (c.isLine && c.material) {
        const base = c.material.userData?.connBaseOp ?? c.material.opacity;
        c.material.userData.connBaseOp = base;
        c.material.opacity = base * (0.55 + 0.45 * Math.sin(t * 2.5 + i));
      }
    });

    this.updateRaycast();
    this.controls.update();
    this.composer.render();
  }
}

const garden = new DRMGarden();
garden.init().catch((err) => {
  console.error(err);
  document.getElementById("loader").innerHTML = `<div style="color:#F1948A;text-align:center;font-family:monospace">Failed to load garden.<br><small>${err.message}</small></div>`;
});
