// @ts-nocheck
import * as THREE from 'three';
import { MUSEUM_ITEMS, WING_TELEPORTS } from '@/data/museumData';

export function initMuseumEngine(onIconsRefresh: () => void): () => void {
// =========================================================================
    // 2. THREE.JS MUSEUM ARCHITECTURE & SCENE SETUP
    // =========================================================================
    const canvas = document.getElementById('museum-canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04070d);
    scene.fog = new THREE.FogExp2(0x04070d, 0.014);

    // Procedural Pixar Studio Reflection Map (PMREM) for glossy/metallic specular highlights
    try {
      const envCanvas = document.createElement('canvas');
      envCanvas.width = 512; envCanvas.height = 256;
      const ectx = envCanvas.getContext('2d');
      const grad = ectx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0.0, '#fef3c7');
      grad.addColorStop(0.22, '#38bdf8');
      grad.addColorStop(0.5, '#0f172a');
      grad.addColorStop(1.0, '#020617');
      ectx.fillStyle = grad;
      ectx.fillRect(0, 0, 512, 256);
      // Overhead softbox studio highlights
      ectx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ectx.fillRect(70, 22, 120, 28);
      ectx.fillRect(310, 22, 120, 28);
      const envTex = new THREE.CanvasTexture(envCanvas);
      envTex.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromEquirectangular(envTex).texture;
      envTex.dispose();
      pmrem.dispose();
    } catch (_) {}

    // Shared Pixar Soft Contact Shadow Texture
    const contactShadowTex = (() => {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
      g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
      g.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })();

    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 220);
    camera.position.set(0, 2.2, 11);

    let yaw = 0;
    let pitch = 0;
    let glideState = null;
    let orbitMode = false;
    let orbitAngle = 0;
    const keys = {};
    const touchMoves = { forward: false, backward: false, left: false, right: false };

    const ambientLight = new THREE.AmbientLight(0x94a3b8, 0.6);
    scene.add(ambientLight);
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.72);
    scene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 0.85);
    keyLight.position.set(18, 28, 16);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-20, 18, -18);
    scene.add(rimLight);

    const rotundaLight = new THREE.PointLight(0x22d3ee, 2.4, 36);
    rotundaLight.position.set(0, 10, 0);
    scene.add(rotundaLight);

    [
      { color: 0x06b6d4, pos: [0, 7, -26] },
      { color: 0xf43f5e, pos: [34, 7, 0] },
      { color: 0xa855f7, pos: [-30, 7, 0] },
      { color: 0x10b981, pos: [0, 7, 30] }
    ].forEach(wl => {
      const pl = new THREE.PointLight(wl.color, 1.9, 40);
      pl.position.set(...wl.pos);
      scene.add(pl);
    });

    // Reflective Obsidian Floor & Grid
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshStandardMaterial({ color: 0x070b14, roughness: 0.2, metalness: 0.8 })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const gridHelper = new THREE.GridHelper(150, 75, 0x1e293b, 0x0f172a);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    // Rotunda Rings, Skylight Oculus & Columns
    const rotundaRing = new THREE.Mesh(
      new THREE.RingGeometry(11.6, 11.8, 64),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.4, side: THREE.DoubleSide })
    );
    rotundaRing.rotation.x = -Math.PI / 2;
    rotundaRing.position.y = 0.02;
    scene.add(rotundaRing);

    const oculusRing = new THREE.Mesh(
      new THREE.TorusGeometry(9.5, 0.08, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
    );
    oculusRing.rotation.x = Math.PI / 2;
    oculusRing.position.y = 11.2;
    scene.add(oculusRing);

    const pillarGeo = new THREE.CylinderGeometry(0.35, 0.42, 11, 16);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.7 });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(ang) * 12;
      const pz = Math.sin(ang) * 12;
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(px, 5.5, pz);
      scene.add(pillar);

      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.03, 8, 24), trimMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.set(px, 1.2, pz);
      scene.add(trim);
    }

    // Wing Entrance Architectural Portals + Glowing Signage Banners
    function createWingBanner(text, colorHex) {
      const c = document.createElement('canvas');
      c.width = 640;
      c.height = 110;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'rgba(4, 7, 13, 0.9)';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = '#' + colorHex.toString(16).padStart(6, '0');
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, c.width - 6, c.height - 6);
      ctx.fillStyle = '#' + colorHex.toString(16).padStart(6, '0');
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, c.width / 2, c.height / 2);
      const tex = new THREE.CanvasTexture(c);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      sprite.scale.set(5.6, 0.96, 1);
      return sprite;
    }

    function addWingArch(x, z, rotY, title, colorHex) {
      const arch = new THREE.Group();
      arch.position.set(x, 0, z);
      arch.rotation.y = rotY;
      const postMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.8 });
      const glowMat = new THREE.MeshBasicMaterial({ color: colorHex });

      const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.2, 0.45), postMat);
      leftP.position.set(-4.2, 3.1, 0);
      const rightP = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.2, 0.45), postMat);
      rightP.position.set(4.2, 3.1, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(8.85, 0.35, 0.45), postMat);
      beam.position.set(0, 6.2, 0);
      const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.08, 0.5), glowMat);
      neonStrip.position.set(0, 6.0, 0);

      const banner = createWingBanner(title, colorHex);
      banner.position.set(0, 7.0, 0);

      arch.add(leftP, rightP, beam, neonStrip, banner);
      scene.add(arch);
    }

    addWingArch(0, -13.5, 0, 'HALL OF INNOVATIONS', 0x06b6d4);
    addWingArch(13.5, 0, -Math.PI / 2, 'THE BREACH VAULT', 0xf43f5e);
    addWingArch(-13.5, 0, Math.PI / 2, 'UNSOLVED MYSTERIES', 0xa855f7);
    addWingArch(0, 13.5, Math.PI, 'PATTERN LAB & ARCHIVE', 0x10b981);

    // Glowing Wing Floor Pathways
    function addPathway(x, z, w, d, colorHex) {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.025, z);
      scene.add(mesh);
    }
    addPathway(0, -24, 2.2, 26, 0x06b6d4);
    addPathway(32, 0, 40, 2.2, 0xf43f5e);
    addPathway(-27, 0, 32, 2.2, 0xa855f7);
    addPathway(0, 28, 2.2, 30, 0x10b981);

    // Central Museum Identity Monument: THE CYBER AEGIS & LIVING CIPHER CREST
    const spireGroup = new THREE.Group();

    // 1. Tiered Architectural Monument Plinth (y = 0..1.35)
    const monBase1 = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.6, 0.35, 32),
      new THREE.MeshStandardMaterial({ color: 0x090f1c, roughness: 0.25, metalness: 0.85 })
    );
    monBase1.position.y = 0.175;
    const monBase2 = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.75, 0.85, 32),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.18, metalness: 0.88 })
    );
    monBase2.position.y = 0.78;
    const monTrim = new THREE.Mesh(
      new THREE.TorusGeometry(2.42, 0.055, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.35, roughness: 0.18, metalness: 0.9 })
    );
    monTrim.rotation.x = Math.PI / 2;
    monTrim.position.y = 1.22;
    spireGroup.add(monBase1, monBase2, monTrim);

    // Illuminated Front Museum Identity Plaque facing visitor spawn (z > 0)
    const crestPlaqueTex = (() => {
      const c = document.createElement('canvas');
      c.width = 768; c.height = 192;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#060c18';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, c.width - 36, c.height - 36);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 24px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('OFFICIAL MUSEUM MONUMENT · EST. 1976–2025', c.width / 2, 60);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 46px sans-serif';
      ctx.fillText('THE 3D CYBER MUSEUM', c.width / 2, 118);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('ARCHIVE OF CRYPTOGRAPHY · BREACHES · MYSTERIES · AI DEFENSE', c.width / 2, 160);
      return new THREE.CanvasTexture(c);
    })();
    const crestPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 0.85),
      new THREE.MeshBasicMaterial({ map: crestPlaqueTex })
    );
    crestPlaque.position.set(0, 1.0, 2.72);
    crestPlaque.rotation.x = -0.22;
    spireGroup.add(crestPlaque);

    // 2. Sculpted 3D Beveled Cyber Aegis Shield Emblem (Hero Centerpiece)
    const aegisGroup = new THREE.Group();
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(0, 1.45);
    shieldShape.bezierCurveTo(0.85, 1.38, 1.28, 1.05, 1.25, 0.45);
    shieldShape.bezierCurveTo(1.22, -0.45, 0.65, -1.15, 0, -1.55);
    shieldShape.bezierCurveTo(-0.65, -1.15, -1.22, -0.45, -1.25, 0.45);
    shieldShape.bezierCurveTo(-1.28, 1.05, -0.85, 1.38, 0, 1.45);

    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.28, roughness: 0.16, metalness: 0.9 });
    const titaniumMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.88 });
    const obsidianShieldMat = new THREE.MeshStandardMaterial({ color: 0x0b1324, roughness: 0.12, metalness: 0.78 });
    const cyanGlowMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85, roughness: 0.1, metalness: 0.35 });

    const outerShieldGeo = new THREE.ExtrudeGeometry(shieldShape, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 4 });
    outerShieldGeo.center();
    const outerShield = new THREE.Mesh(outerShieldGeo, brassMat);

    const innerShieldGeo = new THREE.ExtrudeGeometry(shieldShape, { depth: 0.32, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 3 });
    innerShieldGeo.center();
    const innerShield = new THREE.Mesh(innerShieldGeo, obsidianShieldMat);
    innerShield.scale.set(0.86, 0.86, 1.02);

    // Iconic Glowing Padlock / Keyhole Emblem inlaid on both faces of the Aegis Shield
    [-1, 1].forEach(side => {
      const zOff = side * 0.22;
      const lockShackle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 12, 24, Math.PI), cyanGlowMat);
      lockShackle.position.set(0, 0.22, zOff);
      const lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.56, 0.08), titaniumMat);
      lockBox.position.set(0, -0.1, zOff);
      const keyCircle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 16), cyanGlowMat);
      keyCircle.rotation.x = Math.PI / 2;
      keyCircle.position.set(0, -0.05, zOff + side * 0.02);
      const keySlot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.1), cyanGlowMat);
      keySlot.position.set(0, -0.2, zOff + side * 0.02);
      aegisGroup.add(lockShackle, lockBox, keyCircle, keySlot);
    });

    aegisGroup.add(outerShield, innerShield);
    aegisGroup.position.y = 3.65;
    spireGroup.add(aegisGroup);

    // 3. Engraved Rotating Chronology & Cipher Ribbon (Museum of the Future style)
    const cipherBandTex = (() => {
      const c = document.createElement('canvas');
      c.width = 2048; c.height = 128;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = 'rgba(6, 182, 212, 0.14)';
      ctx.fillRect(0, 22, c.width, 84);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 22, c.width, 4);
      ctx.fillRect(0, 102, c.width, 4);
      ctx.fillStyle = '#e0f2fe';
      ctx.font = 'bold 34px monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText('  1976 DIFFIE-HELLMAN  ◆  1988 MORRIS WORM  ◆  2010 STUXNET  ◆  2012 CICADA 3301  ◆  2017 WANNACRY  ◆  2024 FIPS 203 ML-KEM  ◆  2025 AI GUARD  ◆', 10, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      return tex;
    })();
    const cipherBand = new THREE.Mesh(
      new THREE.CylinderGeometry(2.65, 2.65, 0.56, 64, 1, true),
      new THREE.MeshBasicMaterial({ map: cipherBandTex, transparent: true, side: THREE.DoubleSide, depthWrite: false })
    );
    cipherBand.position.y = 3.65;
    spireGroup.add(cipherBand);

    // 4. Precision Gyroscopic Armillary Rings & 4 Wing Compass Jewels
    const spireCore = aegisGroup;
    const spireHalo1 = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.045, 16, 64), brassMat);
    spireHalo1.position.y = 3.65;
    const spireHalo2 = new THREE.Mesh(new THREE.TorusGeometry(2.95, 0.035, 16, 64), titaniumMat);
    spireHalo2.position.y = 3.65;

    const wingJewels = [
      { pos: [0, 3.65, -3.15], color: 0x06b6d4 },
      { pos: [3.15, 3.65, 0], color: 0xf43f5e },
      { pos: [-3.15, 3.65, 0], color: 0xa855f7 },
      { pos: [0, 3.65, 3.15], color: 0x10b981 }
    ];
    wingJewels.forEach(wj => {
      const jewel = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshStandardMaterial({ color: wj.color, emissive: wj.color, emissiveIntensity: 0.75, roughness: 0.12, metalness: 0.3 })
      );
      jewel.position.set(...wj.pos);
      spireGroup.add(jewel);
    });

    spireGroup.add(spireHalo1, spireHalo2);
    scene.add(spireGroup);

    const spireBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.58, 12.2, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false })
    );
    spireBeam.position.y = 6.1;
    scene.add(spireBeam);

    // 1E. Pixar EVE-Style Glossy 3D Museum Docent Bot
    const docentDrone = new THREE.Group();
    const droneBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 24, 20),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.14, metalness: 0.18 })
    );
    droneBody.scale.set(0.95, 1.32, 0.9);
    const droneVisor = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 20, 16),
      new THREE.MeshStandardMaterial({ color: 0x090f1c, roughness: 0.08, metalness: 0.65 })
    );
    droneVisor.scale.set(1.05, 0.72, 0.65);
    droneVisor.position.set(0, 0.14, 0.16);
    const droneEyes = [];
    const droneFins = [];
    [-1, 1].forEach(side => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 14), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      eye.scale.set(1.15, 0.78, 0.6);
      eye.position.set(side * 0.09, 0.15, 0.30);
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.25 }));
      fin.scale.set(0.28, 1.45, 0.55);
      fin.position.set(side * 0.38, -0.05, 0);
      fin.rotation.z = side * 0.18;
      docentDrone.add(eye, fin);
      droneEyes.push(eye);
      droneFins.push({ mesh: fin, side });
    });
    const droneHalo1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.02, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 })
    );
    droneHalo1.rotation.x = Math.PI / 2;
    const droneHalo2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.015, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.55 })
    );
    droneHalo2.rotation.x = Math.PI / 3;
    docentDrone.add(droneBody, droneVisor, droneHalo1, droneHalo2);
    docentDrone.position.set(2.8, 3.3, 6.0);
    scene.add(docentDrone);
    const droneTarget = new THREE.Vector3(2.8, 3.3, 6.0);

    // --- REAL MUSEUM UPGRADE PHASE 1: ROTUNDA DOME, GALLERY WALLS & WAYFINDING ---
    // 1A. Rotunda Dome Ribs & Volumetric Oculus God-Ray Shaft
    const domeRibMat = new THREE.MeshStandardMaterial({ color: 0x111a2e, roughness: 0.35, metalness: 0.78 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.35, 10.6), domeRibMat);
      rib.position.set(Math.cos(ang) * 7.6, 13.7, Math.sin(ang) * 7.6);
      rib.rotation.y = -ang + Math.PI / 2;
      rib.rotation.x = 0.52;
      scene.add(rib);
    }
    // Concentric Rotunda Glass Dome Architectural Lattice Rings
    [
      { r: 7.4, y: 12.6 },
      { r: 5.5, y: 14.5 }
    ].forEach(dr => {
      const latRing = new THREE.Mesh(
        new THREE.TorusGeometry(dr.r, 0.08, 12, 64),
        domeRibMat
      );
      latRing.rotation.x = Math.PI / 2;
      latRing.position.y = dr.y;
      scene.add(latRing);
    });

    const upperOculus = new THREE.Mesh(
      new THREE.TorusGeometry(3.6, 0.14, 12, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.7 })
    );
    upperOculus.rotation.x = Math.PI / 2;
    upperOculus.position.y = 16.4;
    scene.add(upperOculus);

    const godRay = new THREE.Mesh(
      new THREE.CylinderGeometry(3.5, 7.6, 16.3, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false })
    );
    godRay.position.y = 8.15;
    scene.add(godRay);

    // 1B. Architectural Gallery Walls with Cove LED Strips
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x09101f, roughness: 0.65, metalness: 0.35 });
    const pilasterMat = new THREE.MeshStandardMaterial({ color: 0x131d33, roughness: 0.35, metalness: 0.75 });
    function addGalleryWall(x, z, w, h, d, accentHex) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      wall.position.set(x, h / 2, z);
      scene.add(wall);
      const cove = new THREE.Mesh(
        new THREE.BoxGeometry(w > d ? w - 0.4 : w + 0.08, 0.08, d > w ? d - 0.4 : d + 0.08),
        new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.55 })
      );
      cove.position.set(x, 0.16, z);
      scene.add(cove);
      const topTrim = new THREE.Mesh(
        new THREE.BoxGeometry(w > d ? w - 0.4 : w + 0.08, 0.06, d > w ? d - 0.4 : d + 0.08),
        new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.3 })
      );
      topTrim.position.set(x, h - 0.12, z);
      scene.add(topTrim);
    }
    // North Wing Walls (Hall of Innovations)
    addGalleryWall(-14.5, -31, 0.6, 8.5, 36, 0x06b6d4);
    addGalleryWall(14.5, -31, 0.6, 8.5, 36, 0x06b6d4);
    addGalleryWall(0, -49, 29.6, 8.5, 0.6, 0x06b6d4);
    // East Wing Walls (Breach Vault)
    addGalleryWall(36, -15, 45, 8.5, 0.6, 0xf43f5e);
    addGalleryWall(36, 15, 45, 8.5, 0.6, 0xf43f5e);
    addGalleryWall(58.5, 0, 0.6, 8.5, 30.6, 0xf43f5e);
    // West Wing Walls (Unsolved Mysteries)
    addGalleryWall(-31, -15, 35, 8.5, 0.6, 0xa855f7);
    addGalleryWall(-31, 15, 35, 8.5, 0.6, 0xa855f7);
    addGalleryWall(-48.5, 0, 0.6, 8.5, 30.6, 0xa855f7);
    // South Wing Walls (Pattern Lab & Archive)
    addGalleryWall(-21.5, 36.5, 0.6, 8.5, 46, 0x10b981);
    addGalleryWall(21.5, 36.5, 0.6, 8.5, 46, 0x10b981);
    addGalleryWall(0, 59.5, 43.6, 8.5, 0.6, 0x10b981);

    // Pilasters along walls for real architectural rhythm
    for (let z = -18; z >= -46; z -= 7) {
      [-14.1, 14.1].forEach(px => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.35, 8.5, 0.45), pilasterMat);
        p.position.set(px, 4.25, z);
        scene.add(p);
      });
    }
    for (let x = 18; x <= 54; x += 9) {
      [-14.6, 14.6].forEach(pz => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 8.5, 0.35), pilasterMat);
        p.position.set(x, 4.25, pz);
        scene.add(p);
      });
    }
    for (let z = 18; z <= 54; z += 9) {
      [-21.1, 21.1].forEach(px => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.35, 8.5, 0.45), pilasterMat);
        p.position.set(px, 4.25, z);
        scene.add(p);
      });
    }

    // 1B-1. Architectural Ceiling Track Beams & Hanging Museum Track Lights
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x0b1222, roughness: 0.4, metalness: 0.8 });
    function addCeilingBeam(x, z, w, d, colorHex) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, d), beamMat);
      beam.position.set(x, 8.35, z);
      scene.add(beam);
      const track = new THREE.Mesh(
        new THREE.BoxGeometry(w > d ? w * 0.7 : 0.12, 0.08, d > w ? d * 0.7 : 0.12),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.45 })
      );
      track.position.set(x, 8.12, z);
      scene.add(track);
    }
    for (let z = -18; z >= -46; z -= 7) addCeilingBeam(0, z, 28.4, 0.4, 0x06b6d4);
    for (let x = 18; x <= 54; x += 9) addCeilingBeam(x, 0, 0.4, 29.4, 0xf43f5e);
    for (let x = -18; x >= -45; x -= 9) addCeilingBeam(x, 0, 0.4, 29.4, 0xa855f7);
    for (let z = 18; z <= 54; z += 9) addCeilingBeam(0, z, 42.4, 0.4, 0x10b981);

    // 1B-2. Deep Space Illuminated Wall Projection Murals
    const muralMeshes = [];
    function addWallMural(x, z, rotY, title, subtitle, stats, colorHex) {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 440;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#060c18';
      ctx.fillRect(0, 0, c.width, c.height);
      const hex = '#' + colorHex.toString(16).padStart(6, '0');
      ctx.strokeStyle = hex;
      ctx.lineWidth = 6;
      ctx.strokeRect(12, 12, c.width - 24, c.height - 24);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      for (let gx = 40; gx < c.width; gx += 48) ctx.fillRect(gx, 14, 1, c.height - 28);
      for (let gy = 40; gy < c.height; gy += 48) ctx.fillRect(14, gy, c.width - 28, 1);

      ctx.fillStyle = hex;
      ctx.font = 'bold 28px monospace';
      ctx.fillText('MUSEUM PROJECTION // ' + subtitle, 48, 72);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 52px sans-serif';
      ctx.fillText(title, 48, 148);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '26px monospace';
      stats.forEach((line, idx) => {
        ctx.fillStyle = hex;
        ctx.fillRect(48, 206 + idx * 62, 12, 24);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(line, 78, 228 + idx * 62);
      });

      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92 });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 5.8), mat);
      screen.position.set(x, 4.4, z);
      screen.rotation.y = rotY;
      scene.add(screen);
      muralMeshes.push(screen);
    }

    addWallMural(0, -48.5, 0, 'HALL OF INNOVATIONS', 'CRYPTOGRAPHY & DEFENSE', [
      '1976  Diffie-Hellman Public Key Exchange',
      '1978  RSA Trapdoor Signatures  |  1991  PGP Web of Trust',
      '2020  NIST SP 800-207 Zero Trust  |  2024  FIPS 203 ML-KEM'
    ], 0x06b6d4);

    addWallMural(58.0, 0, -Math.PI / 2, 'THE BREACH VAULT', 'HISTORIC INCIDENTS', [
      '1988  Morris Worm  |  2000  ILOVEYOU  |  2010  Stuxnet',
      '2013  Target POS  |  2016  SWIFT Heist  |  2017  WannaCry & NotPetya',
      '2017  Equifax  |  2020  SolarWinds SUNBURST  |  2021  Log4Shell'
    ], 0xf43f5e);

    addWallMural(-48.0, 0, Math.PI / 2, 'UNSOLVED MYSTERIES', 'COLD CASE ARCHIVE', [
      '1996  Moonlight Maze  |  2008  Satoshi Nakamoto (~1.1M BTC)',
      '2012  Cicada 3301 (Liber Primus)  |  2016  Shadow Brokers',
      '2016  Bangladesh Bank $66M Unrecovered Manila Casino Trail'
    ], 0xa855f7);

    addWallMural(0, 59.0, Math.PI, 'PATTERN LAB & ARCHIVE', 'DEFENSE & RESEARCH', [
      '6 Interactive Attack Patterns  |  7 Landmark Research Papers',
      '4 Hands-On Awareness Labs (Phishing, Air-Gap, Zero Trust, AI)',
      'Click any vitrine to inspect full story, timeline & live toggle'
    ], 0x10b981);

    // 1B-3. Breach Vault Proximity Laser Security Gate (x = 13.5)
    const vaultLasers = [];
    for (let l = 0; l < 4; l++) {
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 8.0, 8),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.65 })
      );
      beam.rotation.x = Math.PI / 2;
      beam.position.set(13.5, 1.2 + l * 1.15, 0);
      scene.add(beam);
      vaultLasers.push(beam);
    }

    // 1C. Animated Floor Wayfinding Chevrons
    const wayfindingPulses = [];
    function addWayfindingTrack(dx, dz, count, colorHex) {
      for (let i = 0; i < count; i++) {
        const chev = new THREE.Mesh(
          new THREE.RingGeometry(0.28, 0.42, 3),
          new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
        );
        chev.rotation.x = -Math.PI / 2;
        if (dz < 0) chev.rotation.z = Math.PI / 2;
        else if (dz > 0) chev.rotation.z = -Math.PI / 2;
        else if (dx > 0) chev.rotation.z = 0;
        else chev.rotation.z = Math.PI;
        const dist = 12 + i * 3.8;
        chev.position.set(dx * dist, 0.035, dz * dist);
        chev.userData.phase = i * 0.45;
        scene.add(chev);
        wayfindingPulses.push(chev);
      }
    }
    addWayfindingTrack(0, -1, 7, 0x06b6d4);
    addWayfindingTrack(1, 0, 9, 0xf43f5e);
    addWayfindingTrack(-1, 0, 7, 0xa855f7);
    addWayfindingTrack(0, 1, 9, 0x10b981);

    // 1C-2. Live Wing Data-Packet Streams gliding from Rotunda into all 4 Wings
    const wingPackets = [];
    const packetTracks = [
      { dx: 0, dz: -1, max: 36, color: 0x06b6d4 },
      { dx: 1, dz: 0, max: 46, color: 0xf43f5e },
      { dx: -1, dz: 0, max: 36, color: 0xa855f7 },
      { dx: 0, dz: 1, max: 46, color: 0x10b981 }
    ];
    packetTracks.forEach(tr => {
      for (let p = 0; p < 4; p++) {
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 10, 10),
          new THREE.MeshBasicMaterial({ color: tr.color })
        );
        orb.userData = { dx: tr.dx, dz: tr.dz, max: tr.max, offset: p * 0.25 };
        scene.add(orb);
        wingPackets.push(orb);
      }
    });

    // 1C-3. Real Museum Gallery Benches & Central Rotunda Brass Compass Rose Inlay
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x111a2e, roughness: 0.3, metalness: 0.4 });
    const benchLegMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2, metalness: 0.88 });
    function addGalleryBench(x, z, rotY) {
      const bench = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.82), benchMat);
      seat.position.y = 0.56;
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.08, 0.72), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.15 }));
      cushion.position.y = 0.66;
      [-1.0, 1.0].forEach(lx => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.54, 0.68), benchLegMat);
        leg.position.set(lx, 0.27, 0);
        bench.add(leg);
      });
      bench.add(seat, cushion);
      bench.position.set(x, 0, z);
      bench.rotation.y = rotY;
      scene.add(bench);
    }
    addGalleryBench(-4.8, -22, Math.PI / 2);
    addGalleryBench(4.8, -22, Math.PI / 2);
    addGalleryBench(24, -4.8, 0);
    addGalleryBench(24, 4.8, 0);
    addGalleryBench(-26, -4.8, 0);
    addGalleryBench(-26, 4.8, 0);
    addGalleryBench(-4.8, 29, Math.PI / 2);
    addGalleryBench(4.8, 29, Math.PI / 2);

    // Rotunda Brass Cardinal Compass Rose Rays
    for (let c = 0; c < 4; c++) {
      const ray = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.02, 7.6),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.2, roughness: 0.2, metalness: 0.9 })
      );
      const a = (c / 4) * Math.PI * 2;
      ray.position.set(Math.sin(a) * 7.6, 0.024, Math.cos(a) * 7.6);
      ray.rotation.y = a;
      scene.add(ray);
    }

    // 1C-4. Museum Reception Desk & Clickable 3D Directory Kiosk (Rotunda Lobby)
    const receptionGroup = new THREE.Group();
    const deskBase = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.02, 1.05),
      new THREE.MeshStandardMaterial({ color: 0x0b1324, roughness: 0.22, metalness: 0.78 })
    );
    deskBase.position.y = 0.51;
    const deskTop = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.09, 1.2),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.14, metalness: 0.2 })
    );
    deskTop.position.y = 1.06;
    const deskBrass = new THREE.Mesh(
      new THREE.BoxGeometry(3.24, 0.07, 1.08),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.18, metalness: 0.9 })
    );
    deskBrass.position.y = 0.14;

    // Warm Glowing Brass Museum Desk Lamp
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.42, 12), benchLegMat);
    lampStem.position.set(-1.15, 1.32, 0.1);
    const lampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.16, 16),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.45, roughness: 0.2 })
    );
    lampShade.position.set(-1.15, 1.54, 0.1);
    const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    lampBulb.position.set(-1.15, 1.46, 0.1);

    // Illuminated 3D Museum Directory Display Screen
    const dirTex = (() => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 280;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#060c18';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 24px monospace';
      ctx.fillText('MUSEUM DIRECTORY // 39 EXHIBITS', 28, 48);
      ctx.font = 'bold 22px sans-serif';
      const rows = [
        ['NORTH', 'Hall of Innovations (6)', '#06b6d4'],
        ['EAST ', 'The Breach Vault (10)', '#f43f5e'],
        ['WEST ', 'Unsolved Mysteries (5)', '#a855f7'],
        ['SOUTH', 'Pattern Lab, Papers & Labs (18)', '#10b981']
      ];
      rows.forEach(([d, txt, col], i) => {
        ctx.fillStyle = col;
        ctx.fillText(d, 28, 102 + i * 38);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(txt, 126, 102 + i * 38);
      });
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 18px monospace';
      ctx.fillText('CLICK DESK TO OPEN FULL ARCHIVE', 28, 252);
      return new THREE.CanvasTexture(c);
    })();
    const dirScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 0.96),
      new THREE.MeshBasicMaterial({ map: dirTex })
    );
    dirScreen.position.set(0.35, 1.62, 0.02);
    dirScreen.rotation.x = -0.18;
    const dirStand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.45, 12), benchLegMat);
    dirStand.position.set(0.35, 1.25, -0.05);

    receptionGroup.add(deskBase, deskTop, deskBrass, lampStem, lampShade, lampBulb, dirScreen, dirStand);
    receptionGroup.position.set(5.4, 0, 7.6);
    receptionGroup.rotation.y = -0.52;
    scene.add(receptionGroup);

    // Invisible click hit-box for Reception Directory Kiosk -> opens Archive Modal
    const kioskHit = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 2.2, 1.3),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    kioskHit.position.set(5.4, 1.1, 7.6);
    kioskHit.rotation.y = -0.52;
    kioskHit.userData.isKiosk = true;
    scene.add(kioskHit);

    // 1D. Rotunda Stanchions framing the Chronology Spire
    const stanchionMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.25, metalness: 0.9 });
    const cordMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
    for (let i = 0; i < 6; i++) {
      const a1 = (i / 6) * Math.PI * 2;
      const a2 = ((i + 1) / 6) * Math.PI * 2;
      const r = 4.6;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.95, 10), stanchionMat);
      post.position.set(Math.cos(a1) * r, 0.475, Math.sin(a1) * r);
      scene.add(post);
      const p1 = new THREE.Vector3(Math.cos(a1) * r, 0.85, Math.sin(a1) * r);
      const p2 = new THREE.Vector3(Math.cos(a2) * r, 0.85, Math.sin(a2) * r);
      const cordLen = p1.distanceTo(p2);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, cordLen, 6), cordMat);
      cord.position.copy(p1).add(p2).multiplyScalar(0.5);
      cord.lookAt(p2);
      cord.rotateX(Math.PI / 2);
      scene.add(cord);
    }

    // Floating Ambient Particles
    const particleCount = 700;
    const pGeo = new THREE.BufferGeometry();
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 110;
      pPositions[i * 3 + 1] = Math.random() * 11 + 0.5;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 110;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const ambientParticles = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.11, transparent: true, opacity: 0.55 }));
    scene.add(ambientParticles);

    function createPlaqueSprite(id, title, colorHex) {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 140;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'rgba(7, 11, 20, 0.9)';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = '#' + colorHex.toString(16).padStart(6, '0');
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
      ctx.fillStyle = '#' + colorHex.toString(16).padStart(6, '0');
      ctx.font = 'bold 26px monospace';
      ctx.fillText(id, 24, 44);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 30px sans-serif';
      const shortTitle = title.length > 26 ? title.slice(0, 24) + '...' : title;
      ctx.fillText(shortTitle, 24, 96);
      const tex = new THREE.CanvasTexture(c);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      sprite.scale.set(2.6, 0.72, 1);
      return sprite;
    }

    const exhibitObjects = [];
    const hitMeshes = [];

    // Shared Pixar/Disney Sculpted Beveled Geometries & Studio Materials
    const pixarHeartGeo = (() => {
      const s = new THREE.Shape();
      s.moveTo(0, -0.52);
      s.bezierCurveTo(0.62, -0.1, 0.68, 0.45, 0.34, 0.56);
      s.bezierCurveTo(0.14, 0.62, 0.02, 0.44, 0, 0.32);
      s.bezierCurveTo(-0.02, 0.44, -0.14, 0.62, -0.34, 0.56);
      s.bezierCurveTo(-0.68, 0.45, -0.62, -0.1, 0, -0.52);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 5 });
      g.center();
      return g;
    })();

    const pixarShieldGeo = (() => {
      const s = new THREE.Shape();
      s.moveTo(0, 0.72);
      s.bezierCurveTo(0.45, 0.68, 0.66, 0.5, 0.64, 0.2);
      s.bezierCurveTo(0.62, -0.25, 0.32, -0.58, 0, -0.78);
      s.bezierCurveTo(-0.32, -0.58, -0.62, -0.25, -0.64, 0.2);
      s.bezierCurveTo(-0.66, 0.5, -0.45, 0.68, 0, 0.72);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4 });
      g.center();
      return g;
    })();

    const pixarBrassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.22, roughness: 0.16, metalness: 0.88 });
    const pixarPearlMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.14, metalness: 0.18 });
    const pixarObsidianMat = new THREE.MeshStandardMaterial({ color: 0x0b1324, roughness: 0.14, metalness: 0.78 });
    const pixarEmeraldMat = new THREE.MeshStandardMaterial({ color: 0x059669, emissive: 0x047857, emissiveIntensity: 0.25, roughness: 0.18, metalness: 0.35 });
    function createPixarTomeBase() {
      const tome = new THREE.Group();
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.72), pixarEmeraldMat);
      const pages = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.13, 0.66), pixarPearlMat);
      pages.position.x = 0.03;
      const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.73, 16), pixarBrassMat);
      spine.rotation.x = Math.PI / 2;
      spine.position.x = -0.46;
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.16), pixarBrassMat);
      clasp.position.x = 0.48;
      tome.add(cover, pages, spine, clasp);
      tome.position.y = -0.52;
      return tome;
    }

    function buildSculpture(item) {
      const group = new THREE.Group();
      group.position.set(item.pos[0], 0, item.pos[2]);

      // Tiered Museum Plinth
      const pedBase = new THREE.Mesh(
        new THREE.CylinderGeometry(1.38, 1.48, 0.22, 24),
        new THREE.MeshStandardMaterial({ color: 0x090f1c, roughness: 0.3, metalness: 0.85 })
      );
      pedBase.position.y = 0.11;
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(1.14, 1.28, 0.92, 24),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.22, metalness: 0.88 })
      );
      ped.position.y = 0.68;
      group.add(pedBase, ped);
      const floorHalo = new THREE.Mesh(
        new THREE.RingGeometry(1.45, 2.05, 32),
        new THREE.MeshBasicMaterial({ color: item.color, transparent: true, opacity: 0.14, side: THREE.DoubleSide })
      );
      floorHalo.rotation.x = -Math.PI / 2;
      floorHalo.position.y = 0.03;
      group.add(floorHalo);
      const plinthShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 3.4),
        new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false })
      );
      plinthShadow.rotation.x = -Math.PI / 2;
      plinthShadow.position.y = 0.022;
      const artShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 1.75),
        new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.75, depthWrite: false })
      );
      artShadow.rotation.x = -Math.PI / 2;
      artShadow.position.y = 1.16;
      group.add(plinthShadow, artShadow);

      const ringMat = new THREE.MeshBasicMaterial({ color: item.color, transparent: true, opacity: 0.7 });
      const pedRing = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.035, 8, 48), ringMat);
      pedRing.rotation.x = Math.PI / 2;
      pedRing.position.y = 1.15;
      group.add(pedRing);

      // Real Museum Glass Vitrine + Metallic Corner Struts + Overhead Spotlight Cone
      const glassVitrine = new THREE.Mesh(
        new THREE.CylinderGeometry(1.12, 1.12, 2.35, 8, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false })
      );
      glassVitrine.position.y = 2.32;
      const vitrineCap = new THREE.Mesh(
        new THREE.CylinderGeometry(1.16, 1.16, 0.08, 8),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.9 })
      );
      vitrineCap.position.y = 3.52;
      group.add(glassVitrine, vitrineCap);

      const strutMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.2, metalness: 0.9 });
      for (let st = 0; st < 4; st++) {
        const sa = (st / 4) * Math.PI * 2 + Math.PI / 4;
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.38, 6), strutMat);
        strut.position.set(Math.cos(sa) * 1.1, 2.33, Math.sin(sa) * 1.1);
        group.add(strut);
      }

      const spotConeMat = new THREE.MeshBasicMaterial({ color: item.color, transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false });
      const spotCone = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.35, 3.2, 20, 1, true), spotConeMat);
      spotCone.position.y = 5.15;
      group.add(spotCone);

      const art = new THREE.Group();
      art.position.y = 2.35;
      group.add(art);

      const baseMat = new THREE.MeshStandardMaterial({
        color: item.color,
        emissive: item.color,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.8
      });
      const wireMat = new THREE.MeshBasicMaterial({ color: item.color, wireframe: true, transparent: true, opacity: 0.6 });

      let customUpdate = (t) => {
        art.rotation.y = t * 0.55;
        art.position.y = 2.35 + Math.sin(t * 1.6) * 0.1;
      };

      if (item.shape === 'moonlight_sonar') {
        // Pixar-Sculpted Stealth Radar Owl + Relay Constellation
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 20), pixarObsidianMat);
        body.scale.set(0.95, 1.18, 0.88);
        const belly = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), pixarPearlMat);
        belly.position.set(0, -0.08, 0.16);
        const eyes = [];
        [-1, 1].forEach(s => {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 12, 24), pixarBrassMat);
          ring.position.set(s * 0.17, 0.16, 0.36);
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 16), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
          eye.position.set(s * 0.17, 0.16, 0.37);
          const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), pixarObsidianMat);
          tuft.scale.set(0.55, 1.4, 0.55);
          tuft.position.set(s * 0.28, 0.46, 0.05);
          tuft.rotation.z = s * -0.4;
          art.add(ring, eye, tuft);
          eyes.push(eye);
        });
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 12), pixarBrassMat);
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, 0.05, 0.45);
        const ping = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.03, 12, 48), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 }));
        ping.rotation.x = Math.PI / 2;
        const hops = [];
        for (let h = 0; h < 3; h++) {
          const nd = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
          art.add(nd);
          hops.push(nd);
        }
        art.add(body, belly, beak, ping);
        customUpdate = (t) => {
          const active = item.lab ? item.lab.state : false;
          const col = active ? 0xf43f5e : 0x38bdf8;
          eyes.forEach(e => e.material.color.setHex(col));
          ping.material.color.setHex(col);
          ping.scale.setScalar(active ? 1 + Math.sin(t * 5) * 0.22 : 1);
          hops.forEach((nd, idx) => {
            const a = t * 1.1 + (idx / 3) * Math.PI * 2;
            nd.position.set(Math.cos(a) * 0.92, Math.sin(a * 2) * 0.25, Math.sin(a) * 0.92);
            nd.material.color.setHex(col);
          });
          art.rotation.y = Math.sin(t * 0.45) * 0.45;
        };
      } else if (item.shape === 'satoshi_bitcoin_crest') {
        // Pixar-Sculpted Brushed-Gold Genesis Medallion inside Translucent Obsidian Vault
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.28, 0.98), new THREE.MeshStandardMaterial({ color: 0x0b1324, roughness: 0.1, metalness: 0.65, transparent: true, opacity: 0.86 }));
        const coinRing = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 32), pixarBrassMat);
        coinRing.rotation.x = Math.PI / 2;
        const coinRim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 14, 36), new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.65, roughness: 0.14, metalness: 0.9 }));
        const keyShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.56, 16), pixarPearlMat);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.34, 1.04), wireMat.clone());
        art.add(block, coinRing, coinRim, keyShaft, frame);
        customUpdate = (t) => {
          const xray = item.lab ? item.lab.state : false;
          block.material.opacity = xray ? 0.18 : 0.9;
          coinRing.rotation.y = t * 1.3;
          keyShaft.rotation.y = t * 1.3;
          art.rotation.y = t * 0.3;
        };
      } else if (item.shape === 'cicada_winged_emblem') {
        // Iconic 3D Winged Cicada Character Crest + Runic Cipher Rings
        const thorax = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.75 }));
        thorax.scale.set(0.85, 1.6, 0.75);
        [-1, 1].forEach(s => {
          const upperW = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 16), new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 0.38, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.82 }));
          upperW.scale.set(1.25, 0.34, 0.14);
          upperW.position.set(s * 0.58, 0.22, -0.04);
          upperW.rotation.z = s * 0.35;
          const lowerW = new THREE.Mesh(new THREE.SphereGeometry(0.38, 18, 14), pixarBrassMat);
          lowerW.scale.set(1.1, 0.28, 0.1);
          lowerW.position.set(s * 0.44, -0.18, -0.06);
          lowerW.rotation.z = s * -0.25;
          art.add(upperW, lowerW);
        });
        const rings = [];
        for (let r = 1; r <= 2; r++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55 + r * 0.24, 0.022, 8, 28), wireMat.clone());
          ring.rotation.x = r * 0.65;
          art.add(ring);
          rings.push(ring);
        }
        art.add(thorax);
        customUpdate = (t) => {
          const decoding = item.lab ? item.lab.state : false;
          rings.forEach((rg, idx) => {
            rg.rotation.z = t * (decoding ? (idx + 1) * 1.1 : 0.25);
            rg.material.color.setHex(decoding ? 0xe879f9 : 0xa855f7);
          });
          art.rotation.y = Math.sin(t * 0.6) * 0.45;
        };
      } else if (item.shape === 'shadow_hydra') {
        // Pixar-Sculpted Glossy Stealth Visor Helmet + Exploit Shards
        const mask = new THREE.Mesh(new THREE.SphereGeometry(0.52, 24, 20), pixarObsidianMat);
        mask.scale.set(0.94, 1.18, 0.92);
        const brow = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 12, 32, Math.PI), pixarPearlMat);
        brow.position.set(0, 0.16, 0.16);
        const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.36), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
        eyes.position.set(0, 0.08, 0.34);
        art.add(brow);
        const shards = [];
        for (let k = 0; k < 6; k++) {
          const sh = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.45, 4), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.8 }));
          sh.userData.ang = (k / 6) * Math.PI * 2;
          art.add(sh);
          shards.push(sh);
        }
        art.add(mask, eyes);
        customUpdate = (t) => {
          const dumped = item.lab ? item.lab.state : false;
          const rad = dumped ? 1.02 : 0.65;
          eyes.material.color.setHex(dumped ? 0xf43f5e : 0x22d3ee);
          shards.forEach((sh, idx) => {
            const a = sh.userData.ang + t * (dumped ? 1.2 : 0.35);
            sh.position.set(Math.cos(a) * rad, Math.sin(t * 2 + idx) * (dumped ? 0.35 : 0.12), Math.sin(a) * rad);
            sh.rotation.z = a;
            sh.material.color.setHex(dumped ? 0xf43f5e : 0x22d3ee);
          });
        };
      } else if (item.shape === 'casino_vortex_chips') {
        // Iconic 3D Casino-Chip Money-Laundering Vortex
        const chips = [];
        for (let k = 0; k < 6; k++) {
          const chip = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 24), new THREE.MeshStandardMaterial({ color: k % 2 === 0 ? 0xf59e0b : 0xf43f5e, emissive: k % 2 === 0 ? 0xb45309 : 0xbe123c, emissiveIntensity: 0.35, roughness: 0.14, metalness: 0.45 }));
          const chipInlay = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.078, 20), pixarPearlMat);
          chip.add(chipInlay);
          art.add(chip);
          chips.push(chip);
        }
        const funnel = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.35, 16, 1, true), wireMat.clone());
        funnel.rotation.x = Math.PI;
        art.add(funnel);
        customUpdate = (t) => {
          const missing = item.lab ? item.lab.state : false;
          funnel.material.color.setHex(missing ? 0xf43f5e : 0x10b981);
          chips.forEach((ch, idx) => {
            const a = t * (missing ? 2.2 : 0.8) + (idx / 6) * Math.PI * 2;
            const y = ((idx / 6) - 0.5) * 1.1;
            const r = 0.35 + (y + 0.6) * 0.45;
            ch.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
            ch.rotation.x = Math.sin(t + idx) * 0.4;
          });
        };
      } else if (item.shape === 'rp_dh_waves') {
        art.add(createPixarTomeBase());
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.35, 0.1), baseMat);
        const w1 = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.03, 8, 28), new THREE.MeshBasicMaterial({ color: 0x06b6d4 }));
        const w2 = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.025, 8, 28), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
        art.add(slab, w1, w2);
        customUpdate = (t) => { art.rotation.y = Math.sin(t * 0.4) * 0.35; w1.rotation.x = t * 0.9; w2.rotation.y = -t * 0.7; };
      } else if (item.shape === 'rp_rsa_twins') {
        art.add(createPixarTomeBase());
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.35, 0.1), baseMat);
        const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
        const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color: 0x818cf8 }));
        art.add(slab, c1, c2);
        customUpdate = (t) => { c1.position.set(Math.cos(t) * 0.75, 0.25, Math.sin(t) * 0.75); c2.position.set(-Math.cos(t) * 0.75, -0.25, -Math.sin(t) * 0.75); c1.rotation.y = t * 2; c2.rotation.y = -t * 2; };
      } else if (item.shape === 'rp_thompson_quine') {
        art.add(createPixarTomeBase());
        const outer = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), wireMat.clone());
        const mid = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), new THREE.MeshBasicMaterial({ color: 0x10b981, wireframe: true }));
        const inner = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.7 }));
        art.add(outer, mid, inner);
        customUpdate = (t) => { outer.rotation.y = t * 0.5; mid.rotation.x = -t * 0.8; inner.rotation.z = t * 1.4; };
      } else if (item.shape === 'rp_onion_scroll') {
        art.add(createPixarTomeBase());
        const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.3, 14), baseMat);
        const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.03, 8, 24), wireMat.clone());
        const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.025, 8, 24), new THREE.MeshBasicMaterial({ color: 0xa855f7 }));
        art.add(scroll, r1, r2);
        customUpdate = (t) => { r1.rotation.y = t * 1.1; r2.rotation.x = t * 0.8; };
      } else if (item.shape === 'rp_stack_tower') {
        art.add(createPixarTomeBase());
        const frames = [];
        for (let f = 0; f < 5; f++) {
          const fr = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.55), f === 4 ? new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.7 }) : baseMat);
          fr.position.y = (f - 2) * 0.25;
          art.add(fr);
          frames.push(fr);
        }
        customUpdate = (t) => { frames[4].position.x = Math.sin(t * 2.5) * 0.25; art.rotation.y = t * 0.45; };
      } else if (item.shape === 'rp_spectre_ghost') {
        art.add(createPixarTomeBase());
        const ghost = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.15, 6), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6, transparent: true, opacity: 0.65 }));
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.9), wireMat.clone());
        art.add(ghost, wall);
        customUpdate = (t) => { ghost.position.x = Math.sin(t * 2) * 0.55; ghost.rotation.y = t; };
      } else if (item.shape === 'rp_meltdown_core') {
        art.add(createPixarTomeBase());
        const kernel = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.8 }));
        const kpti = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.04, 8, 28), new THREE.MeshBasicMaterial({ color: 0x10b981 }));
        kpti.rotation.x = Math.PI / 2;
        art.add(kernel, kpti);
        customUpdate = (t) => { kernel.rotation.y = t * 1.2; kpti.position.y = Math.sin(t * 2) * 0.25; };
      } else if (item.shape === 'morris_serpent') {
        // Iconic 3D Segmented Cyber-Worm Serpent coiling through a UNIX ring
        const segs = [];
        for (let s = 0; s < 10; s++) {
          const r = s === 0 ? 0.22 : 0.16 - s * 0.008;
          const seg = new THREE.Mesh(new THREE.SphereGeometry(r * 1.15, 20, 16), new THREE.MeshStandardMaterial({ color: s === 0 ? 0xfbbf24 : 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.45, metalness: 0.28, roughness: 0.16 }));
          art.add(seg);
          segs.push(seg);
        }
        const unixRing = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.04, 8, 28), wireMat.clone());
        art.add(unixRing);
        customUpdate = (t) => {
          unixRing.rotation.y = t * 0.4;
          segs.forEach((sg, idx) => {
            const a = t * 2.1 - idx * 0.35;
            sg.position.set(Math.cos(a) * 0.72, Math.sin(a * 2) * 0.36, Math.sin(a) * 0.72);
            sg.rotation.y = -a;
          });
        };
      } else if (item.shape === 'iloveyou_heart') {
        // Pixar-Sculpted Beveled Glossy Heart + Porcelain Orbiting Envelopes
        const heartMesh = new THREE.Mesh(
          pixarHeartGeo,
          new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.35, roughness: 0.12, metalness: 0.22 })
        );
        const heartHalo = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.03, 12, 48), pixarBrassMat);
        heartHalo.rotation.x = Math.PI / 2;
        const envs = [];
        for (let k = 0; k < 4; k++) {
          const env = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.05), pixarPearlMat);
          art.add(env);
          envs.push(env);
        }
        art.add(heartMesh, heartHalo);
        customUpdate = (t) => {
          const safe = item.lab ? item.lab.state : false;
          const col = safe ? 0x10b981 : 0xf43f5e;
          heartMesh.material.color.setHex(col);
          heartMesh.material.emissive.setHex(safe ? 0x059669 : 0xbe123c);
          const beat = 1 + Math.sin(t * (safe ? 2.2 : 5.5)) * 0.075;
          heartMesh.scale.set(beat, beat, beat);
          art.rotation.y = t * 0.65;
          envs.forEach((e, idx) => {
            const a = t * 1.3 + (idx / 4) * Math.PI * 2;
            e.position.set(Math.cos(a) * 0.92, Math.sin(a * 2) * 0.26, Math.sin(a) * 0.92);
            e.rotation.y = -a;
          });
        };
      } else if (item.shape === 'target_bullseye') {
        // Pixar-Sculpted Ceramic-Red & Pearl Concentric Bullseye + Brass HVAC Conduit
        const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.11, 18, 48), new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.35, roughness: 0.12, metalness: 0.22 }));
        const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.095, 18, 40), pixarPearlMat);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 18), new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.55, roughness: 0.12, metalness: 0.2 }));
        const hvac = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.55, 20), pixarBrassMat);
        hvac.rotation.z = Math.PI / 2;
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 1.15), new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.25 }));
        art.add(r1, r2, core, hvac, shield);
        customUpdate = (t) => {
          const isolated = item.lab ? item.lab.state : false;
          shield.material.opacity = isolated ? 0.72 : 0.12;
          shield.material.color.setHex(isolated ? 0x10b981 : 0xf43f5e);
          r1.rotation.y = Math.sin(t * 0.7) * 0.4;
          r2.rotation.y = r1.rotation.y;
        };
      } else if (item.shape === 'swift_dragon_vault') {
        // Pixar-Sculpted Brushed-Brass Safe Door & Smooth Golden Wings
        const vault = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.24, 32), pixarObsidianMat);
        vault.rotation.x = Math.PI / 2;
        const safeWheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 12, 28), pixarBrassMat);
        safeWheel.position.z = 0.14;
        [-1, 1].forEach(s => {
          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 16), pixarBrassMat);
          wing.scale.set(1.35, 0.32, 0.15);
          wing.position.set(s * 0.75, 0.18, -0.05);
          wing.rotation.z = s * 0.35;
          art.add(wing);
        });
        art.add(safeWheel);
        const coins = [];
        for (let k = 0; k < 5; k++) {
          const c = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 12), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
          c.rotation.x = Math.PI / 2;
          art.add(c);
          coins.push(c);
        }
        art.add(vault);
        customUpdate = (t) => {
          art.rotation.y = Math.sin(t * 0.5) * 0.45;
          coins.forEach((c, idx) => {
            const a = t * 1.5 + (idx / 5) * Math.PI * 2;
            c.position.set(Math.cos(a) * 0.92, Math.sin(a * 2) * 0.28, Math.sin(a) * 0.92);
          });
        };
      } else if (item.shape === 'wannacry_skull_lock') {
        // Pixar-Sculpted Rounded Ransom Padlock Character + Kill-Switch Halo
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(0.54, 24, 20),
          new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.4, roughness: 0.15, metalness: 0.25 })
        );
        core.scale.set(1.05, 0.96, 0.85);
        const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.075, 16, 32, Math.PI), pixarPearlMat);
        shackle.position.y = 0.42;
        const visor = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 16), pixarObsidianMat);
        visor.scale.set(1.1, 0.62, 0.5);
        visor.position.set(0, 0.04, 0.26);
        const eyes = [];
        [-1, 1].forEach(s => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
          eye.position.set(s * 0.15, 0.06, 0.44);
          art.add(eye);
          eyes.push(eye);
        });
        const wave = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.035, 12, 48), wireMat.clone());
        wave.rotation.x = Math.PI / 2;
        art.add(core, shackle, visor, wave);
        customUpdate = (t) => {
          const halted = item.lab ? item.lab.state : false;
          const col = halted ? 0x10b981 : 0xf43f5e;
          core.material.color.setHex(col);
          core.material.emissive.setHex(halted ? 0x059669 : 0xbe123c);
          shackle.position.y = halted ? 0.58 : 0.42;
          wave.material.color.setHex(col);
          eyes.forEach(e => e.material.color.setHex(halted ? 0x34d399 : 0xfef08a));
          const pulse = halted ? 1 : 1 + Math.sin(t * 5.5) * 0.14;
          wave.scale.setScalar(pulse);
          art.rotation.y = Math.sin(t * (halted ? 0.3 : 1.1)) * 0.5;
        };
      } else if (item.shape === 'notpetya_claw') {
        // Pixar-Sculpted Beveled Obsidian Shield & Molten Amber Claws
        const shield = new THREE.Mesh(pixarShieldGeo, pixarObsidianMat);
        const rim = new THREE.Mesh(pixarShieldGeo, pixarBrassMat);
        rim.scale.set(1.07, 1.07, 0.7);
        art.add(rim);
        for (let c = -1; c <= 1; c++) {
          const claw = new THREE.Mesh(new THREE.ConeGeometry(0.09, 1.35, 4), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.8 }));
          claw.position.set(c * 0.28, 0, 0.22);
          claw.rotation.z = -0.35;
          art.add(claw);
        }
        const mbrRing = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.03, 8, 28), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
        art.add(shield, mbrRing);
        customUpdate = (t) => {
          art.rotation.y = t * 0.55;
          mbrRing.rotation.x = t * 1.1;
        };
      } else if (item.shape === 'equifax_shield') {
        // Pixar-Sculpted Beveled Credit-Vault Shield + Orbiting Struts Blades
        const shield = new THREE.Mesh(pixarShieldGeo, new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.35, metalness: 0.55, roughness: 0.16 }));
        const trim = new THREE.Mesh(pixarShieldGeo, pixarPearlMat);
        trim.scale.set(1.08, 1.08, 0.72);
        art.add(trim);
        const blades = [];
        for (let b = 0; b < 3; b++) {
          const bl = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.5, 4), new THREE.MeshBasicMaterial({ color: 0xfca5a5 }));
          art.add(bl);
          blades.push(bl);
        }
        art.add(shield);
        customUpdate = (t) => {
          shield.rotation.y = Math.sin(t * 0.5) * 0.45;
          blades.forEach((bl, idx) => {
            const a = t * 1.6 + (idx / 3) * Math.PI * 2;
            bl.position.set(Math.cos(a) * 0.9, Math.sin(a * 2) * 0.25, Math.sin(a) * 0.9);
            bl.rotation.z = a;
          });
        };
      } else if (item.shape === 'solar_eclipse') {
        // Real Sculpted Golden Sun Orb + Brass Astrolabe Corona + Stealth Implant Satellite
        const sun = new THREE.Mesh(new THREE.SphereGeometry(0.54, 28, 24), new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.72, roughness: 0.14, metalness: 0.35 }));
        const corona = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.045, 14, 48), pixarBrassMat);
        const moon = new THREE.Group();
        const satCore = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 16), pixarObsidianMat);
        const satPanel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.22), new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.7 }));
        moon.add(satCore, satPanel);
        art.add(sun, corona, moon);
        customUpdate = (t) => {
          corona.rotation.x = t * 0.7;
          corona.rotation.y = t * 0.9;
          moon.position.set(Math.cos(t * 1.1) * 0.9, Math.sin(t * 1.1) * 0.25, Math.sin(t * 1.1) * 0.9);
          moon.rotation.y = t * 2;
        };
      } else if (item.shape === 'log4shell_phoenix') {
        // Pixar-Sculpted Smooth Violet JNDI Portal & Rounded Phoenix Wings
        const portal = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.095, 16, 40), new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.6, roughness: 0.14, metalness: 0.45 }));
        [-1, 1].forEach(s => {
          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 16), new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 0.4, roughness: 0.16, metalness: 0.3 }));
          wing.scale.set(1.3, 0.36, 0.16);
          wing.position.set(s * 0.82, 0.16, -0.04);
          wing.rotation.z = s * 0.38;
          art.add(wing);
        });
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
        art.add(portal, core);
        customUpdate = (t) => {
          portal.rotation.z = t * 1.4;
          core.rotation.y = -t * 2.2;
          art.rotation.y = Math.sin(t * 0.5) * 0.4;
        };
      } else if (item.shape === 'dh_paint_mixer') {
        // Real Sculpted Erlenmeyer Laboratory Flasks + Brass Collars & Crystal Mixer
        const glassMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.32 });
        function makeFlask(hex, emHex, xPos) {
          const fl = new THREE.Group();
          const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.34, 0.56, 24), new THREE.MeshStandardMaterial({ color: hex, emissive: emHex, emissiveIntensity: 0.5, roughness: 0.14, metalness: 0.25 }));
          const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.28, 20), glassMat);
          neck.position.y = 0.4;
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 10, 24), pixarBrassMat);
          rim.rotation.x = Math.PI / 2;
          rim.position.y = 0.54;
          fl.add(bulb, neck, rim);
          fl.position.set(xPos, 0.24, 0);
          return fl;
        }
        const aliceFlask = makeFlask(0x06b6d4, 0x0891b2, -0.74);
        const bobFlask = makeFlask(0xf59e0b, 0xd97706, 0.74);
        const mixerVessel = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.85 }));
        mixerVessel.position.set(0, -0.22, 0);
        const vesselShell = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.9, 16, 1, true), glassMat);
        vesselShell.position.set(0, -0.22, 0);
        const tubeL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 8), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
        tubeL.position.set(-0.36, 0.02, 0);
        tubeL.rotation.z = -0.85;
        const tubeR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 8), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
        tubeR.position.set(0.36, 0.02, 0);
        tubeR.rotation.z = 0.85;
        const eveRing = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.55 }));
        eveRing.rotation.x = Math.PI / 2;
        art.add(aliceFlask, bobFlask, mixerVessel, vesselShell, tubeL, tubeR, eveRing);
        customUpdate = (t) => {
          const mix = (item.lab ? item.lab.val : 50) / 100;
          mixerVessel.material.color.setHSL(0.32 + mix * 0.26, 0.88, 0.52);
          mixerVessel.material.emissive.setHSL(0.32 + mix * 0.26, 0.88, 0.35);
          mixerVessel.scale.setScalar(0.95 + Math.sin(t * 3) * 0.06);
          eveRing.rotation.z = t * 0.9;
          art.rotation.y = Math.sin(t * 0.4) * 0.35;
        };
      } else if (item.shape === 'rsa_padlock') {
        // Real Sculpted Master Padlock with Brass Trim & Embossed Keyhole Plate
        const lockBody = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.74, 0.36), pixarObsidianMat);
        lockBody.position.y = -0.18;
        const brassBand = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.39), pixarBrassMat);
        brassBand.position.y = 0.14;
        const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.08, 18, 36, Math.PI), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4, metalness: 0.82, roughness: 0.15 }));
        shackle.position.y = 0.22;
        const keyPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.39, 24), pixarBrassMat);
        keyPlate.rotation.x = Math.PI / 2;
        keyPlate.position.y = -0.2;
        const keyHole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 16), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
        art.add(brassBand, keyPlate);
        keyHole.rotation.x = Math.PI / 2;
        keyHole.position.y = -0.18;
        const gearP = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 6, 8), new THREE.MeshStandardMaterial({ color: 0x818cf8, emissive: 0x4f46e5, emissiveIntensity: 0.5 }));
        gearP.position.set(-0.72, 0.12, 0);
        const gearQ = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 6, 8), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5 }));
        gearQ.position.set(0.72, 0.12, 0);
        art.add(lockBody, shackle, keyHole, gearP, gearQ);
        customUpdate = (t) => {
          const isPub = item.lab ? item.lab.state : true;
          shackle.position.y = isPub ? 0.22 : 0.42;
          shackle.rotation.y = isPub ? 0 : 0.45;
          shackle.material.color.setHex(isPub ? 0x38bdf8 : 0xf59e0b);
          keyHole.material.color.setHex(isPub ? 0x38bdf8 : 0xf59e0b);
          gearP.rotation.z = t * 1.1;
          gearQ.rotation.z = -t * 1.1;
          art.rotation.y = Math.sin(t * 0.5) * 0.45;
        };
      } else if (item.shape === 'pgp_wax_seal') {
        // Iconic 3D PGP Sealed Envelope + Web-of-Trust Constellation
        const env = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.78, 0.08), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.2 }));
        const flap = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.42, 4), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35 }));
        flap.rotation.z = Math.PI;
        flap.rotation.y = Math.PI / 4;
        flap.scale.z = 0.15;
        flap.position.set(0, 0.18, 0.05);
        const waxSeal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 20), new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.75 }));
        waxSeal.rotation.x = Math.PI / 2;
        waxSeal.position.set(0, -0.04, 0.08);
        const trustNodes = [];
        for (let k = 0; k < 5; k++) {
          const nd = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
          art.add(nd);
          trustNodes.push(nd);
        }
        art.add(env, flap, waxSeal);
        customUpdate = (t) => {
          const verified = item.lab ? item.lab.state : true;
          waxSeal.material.color.setHex(verified ? 0x10b981 : 0xf43f5e);
          waxSeal.material.emissive.setHex(verified ? 0x059669 : 0xe11d48);
          art.rotation.y = Math.sin(t * 0.55) * 0.4;
          trustNodes.forEach((nd, idx) => {
            const a = t * 0.9 + (idx / 5) * Math.PI * 2;
            nd.position.set(Math.cos(a) * 0.95, Math.sin(a * 2) * 0.32, Math.sin(a) * 0.6);
            nd.material.color.setHex(verified ? 0x34d399 : 0xf43f5e);
          });
        };
      } else if (item.shape === 'tor_onion') {
        // Real Sculpted Layered Crystal Onion Bulb + Emerald Sprout Crown
        const shells = [];
        const shellColors = [0xa855f7, 0xc084fc, 0x38bdf8];
        for (let s = 0; s < 3; s++) {
          const sh = new THREE.Mesh(
            new THREE.SphereGeometry(0.32 + s * 0.24, 24, 20, 0, Math.PI * 1.5),
            new THREE.MeshStandardMaterial({ color: shellColors[s], emissive: shellColors[s], emissiveIntensity: 0.28, roughness: 0.12, metalness: 0.22, transparent: true, opacity: 0.62, side: THREE.DoubleSide })
          );
          sh.scale.set(1.0, 1.15, 1.0);
          art.add(sh);
          shells.push(sh);
        }
        for (let st = -1; st <= 1; st++) {
          const sprout = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 12), pixarEmeraldMat);
          sprout.position.set(st * 0.08, 0.96, 0);
          sprout.rotation.z = st * -0.25;
          art.add(sprout);
        }
        const packet = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
        art.add(packet);
        customUpdate = (t) => {
          shells.forEach((sh, idx) => {
            sh.rotation.y = t * (idx % 2 === 0 ? 0.9 : -0.75) + idx;
            sh.rotation.x = Math.sin(t * 0.6 + idx) * 0.35;
          });
          const a = t * 2.2;
          packet.position.set(Math.cos(a) * 0.95, Math.sin(a * 2) * 0.25, Math.sin(a) * 0.95);
        };
      } else if (item.shape === 'zt_airlock') {
        // Real Sculpted Biometric Vault Chamber + Sapphire Crown Jewel
        const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85, roughness: 0.08, metalness: 0.25 }));
        const vaultCrown = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 14, 36), pixarBrassMat);
        vaultCrown.rotation.x = Math.PI / 2;
        vaultCrown.position.y = 0.52;
        const vaultFloor = vaultCrown.clone();
        vaultFloor.position.y = -0.52;
        art.add(vaultCrown, vaultFloor);
        const gates = [];
        for (let g = 0; g < 4; g++) {
          const a = (g / 4) * Math.PI * 2;
          const gate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.9, 0.12), pixarObsidianMat);
          const trim = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.14), pixarBrassMat);
          gate.add(trim);
          gate.position.set(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62);
          gate.rotation.y = -a + Math.PI / 2;
          art.add(gate);
          gates.push(gate);
        }
        const scanRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: 0x10b981 }));
        scanRing.rotation.x = Math.PI / 2;
        art.add(jewel, scanRing);
        customUpdate = (t) => {
          jewel.rotation.y = t * 1.4;
          scanRing.position.y = Math.sin(t * 2.4) * 0.45;
          gates.forEach((gt, idx) => {
            const pulse = Math.sin(t * 1.8 + idx * 1.5);
            gt.position.y = pulse > 0.7 ? 0.22 : 0;
          });
        };
      } else if (item.shape === 'pqc_lattice_cube') {
        // Iconic 3D Post-Quantum Lattice Matrix + Deflected Quantum Wave
        const nodes = [];
        for (let x = -1; x <= 1; x++) {
          for (let y = -1; y <= 1; y++) {
            for (let z = -1; z <= 1; z++) {
              if ((Math.abs(x) + Math.abs(y) + Math.abs(z)) % 2 === 0) {
                const pt = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 14), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.6, roughness: 0.1, metalness: 0.35 }));
                pt.position.set(x * 0.38, y * 0.38, z * 0.38);
                art.add(pt);
                nodes.push(pt);
              }
            }
          }
        }
        const latticeBox = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.82, 0.82), wireMat.clone());
        const qWave = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: 0xa855f7 }));
        art.add(latticeBox, qWave);
        customUpdate = (t) => {
          art.rotation.y = t * 0.45;
          qWave.rotation.x = t * 1.3;
          qWave.rotation.y = t * 0.8;
        };
      } else if (item.shape === 'iloveyou_swarm') {
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), baseMat.clone());
        art.add(core);
        const envs = [];
        for (let k = 0; k < 5; k++) {
          const env = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.05), wireMat.clone());
          const a = (k / 5) * Math.PI * 2;
          env.position.set(Math.cos(a) * 0.9, Math.sin(a * 2) * 0.2, Math.sin(a) * 0.9);
          art.add(env);
          envs.push(env);
        }
        customUpdate = (t) => {
          const safe = item.lab ? item.lab.state : false;
          art.rotation.y = t * (safe ? 0.2 : 1.1);
          core.material.color.setHex(safe ? 0x10b981 : 0xfb7185);
          envs.forEach(e => e.material.color.setHex(safe ? 0x10b981 : 0xfb7185));
        };
      } else if (item.shape === 'target_bridge') {
        const n1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.4 }));
        n1.position.x = -0.65;
        const n2 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.5 }));
        n2.position.x = 0.65;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.95), new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.2 }));
        art.add(n1, n2, wall);
        customUpdate = (t) => {
          const isolated = item.lab ? item.lab.state : false;
          wall.material.opacity = isolated ? 0.75 : 0.12;
          wall.material.color.setHex(isolated ? 0x10b981 : 0xf43f5e);
          n1.rotation.y = t * 0.5;
          n2.rotation.y = -t * 0.5;
        };
      } else if (item.shape === 'centrifuge') {
        // Pixar-Sculpted Titanium & Brass Centrifuge Array with Glass Domes
        const rotors = [];
        for (let r = -1; r <= 1; r++) {
          const unit = new THREE.Group();
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.15, 24), pixarPearlMat);
          const collarTop = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 10, 24), pixarBrassMat);
          collarTop.rotation.x = Math.PI / 2;
          collarTop.position.y = 0.45;
          const collarBot = collarTop.clone();
          collarBot.position.y = -0.45;
          const dome = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: r === 0 ? 0x10b981 : 0x38bdf8, emissive: r === 0 ? 0x059669 : 0x0284c7, emissiveIntensity: 0.5, roughness: 0.1, metalness: 0.3 }));
          dome.position.y = 0.57;
          unit.add(barrel, collarTop, collarBot, dome);
          unit.position.x = r * 0.56;
          art.add(unit);
          rotors.push(unit);
        }
        const spoofRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.035, 12, 48), new THREE.MeshBasicMaterial({ color: 0x10b981 }));
        spoofRing.rotation.x = Math.PI / 2;
        art.add(spoofRing);
        customUpdate = (t) => {
          const spoofed = item.lab ? item.lab.state : true;
          rotors.forEach((rot, idx) => {
            rot.rotation.y = t * (idx === 1 ? 6.0 : 2.0);
            rot.rotation.z = idx === 1 ? Math.sin(t * 14) * (spoofed ? 0.16 : 0.03) : 0;
          });
          spoofRing.material.color.setHex(spoofed ? 0x10b981 : 0xf43f5e);
        };
      } else if (item.shape === 'wannacry') {
        const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 1), wireMat);
        art.add(core);
        const nodes = [];
        for (let n = 0; n < 6; n++) {
          const nd = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), baseMat.clone());
          const a = (n / 6) * Math.PI * 2;
          nd.position.set(Math.cos(a) * 1.0, Math.sin(a * 2) * 0.25, Math.sin(a) * 1.0);
          art.add(nd);
          nodes.push(nd);
        }
        customUpdate = (t) => {
          const halted = item.lab ? item.lab.state : false;
          art.rotation.y = t * (halted ? 0.15 : 0.9);
          const pulse = halted ? 1 : 1 + Math.sin(t * 6) * 0.18;
          core.scale.setScalar(pulse);
          nodes.forEach(nd => nd.material.color.setHex(halted ? 0x10b981 : 0xf43f5e));
        };
      } else if (item.shape === 'prisms') {
        const p1 = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 4), new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.5 }));
        p1.position.x = -0.55;
        const p2 = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 4), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.5 }));
        p2.position.x = 0.55;
        const shared = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.8 }));
        art.add(p1, p2, shared);
        customUpdate = (t) => {
          p1.rotation.y = t;
          p2.rotation.y = -t;
          const mix = (item.lab ? item.lab.val : 50) / 100;
          shared.material.color.setHSL(0.35 + mix * 0.25, 0.85, 0.55);
          shared.rotation.y = t * 1.5;
        };
      } else if (item.shape === 'rsa_crystals') {
        const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 }));
        c1.position.x = -0.58;
        const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color: 0x818cf8, emissive: 0x4f46e5, emissiveIntensity: 0.6 }));
        c2.position.x = 0.58;
        const mono = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.15, 0.25), wireMat.clone());
        art.add(c1, c2, mono);
        customUpdate = (t) => {
          const isPub = item.lab ? item.lab.state : true;
          c1.rotation.y = t * 1.1;
          c2.rotation.y = -t * 1.1;
          mono.rotation.y = t * 0.4;
          mono.material.color.setHex(isPub ? 0x38bdf8 : 0xf59e0b);
        };
      } else if (item.shape === 'pgp_poly') {
        const poly = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), baseMat.clone());
        const seal = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.035, 8, 36), new THREE.MeshBasicMaterial({ color: 0x10b981 }));
        seal.rotation.x = Math.PI / 3;
        art.add(poly, seal);
        customUpdate = (t) => {
          const verified = item.lab ? item.lab.state : true;
          poly.rotation.y = t * 0.6;
          seal.rotation.z = t * 0.8;
          seal.material.color.setHex(verified ? 0x10b981 : 0xf43f5e);
        };
      } else if (item.shape === 'crt') {
        const monitor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.92, 0.85), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 }));
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.65), new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.8 }));
        screen.position.set(0, 0.04, 0.43);
        const pulseRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.025, 8, 28), wireMat.clone());
        pulseRing.rotation.x = Math.PI / 2;
        art.add(monitor, screen, pulseRing);
        customUpdate = (t) => {
          monitor.rotation.y = Math.sin(t * 0.6) * 0.25;
          screen.rotation.y = monitor.rotation.y;
          screen.position.x = Math.sin(monitor.rotation.y) * 0.43;
          screen.position.z = Math.cos(monitor.rotation.y) * 0.43;
          const s = 0.8 + (t * 0.6 % 1) * 0.55;
          pulseRing.scale.set(s, s, 1);
          pulseRing.material.opacity = 1 - (t * 0.6 % 1);
        };
      } else if (item.shape === 'ledger') {
        const vault = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.65), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.85 }));
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 8, 24), new THREE.MeshStandardMaterial({ color: 0xeab308, emissive: 0xca8a04, emissiveIntensity: 0.6 }));
        wheel.position.z = 0.36;
        const packets = [];
        for (let k = 0; k < 5; k++) {
          const pk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.8 }));
          art.add(pk);
          packets.push(pk);
        }
        art.add(vault, wheel);
        customUpdate = (t) => {
          wheel.rotation.z = t * 1.4;
          packets.forEach((pk, idx) => {
            const a = t * 1.2 + (idx / 5) * Math.PI * 2;
            pk.position.set(Math.cos(a) * 0.92, Math.sin(a * 2) * 0.3, Math.sin(a) * 0.92);
            pk.rotation.y = t * 2;
          });
        };
      } else if (item.shape === 'monolith') {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.45, 0.32), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.9 }));
        const lockRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.035, 8, 28), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
        const crack = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.38), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
        art.add(slab, lockRing, crack);
        customUpdate = (t) => {
          slab.rotation.y = t * 0.45;
          lockRing.rotation.x = t * 1.1;
          lockRing.rotation.y = t * 0.7;
          crack.position.y = Math.sin(t * 2.5) * 0.45;
        };
      } else if (item.shape === 'clockwork') {
        const g1 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 6, 12), new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 }));
        const g2 = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.07, 6, 10), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.85 }));
        g2.position.set(0.62, 0.42, 0);
        const sleeper = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.9 }));
        art.add(g1, g2, sleeper);
        customUpdate = (t) => {
          g1.rotation.z = t * 0.8;
          g2.rotation.z = -t * 1.3;
          sleeper.position.set(Math.cos(t * 1.5) * 0.85, Math.sin(t * 1.5) * 0.35, Math.sin(t * 1.5) * 0.85);
          sleeper.rotation.y = t * 2;
        };
      } else if (item.shape === 'chain') {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.045, 12, 48), pixarBrassMat);
        ring.rotation.x = Math.PI / 2;
        const cubes = [];
        for (let k = 0; k < 6; k++) {
          const cb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x047857, emissiveIntensity: 0.3, roughness: 0.16, metalness: 0.35 }));
          const band = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), pixarBrassMat);
          cb.add(band);
          cb.userData.ang = (k / 6) * Math.PI * 2;
          art.add(cb);
          cubes.push(cb);
        }
        art.add(ring);
        customUpdate = (t) => {
          const verified = item.lab ? item.lab.state : true;
          cubes.forEach((cb, idx) => {
            const a = cb.userData.ang + t * 0.8;
            cb.position.set(Math.cos(a) * 0.78, Math.sin(t * 2 + idx) * 0.12, Math.sin(a) * 0.78);
            cb.rotation.y = a;
            cb.material.color.setHex(!verified && idx === 0 ? 0xf43f5e : (verified ? 0x10b981 : 0xf59e0b));
          });
        };
      } else if (item.shape === 'worm') {
        const nodes = [];
        const coords = [[-0.65, -0.4], [0.65, -0.4], [0.65, 0.4], [-0.65, 0.4]];
        coords.forEach(([nx, nz]) => {
          const rack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.92, 0.34), new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0x9f1239, emissiveIntensity: 0.35, roughness: 0.16, metalness: 0.45 }));
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.38), pixarObsidianMat);
          cap.position.y = 0.48;
          const led = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.36), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
          led.position.y = 0.24;
          rack.add(cap, led);
          rack.position.set(nx, 0, nz);
          art.add(rack);
          nodes.push(rack);
        });
        const arc = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.03, 8, 28), wireMat.clone());
        arc.rotation.x = Math.PI / 2;
        art.add(arc);
        customUpdate = (t) => {
          const patched = item.lab ? item.lab.state : false;
          const activeIdx = Math.floor(t * (patched ? 1 : 4)) % 4;
          nodes.forEach((nd, idx) => {
            nd.material.color.setHex(patched ? 0x10b981 : (idx === activeIdx ? 0xf43f5e : 0xfb7185));
            nd.scale.y = idx === activeIdx && !patched ? 1.18 : 1;
          });
          arc.material.color.setHex(patched ? 0x10b981 : 0xf43f5e);
        };
      } else if (item.shape === 'lattice') {
        // Real Sculpted CPU Processor Die with Golden Pins & KPTI Isolation Wall
        const grid = new THREE.Group();
        const substrate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 1.1), pixarEmeraldMat);
        const ihs = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.76), pixarPearlMat);
        ihs.position.y = 0.12;
        grid.add(substrate, ihs);
        for (let p = -2; p <= 2; p++) {
          [-0.58, 0.58].forEach(side => {
            const pinX = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.08), pixarBrassMat);
            pinX.position.set(p * 0.2, -0.06, side);
            const pinZ = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.06), pixarBrassMat);
            pinZ.position.set(side, -0.06, p * 0.2);
            grid.add(pinX, pinZ);
          });
        }
        grid.rotation.x = 0.35;
        const barrier = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.25, 1.15), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 }));
        const probe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 16), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.12 }));
        art.add(grid, barrier, probe);
        customUpdate = (t) => {
          const isolated = item.lab ? item.lab.state : true;
          grid.rotation.y = t * 0.4;
          barrier.material.opacity = isolated ? 0.65 : 0.1;
          barrier.material.color.setHex(isolated ? 0x10b981 : 0xf43f5e);
          probe.position.x = isolated ? -0.45 : Math.sin(t * 3.5) * 0.72;
          probe.material.color.setHex(isolated ? 0x38bdf8 : 0xf43f5e);
        };
      } else if (item.shape === 'onion' || item.shape === 'zerotrust' || item.shape === 'cicada') {
        for (let s = 0; s < 3; s++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45 + s * 0.28, 0.035, 10, 36), baseMat);
          ring.rotation.x = s * 0.8;
          ring.rotation.y = s * 0.6;
          art.add(ring);
        }
        art.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), wireMat));
      } else if (item.shape === 'sql_gate') {
        const dbStack = new THREE.Group();
        for (let d = -1; d <= 1; d++) {
          const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 24), pixarPearlMat);
          cyl.position.set(0, d * 0.32, -0.35);
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.025, 8, 24), pixarBrassMat);
          rim.rotation.x = Math.PI / 2;
          rim.position.set(0, d * 0.32, -0.35);
          dbStack.add(cyl, rim);
        }
        art.add(dbStack);
        const leftGate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.18, 0.22), new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x047857, emissiveIntensity: 0.3, roughness: 0.16, metalness: 0.55 }));
        const rightGate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.18, 0.22), new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x047857, emissiveIntensity: 0.3, roughness: 0.16, metalness: 0.55 }));
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.55, 14), wireMat.clone());
        beam.rotation.z = Math.PI / 2;
        art.add(leftGate, rightGate, beam);
        customUpdate = (t) => {
          const safe = item.lab ? item.lab.state : true;
          const gap = safe ? 0.24 : 0.68 + Math.sin(t * 4) * 0.12;
          leftGate.position.x = -gap;
          rightGate.position.x = gap;
          leftGate.material.color.setHex(safe ? 0x10b981 : 0xf97316);
          rightGate.material.color.setHex(safe ? 0x10b981 : 0xf97316);
          beam.material.color.setHex(safe ? 0x10b981 : 0xf43f5e);
        };
      } else if (item.shape === 'prism_ai') {
        // Pixar-Sculpted Glossy AI Companion Bot Head + Security Gateway Halo
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.54, 24, 20), pixarPearlMat);
        head.scale.set(1.12, 0.92, 0.9);
        const screen = new THREE.Mesh(new THREE.SphereGeometry(0.44, 20, 16), pixarObsidianMat);
        screen.scale.set(1.08, 0.78, 0.52);
        screen.position.set(0, 0.02, 0.25);
        const aiEyes = [];
        [-1, 1].forEach(s => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), new THREE.MeshBasicMaterial({ color: 0x10b981 }));
          eye.scale.set(1.2, 0.85, 0.6);
          eye.position.set(s * 0.16, 0.05, 0.46);
          art.add(eye);
          aiEyes.push(eye);
        });
        const guardrail = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.04, 12, 48), new THREE.MeshBasicMaterial({ color: 0x10b981 }));
        guardrail.rotation.x = Math.PI / 2;
        art.add(head, screen, guardrail);
        customUpdate = (t) => {
          const guarded = item.lab ? item.lab.state : true;
          const col = guarded ? 0x10b981 : 0xec4899;
          aiEyes.forEach(e => e.material.color.setHex(col));
          guardrail.material.color.setHex(col);
          guardrail.rotation.z = t * (guarded ? 0.6 : 2.4);
          art.rotation.y = Math.sin(t * 0.65) * 0.45;
        };
      } else if (item.shape === 'monolith_paper') {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.4, 0.12), baseMat);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.5, 0.16), wireMat);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.02, 8, 32), new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.55 }));
        halo.rotation.x = Math.PI / 3;
        art.add(slab, frame, halo);
        customUpdate = (t) => {
          art.rotation.y = Math.sin(t * 0.5) * 0.4;
          halo.rotation.z = t * 0.9;
        };
      } else if (item.shape === 'moonlight_globe') {
        const outerGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.82, 18, 14), wireMat.clone());
        const coreNode = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 12), baseMat.clone());
        const pingRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 }));
        pingRing.rotation.x = Math.PI / 2;
        art.add(outerGlobe, coreNode, pingRing);
        customUpdate = (t) => {
          const active = item.lab ? item.lab.state : false;
          outerGlobe.rotation.y = t * (active ? 0.85 : 0.3);
          const s = active ? 1 + 0.22 * Math.sin(t * 4.5) : 1;
          pingRing.scale.set(s, s, 1);
          pingRing.material.color.setHex(active ? 0xf43f5e : 0x38bdf8);
          coreNode.material.color.setHex(active ? 0xf43f5e : 0x38bdf8);
        };
      } else if (item.shape === 'satoshi') {
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.95), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.8, transparent: true, opacity: 0.9 }));
        const keyCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.9 }));
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.32, 1.02), wireMat.clone());
        art.add(block, keyCore, frame);
        customUpdate = (t) => {
          const xray = item.lab ? item.lab.state : false;
          block.material.opacity = xray ? 0.22 : 0.92;
          keyCore.rotation.y = t * 1.4;
          keyCore.rotation.x = t * 0.7;
          art.rotation.y = t * 0.35;
        };
      } else if (item.shape === 'cicada_rings') {
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), baseMat.clone());
        const rings = [];
        for (let s = 1; s <= 3; s++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34 + s * 0.22, 0.025, 8, 28), wireMat.clone());
          ring.rotation.x = s * 0.7;
          ring.rotation.y = s * 0.5;
          art.add(ring);
          rings.push(ring);
        }
        art.add(core);
        customUpdate = (t) => {
          const decoding = item.lab ? item.lab.state : false;
          rings.forEach((r, idx) => {
            r.rotation.z = t * (decoding ? (idx + 1) * 0.9 : 0.2);
            r.material.color.setHex(decoding ? 0xc084fc : 0xa855f7);
          });
          core.rotation.y = -t * (decoding ? 1.5 : 0.4);
        };
      } else if (item.shape === 'shards') {
        const vault = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.85 }));
        const shards = [];
        for (let k = 0; k < 6; k++) {
          const sh = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.42, 4), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.7 }));
          const a = (k / 6) * Math.PI * 2;
          sh.userData.angle = a;
          art.add(sh);
          shards.push(sh);
        }
        art.add(vault);
        customUpdate = (t) => {
          const dumped = item.lab ? item.lab.state : false;
          const radius = dumped ? 1.05 : 0.62;
          shards.forEach((sh, idx) => {
            const a = sh.userData.angle + t * (dumped ? 1.1 : 0.35);
            sh.position.set(Math.cos(a) * radius, Math.sin(t * 2 + idx) * (dumped ? 0.35 : 0.12), Math.sin(a) * radius);
            sh.rotation.z = a;
            sh.material.color.setHex(dumped ? 0xf43f5e : 0x22d3ee);
            sh.material.emissive.setHex(dumped ? 0xe11d48 : 0x06b6d4);
          });
        };
      } else if (item.shape === 'vortex') {
        const rings = [];
        for (let k = 0; k < 4; k++) {
          const r = new THREE.Mesh(new THREE.TorusGeometry(0.32 + k * 0.2, 0.03, 8, 24), wireMat.clone());
          r.rotation.x = Math.PI / 2;
          r.position.y = (k - 1.5) * 0.28;
          art.add(r);
          rings.push(r);
        }
        const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 1.25, 12), baseMat.clone());
        art.add(stream);
        customUpdate = (t) => {
          const missing = item.lab ? item.lab.state : false;
          rings.forEach((r, idx) => {
            r.rotation.z = t * (missing ? 1.8 : 0.5) * (idx % 2 === 0 ? 1 : -1);
            r.material.color.setHex(missing ? 0xf43f5e : 0xf59e0b);
          });
          stream.material.color.setHex(missing ? 0xf43f5e : 0x10b981);
        };
      } else if (item.shape === 'globe') {
        art.add(new THREE.Mesh(new THREE.SphereGeometry(0.82, 18, 14), wireMat));
        art.add(new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 12), baseMat));
      } else {
        art.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), wireMat));
        art.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), baseMat));
      }

      const sprite = createPlaqueSprite(item.id, item.title, item.color);
      sprite.position.set(0, 3.9, 0);
      group.add(sprite);

      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.35, 3.6, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.9;
      hitMesh.userData.itemId = item.id;
      group.add(hitMesh);

      scene.add(group);
      hitMeshes.push(hitMesh);
      exhibitObjects.push({ item, group, art, hitMesh, ringMat, spotConeMat, bounceT: 0, update: customUpdate });
    }

    MUSEUM_ITEMS.forEach(buildSculpture);
    hitMeshes.push(kioskHit);

    // Pixar Micro-Reaction Spark Burst Pool
    const activeSparks = [];
    function triggerExhibitReaction(itemId) {
      const obj = exhibitObjects.find(o => o.item.id === itemId);
      if (!obj) return;
      obj.bounceT = 1.0;
      if (ecoMode) return;
      for (let i = 0; i < 12; i++) {
        const sp = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 8, 8),
          new THREE.MeshBasicMaterial({ color: obj.item.color, transparent: true, opacity: 0.95 })
        );
        const a = (i / 12) * Math.PI * 2;
        sp.position.set(obj.item.pos[0] + Math.cos(a) * 0.45, 2.0 + Math.random() * 0.4, obj.item.pos[2] + Math.sin(a) * 0.45);
        sp.userData = {
          vx: Math.cos(a) * (0.9 + Math.random() * 0.8),
          vy: 1.6 + Math.random() * 1.2,
          vz: Math.sin(a) * (0.9 + Math.random() * 0.8),
          life: 1.0
        };
        scene.add(sp);
        activeSparks.push(sp);
      }
    }

    // =========================================================================
    // 3. CAMERA NAVIGATION, RAYCASTING & TELEPORTATION
    // =========================================================================
    function glideTo(targetPos, lookAtPos) {
      const dir = new THREE.Vector3().subVectors(lookAtPos, targetPos).normalize();
      const targetYaw = Math.atan2(-dir.x, -dir.z);
      const targetPitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.8, 0.8));

      let deltaYaw = targetYaw - yaw;
      while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
      while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;

      glideState = {
        startPos: camera.position.clone(),
        endPos: targetPos.clone(),
        startYaw: yaw,
        endYaw: yaw + deltaYaw,
        startPitch: pitch,
        endPitch: targetPitch,
        t: 0
      };
    }

    function teleportToWing(wingName) {
      const cfg = WING_TELEPORTS[wingName];
      if (!cfg) return;
      document.getElementById('current-wing-label').textContent = cfg.label;
      document.querySelectorAll('.wing-btn').forEach(btn => {
        const active = btn.dataset.wing === wingName;
        btn.className = active
          ? 'wing-btn px-2.5 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
          : 'wing-btn px-2.5 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap text-slate-300 hover:bg-white/5';
      });
      glideTo(new THREE.Vector3(...cfg.pos), new THREE.Vector3(...cfg.look));
      playChime(520);
    }

    function focusExhibit(itemId) {
      const idx = MUSEUM_ITEMS.findIndex(i => i.id === itemId);
      if (idx === -1) return;
      const item = MUSEUM_ITEMS[idx];
      const offset = new THREE.Vector3(-item.pos[0], 0, -item.pos[2]);
      if (offset.lengthSq() < 0.1) offset.set(0, 0, -1);
      offset.normalize().multiplyScalar(4.4);
      const viewPos = new THREE.Vector3(item.pos[0] + offset.x, 2.2, item.pos[2] + offset.z);
      const lookPos = new THREE.Vector3(item.pos[0], 2.15, item.pos[2]);

      glideTo(viewPos, lookPos);
      droneTarget.set(item.pos[0] + 1.8, 3.4, item.pos[2] + 1.4);
      openDrawer(idx);
      triggerExhibitReaction(item.id);
      playChime(660);
    }

    let isDragging = false;
    let dragDist = 0;
    let prevPointer = { x: 0, y: 0 };
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();
    const tooltip = document.getElementById('hover-tooltip');

    canvas.addEventListener('pointerdown', (e) => {
      isDragging = true;
      dragDist = 0;
      prevPointer = { x: e.clientX, y: e.clientY };
      glideState = null;
      if (orbitMode) { orbitMode = false; const ol = document.getElementById('orbit-label'); if (ol) ol.textContent = 'Orbit'; }
    });

    window.addEventListener('pointermove', (e) => {
      if (isDragging) {
        const dx = e.clientX - prevPointer.x;
        const dy = e.clientY - prevPointer.y;
        dragDist += Math.hypot(dx, dy);
        yaw += dx * 0.004;
        pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, -1.1, 1.1);
        prevPointer = { x: e.clientX, y: e.clientY };
      }

      pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);

      exhibitObjects.forEach(o => { o.ringMat.opacity = 0.55; if (o.spotConeMat) o.spotConeMat.opacity = 0.055; });
      if (hits.length > 0 && !isDragging) {
        const itemId = hits[0].object.userData.itemId;
        const found = exhibitObjects.find(o => o.item.id === itemId);
        if (found) {
          found.ringMat.opacity = 1.0;
          if (found.spotConeMat) found.spotConeMat.opacity = 0.16;
          canvas.style.cursor = 'pointer';
          document.getElementById('tooltip-id').textContent = `${found.item.id} · ${found.item.year}`;
          document.getElementById('tooltip-title').textContent = found.item.title;
          tooltip.style.left = Math.min(e.clientX + 14, window.innerWidth - 230) + 'px';
          tooltip.style.top = Math.max(e.clientY - 46, 64) + 'px';
          tooltip.classList.remove('hidden');
        }
      } else {
        canvas.style.cursor = isDragging ? 'grabbing' : 'grab';
        tooltip.classList.add('hidden');
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (isDragging && dragDist < 6) {
        pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
        pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(pointerNDC, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        if (hits.length > 0) { if (hits[0].object.userData.isKiosk) openArchive(); else focusExhibit(hits[0].object.userData.itemId); }
      }
      isDragging = false;
    });

    window.addEventListener('keydown', (e) => {
      if (document.activeElement === document.getElementById('archive-search')) {
        if (e.key === 'Escape') closeArchive();
        return;
      }
      keys[e.key.toLowerCase()] = true;
      if (e.key.toLowerCase() === 'm') minimapPanel.classList.toggle('hidden');
      if (e.key === '?') { document.getElementById('help-modal').classList.toggle('hidden'); document.getElementById('help-modal').classList.toggle('flex'); }
      if (e.key === '/') { e.preventDefault(); openArchive(); }
      else if (e.key === 'Escape') { closeDrawer(); closeArchive(); }
    });
    window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

    document.querySelectorAll('.move-pad').forEach(btn => {
      const dir = btn.dataset.move;
      btn.addEventListener('pointerdown', () => { touchMoves[dir] = true; glideState = null; });
      btn.addEventListener('pointerup', () => { touchMoves[dir] = false; });
      btn.addEventListener('pointerleave', () => { touchMoves[dir] = false; });
    });

    // =========================================================================
    // 4. RICH CURATORIAL READER DRAWER, AUDIO GUIDE & ARCHIVE MODAL
    // =========================================================================
    let activeExhibitIndex = 0;
    let activeDrawerTab = 'story';
    const drawer = document.getElementById('reader-drawer');

    function switchDrawerTab(tabName) {
      activeDrawerTab = tabName;
      ['story', 'anatomy', 'timeline'].forEach(t => {
        document.getElementById('tab-' + t).classList.toggle('hidden', t !== tabName);
      });
      document.querySelectorAll('.dtab-btn').forEach(btn => {
        const active = btn.dataset.dtab === tabName;
        btn.className = active
          ? 'dtab-btn px-3 py-1 rounded-lg text-xs font-medium bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 transition'
          : 'dtab-btn px-3 py-1 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/5 transition';
      });
    }

    document.querySelectorAll('.dtab-btn').forEach(btn => {
      btn.addEventListener('click', () => switchDrawerTab(btn.dataset.dtab));
    });

    function stopSpeech() {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      document.getElementById('speak-label').textContent = 'Audio Guide';
    }

    function openDrawer(idx) {
      stopSpeech();
      activeExhibitIndex = idx;
      const item = MUSEUM_ITEMS[idx];
      document.getElementById('drawer-badge').textContent = item.id;
      document.getElementById('drawer-year').textContent = item.year;
      document.getElementById('drawer-wing').textContent = '· ' + item.wing;
      document.getElementById('drawer-title').textContent = item.title;
      document.getElementById('drawer-tagline').textContent = item.tagline;
      document.getElementById('drawer-sec1').textContent = item.sec1;
      document.getElementById('drawer-sec2').textContent = item.sec2;
      document.getElementById('drawer-sec3').textContent = item.sec3;
      document.getElementById('drawer-sculpture').textContent = item.sculpture;
      document.getElementById('drawer-source-link').href = item.url;
      document.getElementById('current-wing-label').textContent = item.wing;
      if (typeof recordMissionVisit === 'function') recordMissionVisit(item.id);
      if (typeof markVisited === 'function') markVisited(item.id);

      document.getElementById('drawer-guide-story').innerHTML = item.guideStory.map(p => `<p>${p}</p>`).join('');
      document.getElementById('drawer-anatomy-list').innerHTML = item.anatomy.map((step, i) => `
        <li class="flex gap-2.5 p-2.5 rounded-lg bg-white/[0.03] border border-white/10">
          <span class="font-mono-code text-[10px] font-bold text-cyan-300 shrink-0 mt-0.5">0${i + 1}</span>
          <span class="text-slate-200">${step}</span>
        </li>
      `).join('');

      document.getElementById('drawer-timeline-list').innerHTML = item.timeline.map(ev => `
        <div class="relative">
          <span class="font-mono-code text-[10px] text-cyan-300 font-semibold">${ev.date}</span>
          <p class="text-slate-200 text-xs">${ev.event}</p>
        </div>
      `).join('');
      document.getElementById('drawer-artifact-code').textContent = item.artifactCode;

      if (item.type === 'Mystery') {
        document.getElementById('label-sec1').textContent = 'Forensic Trail';
        document.getElementById('label-sec2').textContent = 'Known Clues';
        document.getElementById('label-sec3').textContent = 'What Remains Unsolved';
      } else {
        document.getElementById('label-sec1').textContent = 'Core Mechanism';
        document.getElementById('label-sec2').textContent = 'Impact & Significance';
        document.getElementById('label-sec3').textContent = 'Defense Lesson';
      }

      document.getElementById('drawer-meta').innerHTML = item.meta.map(m =>
        `<span class="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-mono-code text-slate-300">${m}</span>`
      ).join('');

      const labBox = document.getElementById('drawer-lab');
      const labControls = document.getElementById('lab-controls');
      if (item.lab) {
        labBox.classList.remove('hidden');
        document.getElementById('lab-desc').textContent = item.lab.desc;
        if (item.lab.type === 'toggle') {
          labControls.innerHTML = `<button type="button" id="lab-toggle-btn" class="w-full py-1.5 px-3 rounded-lg text-xs font-mono-code font-medium transition ${item.lab.state ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40' : 'bg-rose-500/20 text-rose-200 border border-rose-400/40'}">${item.lab.state ? item.lab.labelOn : item.lab.labelOff}</button>`;
          document.getElementById('lab-toggle-btn').addEventListener('click', () => {
            item.lab.state = !item.lab.state;
            triggerExhibitReaction(item.id);
            openDrawer(idx);
            playChime(item.lab.state ? 740 : 420);
          });
        } else if (item.lab.type === 'slider') {
          labControls.innerHTML = `<div class="flex items-center gap-3"><input id="lab-slider" type="range" min="${item.lab.min}" max="${item.lab.max}" value="${item.lab.val}" class="flex-1 accent-cyan-400" /><span id="lab-slider-val" class="font-mono-code text-xs text-cyan-300 w-8 text-right">${item.lab.val}</span></div>`;
          document.getElementById('lab-slider').addEventListener('input', (e) => {
            item.lab.val = Number(e.target.value);
            document.getElementById('lab-slider-val').textContent = item.lab.val;
          });
        }
      } else {
        labBox.classList.add('hidden');
        labControls.innerHTML = '';
      }

      drawer.classList.remove('translate-x-[115%]');
    }

    function closeDrawer() {
      orbitMode = false;
      const ol = document.getElementById('orbit-label'); if (ol) ol.textContent = 'Orbit';
      stopSpeech();
      drawer.classList.add('translate-x-[115%]');
    }

    document.getElementById('btn-speak-guide').addEventListener('click', () => {
      if (!('speechSynthesis' in window)) return;
      if (window.speechSynthesis.speaking) {
        stopSpeech();
        return;
      }
      const item = MUSEUM_ITEMS[activeExhibitIndex];
      const text = `${item.title}, ${item.year}. ${item.tagline} ${item.guideStory.join(' ')} Defense takeaway: ${item.sec3}`;
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 0.98;
      utter.onend = () => { document.getElementById('speak-label').textContent = 'Audio Guide'; };
      document.getElementById('speak-label').textContent = 'Stop Guide';
      window.speechSynthesis.speak(utter);
    });

    document.getElementById('btn-close-drawer').addEventListener('click', closeDrawer);
    document.getElementById('btn-orbit-exhibit').addEventListener('click', () => {
      if (activeExhibitIndex === null) return;
      orbitMode = !orbitMode;
      document.getElementById('orbit-label').textContent = orbitMode ? 'Stop Orbit' : 'Orbit';
      if (orbitMode) {
        glideState = null;
        const item = MUSEUM_ITEMS[activeExhibitIndex];
        orbitAngle = Math.atan2(camera.position.z - item.pos[2], camera.position.x - item.pos[0]);
      }
    });
    document.getElementById('btn-prev-exhibit').addEventListener('click', () => {
      focusExhibit(MUSEUM_ITEMS[(activeExhibitIndex - 1 + MUSEUM_ITEMS.length) % MUSEUM_ITEMS.length].id);
    });
    document.getElementById('btn-next-exhibit').addEventListener('click', () => {
      focusExhibit(MUSEUM_ITEMS[(activeExhibitIndex + 1) % MUSEUM_ITEMS.length].id);
    });

    // Archive Modal
    const archiveModal = document.getElementById('archive-modal');
    let currentFilter = 'All';

    function renderArchive() {
      const q = document.getElementById('archive-search').value.trim().toLowerCase();
      const filtered = MUSEUM_ITEMS.filter(item => {
        const matchType = currentFilter === 'All' || item.type === currentFilter;
        const matchText = !q || (item.id + ' ' + item.title + ' ' + item.wing + ' ' + item.tagline + ' ' + item.meta.join(' ')).toLowerCase().includes(q);
        return matchType && matchText;
      });

      const grid = document.getElementById('archive-grid');
      if (filtered.length === 0) {
        grid.innerHTML = `<div class="col-span-full text-center py-10 text-xs text-slate-400">No museum entries match your search.</div>`;
        return;
      }
      grid.innerHTML = filtered.map(item => `
        <button type="button" data-item-id="${item.id}" class="archive-card text-left p-3.5 rounded-xl bg-slate-900/70 hover:bg-slate-800/90 border border-white/10 hover:border-cyan-400/40 transition flex flex-col gap-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono-code text-[10px] px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300">${item.id} &middot; ${item.year}</span>
            <span class="text-[10px] text-slate-400">${item.wing}</span>
          </div>
          <div class="font-display text-sm font-semibold text-white">${item.title}</div>
          <p class="text-[11px] text-slate-300 line-clamp-2">${item.tagline}</p>
        </button>
      `).join('');

      grid.querySelectorAll('.archive-card').forEach(card => {
        card.addEventListener('click', () => {
          closeArchive();
          focusExhibit(card.dataset.itemId);
        });
      });
    }

    function openArchive() {
      renderArchive();
      archiveModal.classList.remove('hidden');
      document.getElementById('archive-search').focus();
    }
    function closeArchive() {
      archiveModal.classList.add('hidden');
    }

    document.getElementById('btn-archive').addEventListener('click', openArchive);
    document.getElementById('btn-close-archive').addEventListener('click', closeArchive);
    document.getElementById('archive-search').addEventListener('input', renderArchive);
    document.querySelectorAll('.archive-filter').forEach(btn => {
      btn.addEventListener('click', () => {
        currentFilter = btn.dataset.filter;
        document.querySelectorAll('.archive-filter').forEach(b => {
          b.className = b === btn
            ? 'archive-filter px-2.5 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 whitespace-nowrap'
            : 'archive-filter px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/5 whitespace-nowrap';
        });
        renderArchive();
      });
    });

    document.querySelectorAll('.wing-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        stopTour();
        teleportToWing(btn.dataset.wing);
      });
    });

    let tourTimer = null;
    let tourIdx = 0;
    const tourOrder = ['EX-02', 'EX-04', 'EX-06', 'EX-08', 'MY-03', 'MY-04', 'EX-12', 'RP-02'];
    function stopTour() {
      if (tourTimer) { clearInterval(tourTimer); tourTimer = null; }
      document.getElementById('tour-label').textContent = 'Tour';
    }
    document.getElementById('btn-tour').addEventListener('click', () => {
      if (tourTimer) { stopTour(); return; }
      document.getElementById('tour-label').textContent = 'Stop Tour';
      tourIdx = 0;
      focusExhibit(tourOrder[tourIdx]);
      tourTimer = setInterval(() => {
        tourIdx = (tourIdx + 1) % tourOrder.length;
        focusExhibit(tourOrder[tourIdx]);
      }, 9000);
    });

    // --- UNDERCOVER ANALYST MISSION LOGIC ---
    const missionObjectives = [
      { id: 'EX-02', label: 'Inspect Public-Key Origin (Diffie-Hellman)', wing: 'Innovations' },
      { id: 'EX-04', label: 'Analyze Stuxnet Telemetry Spoof', wing: 'Breach Vault' },
      { id: 'MY-03', label: 'Investigate Cicada 3301 Liber Primus', wing: 'Mysteries' },
      { id: 'EX-12', label: 'Test AI Prompt Injection Guardrail', wing: 'Pattern Lab' },
      { id: 'LAB-01', label: 'Complete an Awareness Lab (LAB-01–04)', wing: 'Pattern Lab', anyOf: ['LAB-01', 'LAB-02', 'LAB-03', 'LAB-04'] }
    ];
    const missionDone = new Set();

    function renderMission() {
      const list = document.getElementById('mission-list');
      list.innerHTML = missionObjectives.map(obj => {
        const done = missionDone.has(obj.id);
        return `<button type="button" data-goto="${obj.id}" class="mission-goto w-full text-left flex items-center justify-between p-2.5 rounded-xl border transition ${done ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100' : 'bg-white/[0.03] border-white/10 text-slate-200 hover:bg-white/10'}">
          <div>
            <div class="text-xs font-semibold">${obj.label}</div>
            <div class="text-[10px] text-slate-400">${obj.wing} · ${obj.id}</div>
          </div>
          <span class="font-mono-code text-[10px] px-2 py-0.5 rounded ${done ? 'bg-emerald-500/25 text-emerald-300' : 'bg-slate-800 text-slate-400'}">${done ? 'CLEARED' : 'PENDING'}</span>
        </button>`;
      }).join('');

      document.getElementById('mission-badge').textContent = `Mission ${missionDone.size}/${missionObjectives.length}`;
      const banner = document.getElementById('mission-status-banner');
      if (missionDone.size === missionObjectives.length) {
        banner.innerHTML = 'Status: <span class="text-emerald-300 font-bold">CLEARANCE GRANTED — Master Cyber Archivist!</span>';
      } else {
        banner.innerHTML = `Status: <span class="text-amber-300 font-semibold">${missionDone.size} of ${missionObjectives.length} Objectives Cleared</span>`;
      }

      list.querySelectorAll('.mission-goto').forEach(btn => {
        btn.addEventListener('click', () => {
          document.getElementById('mission-modal').classList.add('hidden');
          document.getElementById('mission-modal').classList.remove('flex');
          focusExhibit(btn.dataset.goto);
        });
      });
    }

    function recordMissionVisit(itemId) {
      missionObjectives.forEach(obj => {
        if (obj.id === itemId || (obj.anyOf && obj.anyOf.includes(itemId))) {
          missionDone.add(obj.id);
        }
      });
      document.getElementById('mission-badge').textContent = `Mission ${missionDone.size}/${missionObjectives.length}`;
    }

    document.getElementById('btn-mission').addEventListener('click', () => {
      renderMission();
      document.getElementById('mission-modal').classList.remove('hidden');
      document.getElementById('mission-modal').classList.add('flex');
    });
    document.getElementById('btn-close-mission').addEventListener('click', () => {
      document.getElementById('mission-modal').classList.add('hidden');
      document.getElementById('mission-modal').classList.remove('flex');
    });

    // --- LIVE 2D FLOORPLAN RADAR & CODEBREAKER STATION ---
    const minimapPanel = document.getElementById('minimap-panel');
    const minimapCanvas = document.getElementById('minimap-canvas');
    const mctx = minimapCanvas.getContext('2d');
    const radarCoords = document.getElementById('radar-coords');

    function worldToRadar(wx, wz) {
      return {
        x: 88 + wx * 1.32,
        y: 88 + wz * 1.32
      };
    }

    function drawMinimap() {
      if (minimapPanel.classList.contains('hidden')) return;
      mctx.clearRect(0, 0, 176, 176);

      // Wing corridors
      mctx.fillStyle = 'rgba(6, 182, 212, 0.14)';
      mctx.fillRect(68, 18, 40, 56); // North
      mctx.fillStyle = 'rgba(244, 63, 94, 0.14)';
      mctx.fillRect(104, 68, 66, 40); // East
      mctx.fillStyle = 'rgba(168, 85, 247, 0.14)';
      mctx.fillRect(16, 68, 56, 40); // West
      mctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
      mctx.fillRect(60, 104, 56, 64); // South

      // Rotunda circle
      mctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      mctx.lineWidth = 1.5;
      mctx.beginPath();
      mctx.arc(88, 88, 17, 0, Math.PI * 2);
      mctx.stroke();

      // Exhibit dots (with emerald passport ring when visited)
      MUSEUM_ITEMS.forEach(item => {
        const pt = worldToRadar(item.pos[0], item.pos[2]);
        if (visitedIds.has(item.id)) {
          mctx.strokeStyle = '#34d399';
          mctx.lineWidth = 1.2;
          mctx.beginPath();
          mctx.arc(pt.x, pt.y, 4.1, 0, Math.PI * 2);
          mctx.stroke();
        }
        mctx.fillStyle = '#' + item.color.toString(16).padStart(6, '0');
        mctx.beginPath();
        mctx.arc(pt.x, pt.y, 2.3, 0, Math.PI * 2);
        mctx.fill();
      });

      // Camera position & heading arrow
      const camPt = worldToRadar(camera.position.x, camera.position.z);
      mctx.save();
      mctx.translate(camPt.x, camPt.y);
      mctx.rotate(-yaw);
      mctx.fillStyle = '#f8fafc';
      mctx.beginPath();
      mctx.moveTo(0, -5);
      mctx.lineTo(3.8, 4);
      mctx.lineTo(-3.8, 4);
      mctx.closePath();
      mctx.fill();
      mctx.restore();

      radarCoords.textContent = `${Math.round(camera.position.x)}, ${Math.round(camera.position.z)}`;
    }

    minimapCanvas.addEventListener('click', (e) => {
      const rect = minimapCanvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      let best = null;
      let bestDist = 14;
      MUSEUM_ITEMS.forEach(item => {
        const pt = worldToRadar(item.pos[0], item.pos[2]);
        const d = Math.hypot(pt.x - cx, pt.y - cy);
        if (d < bestDist) {
          bestDist = d;
          best = item;
        }
      });
      if (best) focusExhibit(best.id);
    });

    document.getElementById('btn-map').addEventListener('click', () => {
      minimapPanel.classList.toggle('hidden');
    });

    // Codebreaker Station logic
    const cipherInput = document.getElementById('cipher-input');
    const cipherShift = document.getElementById('cipher-shift');
    const cipherShiftVal = document.getElementById('cipher-shift-val');
    const cipherOutput = document.getElementById('cipher-output');

    function updateCipher() {
      const s = parseInt(cipherShift.value, 10);
      cipherShiftVal.textContent = (s > 0 ? '+' : '') + s;
      const text = cipherInput.value.toUpperCase();
      let out = '';
      for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        if (code >= 65 && code <= 90) {
          out += String.fromCharCode(((code - 65 + s + 26) % 26) + 65);
        } else {
          out += text[i];
        }
      }
      cipherOutput.textContent = out || '—';
    }
    cipherInput.addEventListener('input', updateCipher);
    cipherShift.addEventListener('input', updateCipher);
    document.getElementById('btn-crack-preset').addEventListener('click', () => {
      cipherInput.value = 'FYEHU PXVHXP URWXQGD';
      cipherShift.value = '-3';
      updateCipher();
    });
    document.getElementById('btn-cipher').addEventListener('click', () => {
      updateCipher();
      document.getElementById('cipher-modal').classList.remove('hidden');
      document.getElementById('cipher-modal').classList.add('flex');
    });
    document.getElementById('btn-close-cipher').addEventListener('click', () => {
      document.getElementById('cipher-modal').classList.add('hidden');
      document.getElementById('cipher-modal').classList.remove('flex');
    });

    // --- INTERACTIVE CHRONOLOGY TIMELINE SCRUBBER ---
    const chronoMilestones = [
      { year: '1976', id: 'EX-02', label: 'DH' },
      { year: '1988', id: 'EX-01', label: 'Morris' },
      { year: '1996', id: 'EX-03', label: 'Tor' },
      { year: '2000', id: 'EX-15', label: 'LoveBug' },
      { year: '2008', id: 'MY-02', label: 'Satoshi' },
      { year: '2010', id: 'EX-04', label: 'Stuxnet' },
      { year: '2012', id: 'MY-03', label: 'Cicada' },
      { year: '2017', id: 'EX-06', label: 'WannaCry' },
      { year: '2020', id: 'EX-08', label: 'Sunburst' },
      { year: '2021', id: 'EX-10', label: 'Log4Shell' },
      { year: '2024', id: 'EX-11', label: 'ML-KEM' },
      { year: '2025', id: 'EX-12', label: 'AI Guard' }
    ];
    const chronoPillsEl = document.getElementById('chronology-pills');
    if (chronoPillsEl) {
      chronoPillsEl.innerHTML = chronoMilestones.map(m => `
        <button type="button" data-chrono="${m.id}" class="chrono-pill px-2 py-1 rounded-lg text-[10px] font-mono-code text-slate-300 hover:text-white hover:bg-cyan-500/20 border border-transparent hover:border-cyan-400/30 transition" title="${m.year} · ${m.label}">
          <span class="font-bold text-cyan-300">${m.year}</span>
        </button>
      `).join('');
      chronoPillsEl.querySelectorAll('.chrono-pill').forEach(btn => {
        btn.addEventListener('click', () => {
          chronoPillsEl.querySelectorAll('.chrono-pill').forEach(b => b.classList.remove('bg-cyan-500/25', 'border-cyan-400/40'));
          btn.classList.add('bg-cyan-500/25', 'border-cyan-400/40');
          focusExhibit(btn.dataset.chrono);
        });
      });
    }

    // --- VISITOR PASSPORT (LOCALSTORAGE) & HELP MODAL ---
    const visitedIds = new Set();
    try {
      const saved = JSON.parse(localStorage.getItem('cyber_museum_visited') || '[]');
      if (Array.isArray(saved)) saved.forEach(id => visitedIds.add(id));
    } catch (_) {}

    function updatePassportCount() {
      const el = document.getElementById('passport-count');
      if (el) el.textContent = `Visited ${visitedIds.size}/${MUSEUM_ITEMS.length}`;
    }
    updatePassportCount();

    function markVisited(id) {
      visitedIds.add(id);
      updatePassportCount();
      try {
        localStorage.setItem('cyber_museum_visited', JSON.stringify(Array.from(visitedIds)));
      } catch (_) {}
    }

    document.getElementById('btn-help').addEventListener('click', () => {
      document.getElementById('help-modal').classList.remove('hidden');
      document.getElementById('help-modal').classList.add('flex');
    });
    document.getElementById('btn-close-help').addEventListener('click', () => {
      document.getElementById('help-modal').classList.add('hidden');
      document.getElementById('help-modal').classList.remove('flex');
    });

    // --- MUSEUM SNAPSHOT & CYBER ARCHIVIST CERTIFICATION QUIZ ---
    document.getElementById('btn-snapshot').addEventListener('click', () => {
      renderer.render(scene, camera);
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'cyber_museum_snapshot.png';
      a.click();
    });

    const quizQuestions = [
      {
        q: 'Which 1976 breakthrough allowed two strangers to agree on a shared secret over an insecure network?',
        opts: ['Diffie-Hellman Key Exchange', 'WannaCry Kill-Switch', 'Log4Shell JNDI'],
        ans: 0,
        note: 'Diffie & Hellman (1976) laid the mathematical foundation for public-key exchange.'
      },
      {
        q: 'How did Stuxnet (2010) hide its physical sabotage of Natanz centrifuges from plant operators?',
        opts: ['Encrypted the SCADA screen with ransomware', 'Replayed 21 seconds of fake normal sensor telemetry', 'Deleted the PLC firmware'],
        ans: 1,
        note: 'Stuxnet replaced s7otbxdx.dll and replayed recorded normal telemetry while spinning rotors dangerously.'
      },
      {
        q: 'How did solvers verify that a Cicada 3301 clue was authentic and not an impersonator?',
        opts: ['A Bitcoin transaction memo', 'A verified OpenPGP signature (7A35090F)', 'An HTTPS certificate'],
        ans: 1,
        note: 'Every official Cicada 3301 puzzle message was signed with OpenPGP key 7A35090F.'
      },
      {
        q: 'What single-line defensive step stopped WannaCry’s global propagation in May 2017?',
        opts: ['Registering the hardcoded kill-switch domain', 'Unplugging undersea fiber cables', 'Rotating RSA keys'],
        ans: 0,
        note: 'Marcus Hutchins registered the unregistered kill-switch domain, halting new WannaCry infections.'
      },
      {
        q: 'Why is Indirect LLM Prompt Injection (OWASP LLM01:2025) possible in AI agents?',
        opts: ['GPUs lack ECC memory', 'LLMs process system rules and untrusted external text in one unified context stream', 'JSON parsers allow binary execution'],
        ans: 1,
        note: 'Because system instructions and untrusted data share one token stream, external pages can hijack tool calls.'
      }
    ];
    let quizIdx = 0;
    let quizScore = 0;

    function renderQuiz() {
      const body = document.getElementById('quiz-body');
      if (quizIdx >= quizQuestions.length) {
        const rank = quizScore >= 5 ? 'Chief Cyber Archivist' : quizScore >= 3 ? 'Senior Security Architect' : 'Junior Field Analyst';
        body.innerHTML = `
          <div class="p-4 rounded-xl bg-slate-900/90 border border-amber-400/30 text-center space-y-2">
            <div class="text-xs font-mono-code text-amber-300">DEBRIEF COMPLETE</div>
            <div class="text-2xl font-bold text-white">${quizScore} / ${quizQuestions.length}</div>
            <div class="text-sm font-semibold text-emerald-300">Clearance Rank: ${rank}</div>
          </div>
          <div class="flex gap-2">
            <button type="button" id="btn-download-cert" class="flex-1 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 transition">Download Certificate</button>
            <button type="button" id="btn-retry-quiz" class="flex-1 py-2 rounded-xl bg-amber-500/20 border border-amber-400/35 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 transition">Retake</button>
          </div>
        `;
        document.getElementById('btn-retry-quiz').addEventListener('click', () => {
          quizIdx = 0; quizScore = 0; renderQuiz();
        });
        document.getElementById('btn-download-cert').addEventListener('click', () => {
          const c = document.createElement('canvas');
          c.width = 1000; c.height = 620;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#04070d';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.strokeStyle = '#06b6d4';
          ctx.lineWidth = 6;
          ctx.strokeRect(24, 24, c.width - 48, c.height - 48);
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 2;
          ctx.strokeRect(40, 40, c.width - 80, c.height - 80);
          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 22px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('THE 3D CYBER MUSEUM // OFFICIAL CLEARANCE', 500, 110);
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 48px sans-serif';
          ctx.fillText(rank.toUpperCase(), 500, 220);
          ctx.fillStyle = '#34d399';
          ctx.font = 'bold 28px monospace';
          ctx.fillText(`QUIZ SCORE: ${quizScore}/${quizQuestions.length}  |  EXHIBITS VISITED: ${visitedIds.size}/${MUSEUM_ITEMS.length}`, 500, 310);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '20px sans-serif';
          ctx.fillText(`Undercover Mission Objectives Cleared: ${missionDone.size}/${missionObjectives.length}`, 500, 385);
          ctx.fillStyle = '#64748b';
          ctx.font = '16px monospace';
          ctx.fillText('ISSUED AT CENTRAL ROTUNDA DEBRIEFING CENTER', 500, 520);
          const a = document.createElement('a');
          a.href = c.toDataURL('image/png');
          a.download = 'cyber_museum_clearance_certificate.png';
          a.click();
        });
        return;
      }
      const item = quizQuestions[quizIdx];
      body.innerHTML = `
        <div class="flex items-center justify-between text-[11px] font-mono-code text-slate-400">
          <span>QUESTION ${quizIdx + 1} OF ${quizQuestions.length}</span>
          <span>SCORE: ${quizScore}</span>
        </div>
        <div class="text-sm font-semibold text-white leading-snug">${item.q}</div>
        <div class="space-y-2">
          ${item.opts.map((opt, i) => `<button type="button" data-opt="${i}" class="quiz-opt w-full text-left p-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-slate-200 hover:bg-white/10 transition">${opt}</button>`).join('')}
        </div>
        <div id="quiz-feedback" class="hidden p-2.5 rounded-xl text-xs"></div>
      `;
      body.querySelectorAll('.quiz-opt').forEach(btn => {
        btn.addEventListener('click', () => {
          const picked = parseInt(btn.dataset.opt, 10);
          const correct = picked === item.ans;
          if (correct) quizScore++;
          const fb = document.getElementById('quiz-feedback');
          fb.className = `p-2.5 rounded-xl text-xs border ${correct ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200' : 'bg-rose-500/15 border-rose-400/35 text-rose-200'}`;
          fb.innerHTML = `<strong>${correct ? 'Correct!' : 'Not quite.'}</strong> ${item.note} <button type="button" id="btn-next-q" class="ml-2 underline font-semibold">Next →</button>`;
          fb.classList.remove('hidden');
          body.querySelectorAll('.quiz-opt').forEach(b => b.disabled = true);
          document.getElementById('btn-next-q').addEventListener('click', () => { quizIdx++; renderQuiz(); });
        });
      });
    }

    document.getElementById('btn-quiz').addEventListener('click', () => {
      quizIdx = 0; quizScore = 0; renderQuiz();
      document.getElementById('quiz-modal').classList.remove('hidden');
      document.getElementById('quiz-modal').classList.add('flex');
    });
    document.getElementById('btn-close-quiz').addEventListener('click', () => {
      document.getElementById('quiz-modal').classList.add('hidden');
      document.getElementById('quiz-modal').classList.remove('flex');
    });

    // =========================================================================
    // 5. WEB AUDIO AMBIENT SOUND & ECO MODE
    // =========================================================================
    let audioCtx = null;
    let audioEnabled = false;
    let droneOsc = null;
    let droneGain = null;

    function playChime(freq) {
      if (!audioEnabled || !audioCtx) return;
      try {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.36);
      } catch (err) {}
    }

    document.getElementById('btn-audio').addEventListener('click', () => {
      audioEnabled = !audioEnabled;
      const icon = document.getElementById('audio-icon');
      icon.setAttribute('data-lucide', audioEnabled ? 'volume-2' : 'volume-x');
      onIconsRefresh();
      if (audioEnabled) {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        if (!droneOsc) {
          droneOsc = audioCtx.createOscillator();
          droneGain = audioCtx.createGain();
          droneOsc.type = 'triangle';
          droneOsc.frequency.setValueAtTime(65.41, audioCtx.currentTime);
          droneGain.gain.setValueAtTime(0.025, audioCtx.currentTime);
          droneOsc.connect(droneGain);
          droneGain.connect(audioCtx.destination);
          droneOsc.start();
        } else {
          droneGain.gain.setValueAtTime(0.025, audioCtx.currentTime);
        }
        playChime(587);
      } else if (droneGain && audioCtx) {
        droneGain.gain.setValueAtTime(0, audioCtx.currentTime);
      }
    });

    let ecoMode = false;
    let daylightMode = false;
    document.getElementById('btn-lighting').addEventListener('click', () => {
      daylightMode = !daylightMode;
      if (daylightMode) {
        scene.background.setHex(0x1e293b);
        ambientLight.intensity = 1.45;
        floor.material.color.setHex(0x1e293b);
        wallMat.color.setHex(0x273549);
        pillarMat.color.setHex(0x334155);
        beamMat.color.setHex(0x334155);
        document.getElementById('btn-lighting').classList.add('bg-amber-500/20');
      } else {
        scene.background.setHex(0x04070d);
        ambientLight.intensity = 0.6;
        floor.material.color.setHex(0x070b14);
        wallMat.color.setHex(0x09101f);
        pillarMat.color.setHex(0x0f172a);
        beamMat.color.setHex(0x0b1222);
        document.getElementById('btn-lighting').classList.remove('bg-amber-500/20');
      }
    });

    document.getElementById('btn-eco').addEventListener('click', () => {
      ecoMode = !ecoMode;
      renderer.setPixelRatio(ecoMode ? 1 : Math.min(window.devicePixelRatio, 2));
      ambientParticles.visible = !ecoMode;
      document.getElementById('btn-eco').classList.toggle('text-emerald-300', ecoMode);
    });

    // =========================================================================
    // 6. MAIN RENDER LOOP & RESIZE
    // =========================================================================
    const clock = new THREE.Clock();
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');

    let rafId = 0;
    let disposed = false;
    function animate() {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      aegisGroup.rotation.y = elapsed * 0.38;
      aegisGroup.position.y = 3.65 + Math.sin(elapsed * 1.5) * 0.12;
      cipherBand.rotation.y = -elapsed * 0.22;
      spireHalo1.rotation.x = Math.sin(elapsed * 0.5) * 0.45 + 0.4;
      spireHalo1.rotation.y = elapsed * 0.35;
      spireHalo2.rotation.z = elapsed * 0.28;
      spireHalo2.rotation.x = -0.55;
      const droneDelta = droneTarget.distanceTo(docentDrone.position);
      docentDrone.position.lerp(droneTarget, dt * 2.4);
      docentDrone.position.y += Math.sin(elapsed * 2.8) * 0.006;
      docentDrone.lookAt(camera.position.x, docentDrone.position.y, camera.position.z);
      // Pixar breathing squash-and-stretch + expressive eye blink every ~3.6s
      const breath = Math.sin(elapsed * 3.0) * 0.035;
      const moveStretch = Math.min(droneDelta * 0.04, 0.14);
      droneBody.scale.set(0.95 - breath + moveStretch * 0.4, 1.32 + breath - moveStretch * 0.3, 0.9 - breath);
      const blinkCycle = elapsed % 3.6;
      const eyeY = (blinkCycle > 3.42 && blinkCycle < 3.55) ? 0.12 : 0.78;
      droneEyes.forEach(e => { e.scale.y = eyeY; });
      droneFins.forEach(f => { f.mesh.rotation.z = f.side * (0.18 + Math.sin(elapsed * 3.5) * 0.09); });
      droneHalo1.rotation.z = elapsed * 2.1;
      droneHalo2.rotation.y = -elapsed * 1.6;
      if (!ecoMode) {
        ambientParticles.rotation.y = elapsed * 0.015;
        ambientParticles.position.y = Math.sin(elapsed * 0.5) * 0.25;
      }
      upperOculus.rotation.z = elapsed * 0.08;
      const distToVaultGate = Math.hypot(camera.position.x - 13.5, camera.position.z);
      const gateOpen = distToVaultGate < 7.5 ? THREE.MathUtils.clamp(1 - (distToVaultGate / 7.5), 0, 1) : 0;
      vaultLasers.forEach((b, idx) => {
        b.material.opacity = Math.max(0.05, (1 - gateOpen) * (0.45 + 0.25 * Math.sin(elapsed * 5 + idx)));
        b.scale.y = 1 - gateOpen * 0.85;
      });
      wayfindingPulses.forEach(w => {
        w.material.opacity = 0.18 + 0.35 * (0.5 + 0.5 * Math.sin(elapsed * 2.8 - w.userData.phase));
      });

      exhibitObjects.forEach(o => {
        o.update(elapsed);
        if (o.bounceT > 0) {
          o.bounceT = Math.max(0, o.bounceT - dt * 2.4);
          const s = 1 + Math.sin(o.bounceT * Math.PI * 2.5) * o.bounceT * 0.22;
          o.art.scale.set(s, 1 / Math.sqrt(s), s);
        } else if (o.art && o.item.shape !== 'iloveyou_heart') {
          const idleBreath = 1 + Math.sin(elapsed * 2.1 + o.item.pos[0]) * 0.025;
          o.art.scale.set(idleBreath, 1 + (1 - idleBreath) * 0.5, idleBreath);
        }
      });
      for (let i = activeSparks.length - 1; i >= 0; i--) {
        const sp = activeSparks[i];
        sp.userData.life -= dt * 1.4;
        sp.position.x += sp.userData.vx * dt;
        sp.position.y += sp.userData.vy * dt;
        sp.position.z += sp.userData.vz * dt;
        sp.userData.vy -= 2.2 * dt;
        sp.scale.setScalar(Math.max(0.01, sp.userData.life));
        sp.material.opacity = Math.max(0, sp.userData.life);
        if (sp.userData.life <= 0) {
          scene.remove(sp);
          sp.geometry.dispose();
          sp.material.dispose();
          activeSparks.splice(i, 1);
        }
      }

      // Real-time Wing Proximity Ambience & Fog Tint
      const px = camera.position.x, pz = camera.position.z;
      let zoneLabel = 'Central Rotunda';
      let targetFogHex = 0x04070d;
      if (pz < -13.5) { zoneLabel = 'Hall of Innovations'; targetFogHex = 0x04101a; }
      else if (px > 13.5) { zoneLabel = 'The Breach Vault'; targetFogHex = 0x13060c; }
      else if (px < -13.5) { zoneLabel = 'Unsolved Mysteries'; targetFogHex = 0x0d0617; }
      else if (pz > 13.5) { zoneLabel = 'Pattern Lab & Archive'; targetFogHex = 0x04120e; }
      const effectiveFog = daylightMode ? 0x1e293b : targetFogHex;
      scene.fog.color.lerp(new THREE.Color(effectiveFog), dt * 2.0);
      wingPackets.forEach(pk => {
        const u = ((elapsed * 0.16 + pk.userData.offset) % 1);
        const dist = 10 + u * pk.userData.max;
        pk.position.set(pk.userData.dx * dist, 0.14 + Math.sin(elapsed * 4 + dist) * 0.04, pk.userData.dz * dist);
      });
      if (!glideState && activeExhibitIndex === null) {
        document.getElementById('current-wing-label').textContent = zoneLabel;
      }

      if (orbitMode && activeExhibitIndex !== null) {
        const item = MUSEUM_ITEMS[activeExhibitIndex];
        orbitAngle += dt * 0.45;
        const rad = 4.3;
        camera.position.set(
          item.pos[0] + Math.cos(orbitAngle) * rad,
          2.35,
          item.pos[2] + Math.sin(orbitAngle) * rad
        );
        const lookDir = new THREE.Vector3(item.pos[0] - camera.position.x, 2.15 - camera.position.y, item.pos[2] - camera.position.z).normalize();
        yaw = Math.atan2(-lookDir.x, -lookDir.z);
        pitch = Math.asin(THREE.MathUtils.clamp(lookDir.y, -0.8, 0.8));
      } else if (glideState) {
        glideState.t = Math.min(glideState.t + dt * 1.15, 1);
        const s = glideState.t < 0.5 ? 2 * glideState.t * glideState.t : 1 - Math.pow(-2 * glideState.t + 2, 2) / 2;
        camera.position.lerpVectors(glideState.startPos, glideState.endPos, s);
        yaw = THREE.MathUtils.lerp(glideState.startYaw, glideState.endYaw, s);
        pitch = THREE.MathUtils.lerp(glideState.startPitch, glideState.endPitch, s);
        if (glideState.t >= 1) glideState = null;
      } else {
        const speed = 10 * dt;
        const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

        if (keys['w'] || keys['arrowup'] || touchMoves.forward) camera.position.addScaledVector(forward, speed);
        if (keys['s'] || keys['arrowdown'] || touchMoves.backward) camera.position.addScaledVector(forward, -speed);
        if (keys['a'] || keys['arrowleft'] || touchMoves.left) camera.position.addScaledVector(right, -speed);
        if (keys['d'] || keys['arrowright'] || touchMoves.right) camera.position.addScaledVector(right, speed);

        camera.position.x = THREE.MathUtils.clamp(camera.position.x, -58, 58);
        camera.position.z = THREE.MathUtils.clamp(camera.position.z, -47, 57);
      }

      euler.set(pitch, yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);
      drawMinimap();
      renderer.render(scene, camera);
    }

    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);

    onIconsRefresh();
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      try { stopTour(); } catch (_) {}
      try { stopSpeech(); } catch (_) {}
      try { renderer.dispose(); } catch (_) {}
    };
}
