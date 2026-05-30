// ===== THREE.JS 3D RENDERER =====
// SpongeBob Jellyfish Hunting Game
// Coordinate mapping: game pixels (0-960, 0-540) → world units (-24..24, -13.5..13.5)
// Scale factor: 1 game pixel = 0.05 world units

const SCALE = 0.05;
const WORLD_W = 48;
const WORLD_H = 27;
const SEAWEED_Z = 13.5; // near edge (screen bottom = seaweed side)

function gameToWorld(gx, gy) {
  return {
    x: (gx - 480) * SCALE,
    z: (gy - 270) * SCALE, // gameY=540 (bottom/seaweed) → +Z (near camera), gameY=0 (top) → -Z (far)
  };
}

function worldToGame(wx, wz) {
  return {
    x: wx / SCALE + 480,
    y: wz / SCALE + 270,
  };
}

class ThreeRenderer {
  constructor(containerId) {
    this.container = document.getElementById(containerId);

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1785a6);
    this.scene.fog = new THREE.Fog(0x1785a6, 28, 52);

    // Camera — positioned so seaweed (Z=13.5, Y=0-7) is inside FOV bottom,
    // far field (Z=-13.5) is inside FOV top
    this.camera = new THREE.PerspectiveCamera(48, this.container.clientWidth / Math.max(this.container.clientHeight, 1) || 16 / 9, 0.1, 100);
    this.camera.position.set(0, 22, 22);
    this.camera.lookAt(0, 1, 0);
    this.camTarget = new THREE.Vector3(0, 1, 0);
    this.camPos = new THREE.Vector3(0, 22, 22);
    this.camShake = 0;
    this.focusPlayerId = null; // player id to temporarily focus camera on
    this.focusTimer = 0;       // seconds remaining for focus

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;

    // Lights
    this.setupLights();

    // Materials cache
    this.materials = {};

    // Environment
    this.buildSeafloor();
    this.buildSeaweed();

    // Entity containers
    this.playerMeshes = {};
    this.protectionSprites = {};
    this.jellyfishMeshes = [];
    this.giantJellyMesh = null;
    this.bossJellyMeshes = [];
    this.bulletPool = [];
    this.bulletIndex = 0;
    this.textSprites = [];

    // Pre-allocate bullet pool
    for (let i = 0; i < 50; i++) {
      const mesh = this.createBulletMesh();
      mesh.visible = false;
      this.scene.add(mesh);
      this.bulletPool.push(mesh);
    }

    // Red-light mode objects
    this.redLightSignal = null;
    this.planktonMesh = null;

    // Resize handler
    this._onResize = () => this.resize();
    window.addEventListener("resize", this._onResize);

    // Time tracking
    this._time = 0;

    // Camera mode
    this.characterView = false;  // true = close third-person behind selected character
  }

  // ===== LIGHTS =====
  setupLights() {
    const ambient = new THREE.AmbientLight(0x4488bb, 0.55);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0x88ccff, 0x445522, 0.4);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffeedd, 0.9);
    sun.position.set(8, 22, -4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 80;
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 20;
    sun.shadow.camera.bottom = -20;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
  }

  // ===== ENVIRONMENT =====
  buildSeafloor() {
    // Main sand plane
    const sandGeo = new THREE.PlaneGeometry(WORLD_W + 4, WORLD_H + 6, 32, 24);
    // Add slight height variation
    const pos = sandGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      pos.setZ(i, (Math.sin(x * 0.8 + y * 0.5) * 0.15 + Math.cos(x * 1.3 - y * 0.7) * 0.1));
    }
    sandGeo.computeVertexNormals();

    const sandMat = new THREE.MeshStandardMaterial({ color: 0xe8c97f, roughness: 0.85, metalness: 0.05 });
    const sand = new THREE.Mesh(sandGeo, sandMat);
    sand.rotation.x = -Math.PI / 2;
    sand.position.y = -0.05;
    sand.receiveShadow = true;
    sand.renderOrder = 0;
    this.scene.add(sand);
    this.seafloor = sand;

    // Darker sand strip at bottom (deeper water illusion)
    const deepGeo = new THREE.PlaneGeometry(WORLD_W + 4, WORLD_H + 6, 1, 1);
    const deepMat = new THREE.MeshStandardMaterial({ color: 0xc49550, roughness: 0.9, metalness: 0, transparent: true, opacity: 0.35 });
    const deep = new THREE.Mesh(deepGeo, deepMat);
    deep.rotation.x = -Math.PI / 2;
    deep.position.y = -0.02;
    deep.renderOrder = 1;
    this.scene.add(deep);

    // Scattered small rocks
    const rockGeo = new THREE.IcosahedronGeometry(0.12, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x887766, roughness: 0.7, metalness: 0.1 });
    for (let i = 0; i < 40; i++) {
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.set((Math.random() - 0.5) * WORLD_W, 0.02, (Math.random() - 0.5) * WORLD_H);
      rock.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      rock.scale.setScalar(0.5 + Math.random() * 1.2);
      rock.castShadow = true;
      rock.receiveShadow = true;
      rock.renderOrder = 1;
      this.scene.add(rock);
    }

    // Coral decorations
    const coralMat = new THREE.MeshStandardMaterial({ color: 0xee7755, roughness: 0.5, metalness: 0.1 });
    for (let i = 0; i < 6; i++) {
      const h = 0.4 + Math.random() * 1.2;
      const coralGeo = new THREE.CylinderGeometry(0.08, 0.18, h, 6, 3);
      const coral = new THREE.Mesh(coralGeo, coralMat);
      coral.position.set((Math.random() - 0.5) * WORLD_W * 0.85, h / 2, (Math.random() - 0.5) * WORLD_H * 0.8);
      coral.castShadow = true;
      coral.renderOrder = 2;
      this.scene.add(coral);

      // Small branches
      for (let j = 0; j < 3; j++) {
        const brGeo = new THREE.CylinderGeometry(0.03, 0.06, h * 0.4, 5, 2);
        const br = new THREE.Mesh(brGeo, coralMat);
        br.position.copy(coral.position);
        br.position.y += h * (0.3 + j * 0.2);
        br.position.x += (Math.random() - 0.5) * 0.25;
        br.position.z += (Math.random() - 0.5) * 0.25;
        br.rotation.z = (Math.random() - 0.5) * 0.8;
        br.rotation.x = (Math.random() - 0.5) * 0.8;
        br.renderOrder = 2;
        this.scene.add(br);
      }
    }

    // Void abyss below and beyond the seafloor edges
    var voidMat = new THREE.MeshBasicMaterial({ color: 0x041a25 });
    var voidPlane = new THREE.PlaneGeometry(WORLD_W * 2, WORLD_H * 2);
    var voidMesh = new THREE.Mesh(voidPlane, voidMat);
    voidMesh.rotation.x = -Math.PI / 2;
    voidMesh.position.y = -3;
    voidMesh.renderOrder = -1;
    this.scene.add(voidMesh);

    // Left void wall
    var wallGeoLR = new THREE.PlaneGeometry(1, WORLD_H + 6);
    var wallMat = new THREE.MeshBasicMaterial({ color: 0x05202e, side: THREE.DoubleSide });
    var leftWall = new THREE.Mesh(wallGeoLR, wallMat);
    leftWall.position.set(-WORLD_W / 2 - 2.5, -1, 0);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.renderOrder = -1;
    this.scene.add(leftWall);

    // Right void wall
    var rightWall = new THREE.Mesh(wallGeoLR, wallMat);
    rightWall.position.set(WORLD_W / 2 + 2.5, -1, 0);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.renderOrder = -1;
    this.scene.add(rightWall);

    // Far void wall (top edge)
    var wallGeoFB = new THREE.PlaneGeometry(WORLD_W + 4, 1);
    var topWall = new THREE.Mesh(wallGeoFB, wallMat);
    topWall.position.set(0, -1, -WORLD_H / 2 - 3.5);
    topWall.renderOrder = -1;
    this.scene.add(topWall);

    // Bottom void wall (behind seaweed)
    var wallGeoBot = new THREE.PlaneGeometry(WORLD_W + 4, 1);
    var botWall = new THREE.Mesh(wallGeoBot, wallMat);
    botWall.position.set(0, -1, WORLD_H / 2 + 0.5);
    botWall.renderOrder = -1;
    this.scene.add(botWall);
  }

  buildSeaweed() {
    this.seaweedGroup = new THREE.Group();
    this.seaweedData = [];

    // Seaweed zone: z ∈ [9.6, 13.5] — near edge, close to camera
    // Tall, brightly colored seaweed clearly visible from isometric camera angle
    const rows = [
      { z: 13.5, density: 0.10, heightBase: 7.5, heightVar: 3.0, opacity: 0.92, colorBase: 0x48e88a, colorAlt: 0x2ecc71 },
      { z: 12.6, density: 0.12, heightBase: 7.2, heightVar: 2.8, opacity: 0.86, colorBase: 0x42e084, colorAlt: 0x2bc866 },
      { z: 11.7, density: 0.14, heightBase: 6.8, heightVar: 2.6, opacity: 0.80, colorBase: 0x3cd87a, colorAlt: 0x28c060 },
      { z: 10.8, density: 0.16, heightBase: 6.3, heightVar: 2.4, opacity: 0.74, colorBase: 0x36d070, colorAlt: 0x25b85a },
      { z: 9.9,  density: 0.18, heightBase: 5.8, heightVar: 2.2, opacity: 0.68, colorBase: 0x30c866, colorAlt: 0x22b054 },
      { z: 9.0,  density: 0.20, heightBase: 5.3, heightVar: 2.0, opacity: 0.62, colorBase: 0x2ac05c, colorAlt: 0x1fa84e },
      { z: 8.2,  density: 0.22, heightBase: 4.8, heightVar: 1.8, opacity: 0.56, colorBase: 0x24b852, colorAlt: 0x1ca048 },
    ];

    for (let row = 0; row < rows.length; row++) {
      const cfg = rows[row];

      for (let x = -WORLD_W / 2; x < WORLD_W / 2; x += cfg.density) {
        const height = cfg.heightBase + ((x * 17 + row * 41) % 37) * (cfg.heightVar / 37);
        const segs = 12;
        const topR = 0.05;
        const botR = 0.14 + (3 - row) * 0.025;
        const stemGeo = new THREE.CylinderGeometry(topR, botR, height, 7, segs);
        const stemColor = (Math.abs(x * 3.7) % 3.6) < 1.8 ? cfg.colorBase : cfg.colorAlt;
        const stemMat = new THREE.MeshStandardMaterial({
          color: stemColor,
          roughness: 0.4,
          metalness: 0.02,
          transparent: true,
          opacity: cfg.opacity,
        });
        const stem = new THREE.Mesh(stemGeo, stemMat);
        stem.position.set(x, height / 2, cfg.z);
        stem.castShadow = true;
        stem.renderOrder = 3;
        this.seaweedGroup.add(stem);

        // Leaf blades on all rows for fuller seaweed look
        if (Math.abs(x * 5.1) % 3.6 < cfg.density * 1.4) {
          const leafGroup = new THREE.Group();
          const leafLen = 0.8 + Math.random() * 1.0;
          const leafW = 0.22 + Math.random() * 0.14;
          const leafGeo = new THREE.BoxGeometry(leafW, leafLen, 0.03);
          const leafMat = new THREE.MeshStandardMaterial({
            color: row === 0 ? 0x6af5a2 : (row === 1 ? 0x4de080 : 0x3ac970),
            roughness: 0.30,
            metalness: 0.01,
            transparent: true,
            opacity: 0.82,
            side: THREE.DoubleSide,
          });
          const leaf = new THREE.Mesh(leafGeo, leafMat);
          leaf.position.y = leafLen / 2;
          leafGroup.add(leaf);

          // Smaller offset blade
          const l2Geo = new THREE.BoxGeometry(leafW * 0.6, leafLen * 0.7, 0.02);
          const l2 = new THREE.Mesh(l2Geo, leafMat.clone());
          l2.material.opacity = 0.55;
          l2.position.set(leafW * 0.45, leafLen * 0.32, 0.03);
          l2.rotation.z = 0.25;
          leafGroup.add(l2);

          leafGroup.position.set(x, height * 0.35, cfg.z);
          leafGroup.rotation.z = (Math.random() - 0.5) * 0.7;
          leafGroup.renderOrder = 3;
          const baseRotation = leafGroup.rotation.z;
          leafGroup.userData = { isLeaf: true, baseRotation: baseRotation };
          this.seaweedGroup.add(leafGroup);
          this.seaweedData.push({ mesh: leafGroup, baseX: x, height: 0, baseY: cfg.z, isLeaf: true, baseRotation: baseRotation });
        }

        this.seaweedData.push({
          mesh: stem,
          baseX: x,
          height,
          baseY: cfg.z,
          seed: x * 7.13 + row * 3.7,
        });
      }
    }
    this.scene.add(this.seaweedGroup);
  }

  // ===== MESH FACTORIES =====
  createSpongeBobMesh() {
    const group = new THREE.Group();

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.35, 8);
    const legMat = new THREE.MeshStandardMaterial({ color: 0xffe85c, roughness: 0.4 });
    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-0.18, -0.45, 0);
    leftLeg.castShadow = true;
    group.add(leftLeg);
    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(0.18, -0.45, 0);
    rightLeg.castShadow = true;
    group.add(rightLeg);

    // Shoes
    const shoeGeo = new THREE.BoxGeometry(0.14, 0.08, 0.22);
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3 });
    const leftShoe = new THREE.Mesh(shoeGeo, shoeMat);
    leftShoe.position.set(-0.18, -0.64, 0.05);
    leftShoe.castShadow = true;
    group.add(leftShoe);
    const rightShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rightShoe.position.set(0.18, -0.64, 0.05);
    rightShoe.castShadow = true;
    group.add(rightShoe);

    // Pants
    const pantsGeo = new THREE.BoxGeometry(1.05, 0.28, 0.6);
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2a, roughness: 0.45 });
    const pants = new THREE.Mesh(pantsGeo, pantsMat);
    pants.position.y = -0.18;
    pants.castShadow = true;
    group.add(pants);

    // Belt
    const beltGeo = new THREE.BoxGeometry(1.08, 0.05, 0.62);
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 });
    const belt = new THREE.Mesh(beltGeo, beltMat);
    belt.position.y = 0.02;
    group.add(belt);

    // Body (yellow sponge)
    const bodyGeo = new THREE.BoxGeometry(1.05, 0.65, 0.7);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffe85c, roughness: 0.35, metalness: 0.05 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.4;
    body.castShadow = true;
    group.add(body);

    // White shirt
    const shirtGeo = new THREE.BoxGeometry(0.98, 0.24, 0.05);
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    const shirt = new THREE.Mesh(shirtGeo, shirtMat);
    shirt.position.set(0, 0.48, 0.37);
    group.add(shirt);

    // Red tie
    const tieGeo = new THREE.BoxGeometry(0.07, 0.16, 0.03);
    const tieMat = new THREE.MeshStandardMaterial({ color: 0xdd3333, roughness: 0.25 });
    const tie = new THREE.Mesh(tieGeo, tieMat);
    tie.position.set(0, 0.44, 0.39);
    group.add(tie);

    // Eyes
    const eyeGeo = new THREE.SphereGeometry(0.14, 10, 8);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1 });
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.18, 0.58, 0.37);
    group.add(leftEye);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.18, 0.58, 0.37);
    group.add(rightEye);

    // Pupils
    const pupilGeo = new THREE.SphereGeometry(0.06, 8, 6);
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x2266aa, roughness: 0.05 });
    const leftPupil = new THREE.Mesh(pupilGeo, pupilMat);
    leftPupil.position.set(-0.18, 0.58, 0.49);
    group.add(leftPupil);
    const rightPupil = new THREE.Mesh(pupilGeo, pupilMat);
    rightPupil.position.set(0.18, 0.58, 0.49);
    group.add(rightPupil);

    // Nose
    const noseGeo = new THREE.CylinderGeometry(0.04, 0.07, 0.2, 8);
    const nose = new THREE.Mesh(noseGeo, new THREE.MeshStandardMaterial({ color: 0xffe85c, roughness: 0.3 }));
    nose.position.set(0, 0.52, 0.46);
    nose.rotation.x = Math.PI / 2;
    group.add(nose);

    // Cheeks
    const cheekGeo = new THREE.SphereGeometry(0.05, 6, 4);
    const cheekMat = new THREE.MeshStandardMaterial({ color: 0xffaaaa, roughness: 0.2 });
    const leftCheek = new THREE.Mesh(cheekGeo, cheekMat);
    leftCheek.position.set(-0.3, 0.42, 0.36);
    group.add(leftCheek);
    const rightCheek = new THREE.Mesh(cheekGeo, cheekMat);
    rightCheek.position.set(0.3, 0.42, 0.36);
    group.add(rightCheek);

    // Smile
    const smileGeo = new THREE.TorusGeometry(0.14, 0.025, 6, 8, Math.PI);
    const smile = new THREE.Mesh(smileGeo, new THREE.MeshStandardMaterial({ color: 0x442211, roughness: 0.2 }));
    smile.position.set(0, 0.39, 0.38);
    smile.rotation.z = Math.PI;
    group.add(smile);

    // Front teeth
    const toothGeo = new THREE.BoxGeometry(0.06, 0.08, 0.03);
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1 });
    const toothL = new THREE.Mesh(toothGeo, toothMat);
    toothL.position.set(-0.04, 0.33, 0.42);
    group.add(toothL);
    const toothR = new THREE.Mesh(toothGeo, toothMat);
    toothR.position.set(0.04, 0.33, 0.42);
    group.add(toothR);

    group.userData = { characterType: "spongebob" };
    return group;
  }

  createPatrickMesh() {
    const group = new THREE.Group();

    // Cone body (5 segments for star-like shape)
    const bodyGeo = new THREE.ConeGeometry(0.75, 1.5, 5);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xff8fa7, roughness: 0.35, metalness: 0.03 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.4;
    body.castShadow = true;
    group.add(body);

    // Green shorts
    const shortsGeo = new THREE.CylinderGeometry(0.6, 0.65, 0.3, 6);
    const shortsMat = new THREE.MeshStandardMaterial({ color: 0x63b45f, roughness: 0.4 });
    const shorts = new THREE.Mesh(shortsGeo, shortsMat);
    shorts.position.y = -0.25;
    shorts.castShadow = true;
    group.add(shorts);

    // Purple flower pattern on shorts
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2;
      const flowerGeo = new THREE.SphereGeometry(0.06, 4, 3);
      const flower = new THREE.Mesh(flowerGeo, new THREE.MeshStandardMaterial({ color: 0xbb66cc, roughness: 0.2 }));
      flower.position.set(Math.cos(angle) * 0.45, -0.18, Math.sin(angle) * 0.45);
      group.add(flower);
    }

    // Eyes
    const eyeGeo = new THREE.SphereGeometry(0.16, 10, 8);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08 });
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.2, 0.68, 0.62);
    group.add(leftEye);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.2, 0.68, 0.62);
    group.add(rightEye);

    // Pupils
    const pupilGeo = new THREE.SphereGeometry(0.07, 8, 6);
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x113344, roughness: 0.05 });
    const leftPupil = new THREE.Mesh(pupilGeo, pupilMat);
    leftPupil.position.set(-0.2, 0.66, 0.75);
    group.add(leftPupil);
    const rightPupil = new THREE.Mesh(pupilGeo, pupilMat);
    rightPupil.position.set(0.2, 0.66, 0.75);
    group.add(rightPupil);

    // Smile
    const smileGeo = new THREE.TorusGeometry(0.1, 0.02, 6, 8, Math.PI);
    const smile = new THREE.Mesh(smileGeo, new THREE.MeshStandardMaterial({ color: 0x442211, roughness: 0.2 }));
    smile.position.set(0, 0.52, 0.7);
    group.add(smile);

    group.userData = { characterType: "patrick" };
    return group;
  }

  createJellyfishMesh(radius) {
    const group = new THREE.Group();

    // Dome (half sphere)
    const domeGeo = new THREE.SphereGeometry(radius, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const domeMat = new THREE.MeshStandardMaterial({
      color: 0xd889ff,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.78,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.y = 0;
    dome.renderOrder = 4;
    dome.material.depthWrite = false;
    group.add(dome);

    // Tentacles
    const tentacleMat = new THREE.MeshStandardMaterial({
      color: 0xb870dd,
      roughness: 0.3,
      transparent: true,
      opacity: 0.7,
    });
    tentacleMat.depthWrite = false;

    const numTentacles = 4 + Math.floor(radius * 2);
    for (let i = 0; i < numTentacles; i++) {
      const angle = (i / numTentacles) * Math.PI * 2 + (radius % 0.3);
      const tentacleLength = radius * 0.65;
      const tGeo = new THREE.CylinderGeometry(0.02, 0.03, tentacleLength, 5, 2);
      const tentacle = new THREE.Mesh(tGeo, tentacleMat);
      tentacle.position.set(
        Math.cos(angle) * radius * 0.75,
        -tentacleLength / 2,
        Math.sin(angle) * radius * 0.75,
      );
      tentacle.renderOrder = 4;
      tentacle.userData = { baseAngle: angle, baseX: tentacle.position.x, baseZ: tentacle.position.z, length: tentacleLength };
      group.add(tentacle);
    }

    group.userData = { characterType: "jellyfish", dome, radius };
    return group;
  }

  createGiantJellyfishMesh(radius, isEmperor) {
    const group = new THREE.Group();

    // Dome
    const domeGeo = new THREE.SphereGeometry(radius, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const domeColor = isEmperor ? 0xffd700 : 0xb05cff;
    const domeMat = new THREE.MeshStandardMaterial({
      color: domeColor,
      roughness: 0.2,
      metalness: isEmperor ? 0.5 : 0.1,
      transparent: true,
      opacity: 0.82,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.renderOrder = 4;
    dome.material.depthWrite = false;
    dome.castShadow = true;
    group.add(dome);

    // Tentacles
    const tentacleColor = isEmperor ? 0xcc9900 : 0x8a3dc4;
    const tentacleMat = new THREE.MeshStandardMaterial({
      color: tentacleColor,
      roughness: 0.3,
      transparent: true,
      opacity: 0.65,
    });
    tentacleMat.depthWrite = false;

    const numTentacles = isEmperor ? 8 : 6;
    for (let i = 0; i < numTentacles; i++) {
      const angle = (i / numTentacles) * Math.PI * 2;
      const tentacleLength = radius * 0.5;
      const tGeo = new THREE.CylinderGeometry(0.04, 0.06, tentacleLength, 6, 2);
      const tentacle = new THREE.Mesh(tGeo, tentacleMat);
      tentacle.position.set(
        Math.cos(angle) * radius * 0.72,
        -tentacleLength / 2,
        Math.sin(angle) * radius * 0.72,
      );
      tentacle.renderOrder = 4;
      tentacle.userData = { baseAngle: angle, baseX: tentacle.position.x, baseZ: tentacle.position.z, length: tentacleLength };
      group.add(tentacle);
    }

    // Crown for emperor
    if (isEmperor) {
      const crownGroup = new THREE.Group();
      const crownMat = new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.15, metalness: 0.7, emissive: 0x332200, emissiveIntensity: 0.3 });

      const crownBaseGeo = new THREE.CylinderGeometry(radius * 0.5, radius * 0.55, 0.2, 10);
      const crownBase = new THREE.Mesh(crownBaseGeo, crownMat);
      crownBase.position.y = radius * 0.6;
      crownGroup.add(crownBase);

      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const spikeGeo = new THREE.ConeGeometry(0.12, 0.4, 6);
        const spike = new THREE.Mesh(spikeGeo, crownMat);
        spike.position.set(Math.cos(angle) * radius * 0.4, radius * 0.85, Math.sin(angle) * radius * 0.4);
        crownGroup.add(spike);
      }

      // Jewels
      const jewelColors = [0xe83030, 0x3070e8, 0xe83030, 0x3070e8, 0xe83030];
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const jewelGeo = new THREE.SphereGeometry(0.08, 6, 4);
        const jewelMat = new THREE.MeshStandardMaterial({ color: jewelColors[i], roughness: 0.1, metalness: 0.3, emissive: jewelColors[i], emissiveIntensity: 0.5 });
        const jewel = new THREE.Mesh(jewelGeo, jewelMat);
        jewel.position.set(Math.cos(angle) * radius * 0.42, radius * 0.7, Math.sin(angle) * radius * 0.42);
        crownGroup.add(jewel);
      }

      group.add(crownGroup);
      group.userData = { crownGroup };
    }

    // Glow ring
    const glowGeo = new THREE.TorusGeometry(radius * 0.85, 0.08, 8, 16);
    const glowColor = isEmperor ? 0xffdd44 : 0xcc88ff;
    const glowMat = new THREE.MeshStandardMaterial({
      color: glowColor,
      roughness: 0.1,
      emissive: glowColor,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.5,
    });
    const glowRing = new THREE.Mesh(glowGeo, glowMat);
    glowRing.position.y = -0.05;
    glowRing.renderOrder = 4;
    glowRing.material.depthWrite = false;
    group.add(glowRing);

    group.userData = { ...group.userData, characterType: "giantJelly", dome, radius, isEmperor, glowRing };
    return group;
  }

  createBulletMesh() {
    const group = new THREE.Group();

    const coreGeo = new THREE.SphereGeometry(0.1, 6, 4);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xffaa00,
      roughness: 0.1,
      emissive: 0xff6600,
      emissiveIntensity: 1.5,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);

    // Trail
    const trailGeo = new THREE.ConeGeometry(0.08, 0.3, 5, 3);
    const trailMat = new THREE.MeshStandardMaterial({
      color: 0xffcc44,
      roughness: 0.1,
      emissive: 0xff8800,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.7,
    });
    const trail = new THREE.Mesh(trailGeo, trailMat);
    trail.position.z = -0.18;
    trail.rotation.x = -Math.PI / 2;
    trail.material.depthWrite = false;
    group.add(trail);

    group.userData = { characterType: "bullet" };
    return group;
  }

  createTextSprite(text, options) {
    options = options || {};
    const fontSize = options.fontSize || 48;
    const color = options.color || "#ffffff";
    const strokeColor = options.strokeColor || "#12313f";
    const scale = options.scale || 3;

    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 " + fontSize + "px Microsoft YaHei, Arial";
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 6;
    ctx.strokeText(text, 128, 64);
    ctx.fillStyle = color;
    ctx.fillText(text, 128, 64);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    const spriteMat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(scale, scale * 0.5, 1);
    sprite.renderOrder = 10;
    return sprite;
  }

  // ===== RENDER =====
  render(state) {
    this._time = performance.now() * 0.001;

    if (!state) {
      this.cleanupAllSprites();
      this.animateSeaweed();
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // Update all entities
    this.updatePlayers(state.players);
    this.updateJellyfish(state.jellyfish);
    this.updateGiantJelly(state);
    this.updateBullets(state.bullets);
    this.updateRedLight(state);
    this.updateCamera(state);

    // Environment animation
    this.animateSeaweed();
    this.cleanupSprites();

    // Handle boss/giant glow pulsing
    this.updateGlowEffects(state);

    this.renderer.render(this.scene, this.camera);
  }

  // ===== PLAYER UPDATE =====
  updatePlayers(players) {
    const self = this;
    players.forEach(function (player) {
      let mesh = self.playerMeshes[player.id];
      if (!mesh) {
        if (player.id === "spongebob") {
          mesh = self.createSpongeBobMesh();
        } else if (player.id === "patrick") {
          mesh = self.createPatrickMesh();
        } else {
          // Generic fallback for other characters
          mesh = self.createSpongeBobMesh();
        }
        mesh.castShadow = true;
        self.scene.add(mesh);
        self.playerMeshes[player.id] = mesh;
      }

      const pos = gameToWorld(player.x, player.y);
      var fallOffset = (player.voidFall || 0) * 5; // sink into void
      mesh.position.set(pos.x, 0.04 - fallOffset, pos.z);

      // Hide own mesh in first-person character view
      if (self.characterView && player.controlledByHuman) {
        mesh.visible = false;
      } else {
        mesh.visible = true;
      }

      // Face movement direction (game vy→world +Z, toward seaweed/camera)
      if (Math.abs(player.vx) > 1 || Math.abs(player.vy) > 1) {
        mesh.rotation.y = Math.atan2(player.vx, player.vy);
      }

      // Invincibility flash
      const flashing = player.invincible > 0 && Math.floor(player.invincible * 12) % 2 === 0;
      mesh.traverse(function (child) {
        if (child.material && child.material.opacity !== undefined && child.userData.characterType !== "jellyfish") {
          child.material.transparent = true;
          child.material.opacity = flashing ? 0.35 : (child.material._origOpacity || 1);
          if (!flashing && child.material._origOpacity === undefined) {
            child.material._origOpacity = child.material.opacity;
          }
        }
      });

      // Catch animation flash
      if (player.caughtFlash > 0) {
        mesh.children.forEach(function (c) {
          if (c.material && c.material.emissiveIntensity !== undefined) {
            c.material.emissive = c.material.emissive || new THREE.Color(0xffffff);
            c.material.emissiveIntensity = player.caughtFlash * 2;
          }
        });
      }

      // Bonus flash - spawn text sprite
      if (player.bonusFlash > 0.6) {
        self.spawnScorePopup(player, 10);
      }

      // Seaweed protection display
      self.updateProtectionSprite(player, mesh);
    });
  }

  updateProtectionSprite(player, playerMesh) {
    const PROTECTION_KEY = player.id + "_protect";
    let sprite = this.protectionSprites[PROTECTION_KEY];

    if (!player.inSeaweed) {
      if (sprite) {
        this.scene.remove(sprite);
        if (sprite.material.map) sprite.material.map.dispose();
        sprite.material.dispose();
        delete this.protectionSprites[PROTECTION_KEY];
      }
      return;
    }

    const active = player.seaweedSafeTime > 0;
    const seconds = Math.ceil(Math.max(0, player.seaweedSafeTime));
    const label = "草 " + seconds;
    const color = active ? "#7fff7f" : "#ffcccc";
    const strokeColor = active ? "#176f45" : "#9c2e2a";

    if (!sprite) {
      sprite = this.createTextSprite(label, { color: color, strokeColor: strokeColor, scale: 2.8, fontSize: 44 });
      sprite.userData = { protectionLabel: "", protectionActive: active };
      this.scene.add(sprite);
      this.protectionSprites[PROTECTION_KEY] = sprite;
    }

    const pos = gameToWorld(player.x, player.y);
    sprite.position.set(pos.x, 3.2, pos.z);

    // Update texture only when label changes
    if (sprite.userData.protectionLabel !== label || sprite.userData.protectionActive !== active) {
      sprite.userData.protectionLabel = label;
      sprite.userData.protectionActive = active;

      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 96;
      const ctx = canvas.getContext("2d");
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "800 44px Microsoft YaHei, Arial";
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 6;
      ctx.strokeText(label, 128, 48);
      ctx.fillStyle = color;
      ctx.fillText(label, 128, 48);

      // Shield icon hint
      if (active) {
        ctx.font = "28px sans-serif";
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.fillText("🛡", 128, 78);
      }

      const oldMap = sprite.material.map;
      const texture = new THREE.CanvasTexture(canvas);
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      sprite.material.map = texture;
      sprite.material.needsUpdate = true;
      if (oldMap) oldMap.dispose();
    }
  }

  spawnScorePopup(player, points) {
    // Clean old popups for this player
    this.textSprites = this.textSprites.filter(function (s) {
      if (s.userData.playerId === player.id) {
        s.userData.life = 0;
        return false;
      }
      return true;
    });

    const pos = gameToWorld(player.x, player.y);
    const sprite = this.createTextSprite("+" + points, { color: "#ffffff", strokeColor: "#12313f", scale: 3.5 });
    sprite.position.set(pos.x, 3.5, pos.z);
    sprite.userData = { life: 1.2, playerId: player.id, vy: 2.5 };
    this.scene.add(sprite);
    this.textSprites.push(sprite);
  }

  cleanupSprites() {
    const dt = 0.016;
    for (let i = this.textSprites.length - 1; i >= 0; i--) {
      const sprite = this.textSprites[i];
      sprite.userData.life -= dt;
      sprite.position.y += sprite.userData.vy * dt;
      sprite.material.opacity = Math.max(0, sprite.userData.life / 1.2);
      if (sprite.userData.life <= 0) {
        this.scene.remove(sprite);
        if (sprite.material.map) sprite.material.map.dispose();
        sprite.material.dispose();
        this.textSprites.splice(i, 1);
      }
    }
  }

  cleanupAllSprites() {
    for (const key of Object.keys(this.protectionSprites)) {
      const sprite = this.protectionSprites[key];
      this.scene.remove(sprite);
      if (sprite.material.map) sprite.material.map.dispose();
      sprite.material.dispose();
    }
    this.protectionSprites = {};
    for (const sprite of this.textSprites) {
      this.scene.remove(sprite);
      if (sprite.material.map) sprite.material.map.dispose();
      sprite.material.dispose();
    }
    this.textSprites = [];
  }

  // ===== JELLYFISH UPDATE =====
  updateJellyfish(jellies) {
    // Sync mesh count
    while (this.jellyfishMeshes.length < jellies.length) {
      const mesh = this.createJellyfishMesh(0.9);
      this.scene.add(mesh);
      this.jellyfishMeshes.push(mesh);
    }
    while (this.jellyfishMeshes.length > jellies.length) {
      const mesh = this.jellyfishMeshes.pop();
      this.scene.remove(mesh);
      this.disposeGroup(mesh);
    }

    for (let i = 0; i < jellies.length; i++) {
      const jelly = jellies[i];
      const mesh = this.jellyfishMeshes[i];
      const pos = gameToWorld(jelly.x, jelly.y);

      // Jellyfish float above seafloor at varying heights
      const floatHeight = 1.5 + Math.sin(jelly.pulse) * 0.6 + (i * 0.7);
      mesh.position.set(pos.x, floatHeight, pos.z);

      // Bob animation
      mesh.children.forEach(function (child) {
        if (child.userData && child.userData.baseAngle !== undefined) {
          const sway = Math.sin(jelly.pulse * 1.3 + child.userData.baseAngle) * 0.15;
          child.position.x = child.userData.baseX + sway;
          child.position.z = child.userData.baseZ + sway * 0.5;
        }
      });
    }
  }

  // ===== GIANT JELLYFISH UPDATE =====
  updateGiantJelly(state) {
    const giant = state.giantJelly;
    if (giant) {
      let mesh = this.giantJellyMesh;
      const isEmperor = giant.maxHits === 100;
      if (!mesh || mesh.userData.isEmperor !== isEmperor) {
        if (mesh) {
          this.scene.remove(mesh);
          this.disposeGroup(mesh);
        }
        mesh = this.createGiantJellyfishMesh(giant.radius * SCALE, isEmperor);
        this.scene.add(mesh);
        this.giantJellyMesh = mesh;
      }

      const pos = gameToWorld(giant.x, giant.y);
      const floatHeight = 3 + Math.sin(giant.pulse) * 0.8;
      mesh.position.set(pos.x, floatHeight, pos.z);

      // Explosion flash
      if (giant.explodeFlash > 0) {
        const flashScale = 1 + (0.5 - giant.explodeFlash) * 8;
        mesh.scale.setScalar(flashScale);
        mesh.children.forEach(function (c) {
          if (c.material && c.material.emissiveIntensity !== undefined) {
            c.material.emissive = new THREE.Color(0xffff55);
            c.material.emissiveIntensity = giant.explodeFlash * 3;
          }
        });
      } else {
        mesh.scale.setScalar(1 + Math.sin(giant.pulse) * 0.05);
      }

      // Hit counter sprite
      if (!mesh.userData.hitSprite) {
        const hitSprite = this.createTextSprite(giant.hits + "/" + giant.maxHits, {
          color: isEmperor ? "#ffd700" : "#ffffff",
          strokeColor: "#12313f",
          scale: 3,
        });
        hitSprite.position.y = 2.2;
        mesh.add(hitSprite);
        mesh.userData.hitSprite = hitSprite;
      }
      // Update hit counter text
      if (mesh.userData.hitSprite && mesh.userData._lastHits !== giant.hits) {
        mesh.userData._lastHits = giant.hits;
        const oldSprite = mesh.userData.hitSprite;
        mesh.remove(oldSprite);
        if (oldSprite.material.map) oldSprite.material.map.dispose();
        oldSprite.material.dispose();
        const newSprite = this.createTextSprite(giant.hits + "/" + giant.maxHits, {
          color: isEmperor ? "#ffd700" : "#ffffff",
          strokeColor: "#12313f",
          scale: 3,
        });
        newSprite.position.y = 2.2;
        mesh.add(newSprite);
        mesh.userData.hitSprite = newSprite;
      }
    } else {
      if (this.giantJellyMesh) {
        this.scene.remove(this.giantJellyMesh);
        this.disposeGroup(this.giantJellyMesh);
        this.giantJellyMesh = null;
      }
    }

    // Boss jellies
    this.updateBossJellies(state.bossJellies);
  }

  updateBossJellies(bosses) {
    if (!bosses) return;
    // Sync mesh count
    while (this.bossJellyMeshes.length < bosses.length) {
      const boss = bosses[this.bossJellyMeshes.length];
      const mesh = this.createGiantJellyfishMesh(boss.radius * SCALE, false);
      mesh.userData.isBoss = true;
      this.scene.add(mesh);
      this.bossJellyMeshes.push(mesh);
    }
    while (this.bossJellyMeshes.length > bosses.length) {
      const mesh = this.bossJellyMeshes.pop();
      this.scene.remove(mesh);
      this.disposeGroup(mesh);
    }

    for (let i = 0; i < bosses.length; i++) {
      const boss = bosses[i];
      const mesh = this.bossJellyMeshes[i];
      const pos = gameToWorld(boss.x, boss.y);
      const floatHeight = 2.5 + Math.sin(boss.pulse + i) * 0.5;
      mesh.position.set(pos.x, floatHeight, pos.z);

      if (boss.explodeFlash > 0) {
        mesh.scale.setScalar(1 + (0.5 - boss.explodeFlash) * 6);
      } else {
        mesh.scale.setScalar(1 + Math.sin(boss.pulse) * 0.04);
      }

      // Hit counter
      if (!mesh.userData.hitSprite) {
        const hitSprite = this.createTextSprite(boss.hits + "/" + boss.maxHits, {
          color: "#ffffff",
          strokeColor: "#12313f",
          scale: 2.5,
        });
        hitSprite.position.y = boss.radius * SCALE * 0.9;
        mesh.add(hitSprite);
        mesh.userData.hitSprite = hitSprite;
      }
    }
  }

  // ===== BULLETS UPDATE =====
  updateBullets(bullets) {
    const count = bullets ? bullets.length : 0;
    for (let i = 0; i < this.bulletPool.length; i++) {
      if (i < count) {
        const bullet = bullets[i];
        const mesh = this.bulletPool[i];
        mesh.visible = true;
        const pos = gameToWorld(bullet.x, bullet.y);
        mesh.position.set(pos.x, 1.8, pos.z);
        // Point in movement direction
        const angle = Math.atan2(bullet.vy, bullet.vx);
        mesh.rotation.z = -angle + Math.PI / 2;
        mesh.rotation.y = 0;
      } else {
        this.bulletPool[i].visible = false;
      }
    }
  }

  // ===== RED LIGHT MODE =====
  updateRedLight(state) {
    if (state.gameMode !== "redlight") {
      if (this.redLightSignal) {
        this.redLightSignal.visible = false;
      }
      if (this.planktonMesh) {
        this.planktonMesh.visible = false;
      }
      return;
    }

    const rl = state.rl;
    if (!rl) return;

    // Signal light
    if (!this.redLightSignal) {
      const signalGeo = new THREE.SphereGeometry(0.6, 16, 12);
      const signalMat = new THREE.MeshStandardMaterial({
        roughness: 0.1,
        emissive: 0xff0000,
        emissiveIntensity: 2,
      });
      this.redLightSignal = new THREE.Mesh(signalGeo, signalMat);
      this.redLightSignal.position.set(0, 10, 0);
      this.redLightSignal.renderOrder = 8;
      this.redLightSignal.material.depthWrite = false;
      this.scene.add(this.redLightSignal);
    }

    this.redLightSignal.visible = true;
    const signalColor = rl.phase === "green" ? 0x4caf50 : rl.phase === "turning" ? 0xff9800 : 0xf44336;
    this.redLightSignal.material.color.set(signalColor);
    this.redLightSignal.material.emissive.set(signalColor);
    this.redLightSignal.material.emissiveIntensity = 2 + Math.sin(this._time * 4) * 0.5;

    // Plankton mesh
    if (!this.planktonMesh) {
      this.planktonMesh = this.createPlanktonMesh();
      this.scene.add(this.planktonMesh);
    }

    this.planktonMesh.visible = true;
    const plPos = gameToWorld(rl.plankton.x, rl.plankton.y);
    this.planktonMesh.position.set(plPos.x, 0.8, plPos.z);
  }

  createPlanktonMesh() {
    const group = new THREE.Group();

    // Body
    const bodyGeo = new THREE.SphereGeometry(0.35, 10, 8);
    bodyGeo.scale(1, 1.3, 0.7);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x4caf50, roughness: 0.3 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0;
    body.castShadow = true;
    group.add(body);

    // Antennae
    for (let s = -1; s <= 1; s += 2) {
      const antGeo = new THREE.CylinderGeometry(0.015, 0.02, 0.55, 5);
      const ant = new THREE.Mesh(antGeo, bodyMat);
      ant.position.set(s * 0.12, 0.35, 0);
      ant.rotation.z = s * 0.3;
      group.add(ant);

      // Antenna ball
      const ballGeo = new THREE.SphereGeometry(0.05, 5, 4);
      const ball = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.2, emissive: 0x330000, emissiveIntensity: 0.4 }));
      ball.position.set(s * 0.22, 0.6, 0);
      group.add(ball);
    }

    // Eye
    const eyeGeo = new THREE.SphereGeometry(0.14, 8, 6);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05 });
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(0, 0.08, 0.2);
    group.add(eye);

    // Pupil
    const pupilGeo = new THREE.SphereGeometry(0.07, 6, 4);
    const pupil = new THREE.Mesh(pupilGeo, new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.05, emissive: 0x330000, emissiveIntensity: 0.5 }));
    pupil.position.set(0, 0.07, 0.32);
    group.add(pupil);

    // Eyebrow
    const browGeo = new THREE.BoxGeometry(0.18, 0.03, 0.03);
    const brow = new THREE.Mesh(browGeo, new THREE.MeshStandardMaterial({ color: 0x1b5e20, roughness: 0.3 }));
    brow.position.set(0, 0.2, 0.24);
    brow.rotation.z = -0.15;
    group.add(brow);

    // Arms
    for (let s = -1; s <= 1; s += 2) {
      const armGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.3, 5);
      const arm = new THREE.Mesh(armGeo, bodyMat);
      arm.position.set(s * 0.3, 0.05, 0);
      arm.rotation.z = s * 0.7;
      group.add(arm);
    }

    group.castShadow = true;
    group.userData = { characterType: "plankton" };
    return group;
  }

  // ===== GLOW EFFECTS =====
  updateGlowEffects(state) {
    const giant = state.giantJelly;
    const mesh = this.giantJellyMesh;
    if (giant && mesh && mesh.userData.glowRing) {
      const intensity = 0.4 + Math.sin(this._time * 3) * 0.2;
      mesh.userData.glowRing.material.emissiveIntensity = intensity;
    }

    for (const bm of this.bossJellyMeshes) {
      if (bm.userData.glowRing) {
        bm.userData.glowRing.material.emissiveIntensity = 0.3 + Math.sin(this._time * 3) * 0.15;
      }
    }
  }

  // ===== SEAWEED ANIMATION =====
  animateSeaweed() {
    if (!this.seaweedData) return;
    const t = this._time;
    for (const sd of this.seaweedData) {
      if (sd.isLeaf) {
        // Leaf blades sway gently
        const leafSway = Math.sin(t * 1.1 + sd.baseX * 0.4) * 0.3;
        sd.mesh.rotation.z = sd.baseRotation + leafSway;
        sd.mesh.rotation.x = Math.cos(t * 0.9 + sd.baseX * 0.35) * 0.15;
        continue;
      }

      const geo = sd.mesh.geometry;
      if (!geo || !geo.attributes || !geo.attributes.position) continue;
      const positions = geo.attributes.position;
      const height = sd.height;

      // Displace each vertex horizontally based on its height for organic bending
      for (let i = 0; i < positions.count; i++) {
        const y = positions.getY(i);
        const ty = (y + height / 2) / height; // 0 at base, 1 at tip
        // Multi-layered wave: slow deep sway + faster ripple
        const wave1 = Math.sin(t * 1.2 + sd.baseX * 0.55 + ty * 1.8) * 0.5;
        const wave2 = Math.cos(t * 2.1 + sd.baseX * 0.7 + ty * 3.2) * 0.15;
        const wave3 = Math.sin(t * 0.7 + sd.seed + ty * 1.1) * 0.2;
        const sway = (wave1 + wave2 + wave3) * ty * ty; // quadratic falloff toward base
        positions.setX(i, sway);
        // Subtle Z-axis sway too
        positions.setZ(i, wave1 * 0.25 * ty);
      }
      positions.needsUpdate = true;
      geo.computeVertexNormals();
    }
  }

  // ===== CAMERA =====
  updateCamera(state) {
    const dt = 0.016;

    // Tick down focus timer
    if (this.focusTimer > 0) {
      this.focusTimer -= dt;
      if (this.focusTimer <= 0) {
        this.focusPlayerId = null;
        this.focusTimer = 0;
      }
    }

    // Use focus player if active, otherwise default to human player
    var camFollow;
    if (this.focusPlayerId) {
      var fid = this.focusPlayerId;
      camFollow = state.players.find(function (p) { return p.id === fid; });
      if (!camFollow) {
        this.focusPlayerId = null;
        camFollow = state.players.find(function (p) { return p.controlledByHuman; }) || state.players[0];
      }
    } else {
      camFollow = state.players.find(function (p) { return p.controlledByHuman; }) || state.players[0];
    }
    const target = camFollow;
    const pos = gameToWorld(target.x, target.y);

    // Character view: first-person from selected character's eyes
    if (this.characterView) {
      var fallY = (target.voidFall || 0) * 5;
      var eyeY = 0.62 - fallY; // SpongeBob/Patrick eye height, sinks with void fall
      var lookDist = 20;

      // Facing direction from velocity, default toward -Z (into field)
      var speed = Math.sqrt(target.vx * target.vx + target.vy * target.vy);
      var faceX = 0;
      var faceZ = -1; // default: look into the field
      if (speed > 5) {
        faceX = target.vx / speed;
        faceZ = target.vy / speed;
      }

      // Camera at character's eye position
      var eyePos = new THREE.Vector3(pos.x, eyeY, pos.z);

      // Look target: eye position + facing direction
      var lookTarget = new THREE.Vector3(
        eyePos.x + faceX * lookDist,
        eyeY + 0.1,
        eyePos.z + faceZ * lookDist,
      );

      // Camera shake from eye position
      if (this.camShake > 0) {
        eyePos.x += (Math.random() - 0.5) * this.camShake;
        eyePos.y += (Math.random() - 0.5) * this.camShake;
        eyePos.z += (Math.random() - 0.5) * this.camShake;
        this.camShake = Math.max(0, this.camShake - dt * 2);
      }

      this.camPos.lerp(eyePos, 1 - Math.pow(0.001, dt));
      this.camTarget.lerp(lookTarget, 1 - Math.pow(0.001, dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
      return;
    }

    // Standard isometric overview
    let distance = 28;
    let elevation = 22;
    if (state.bossActive) {
      distance = 32;
      elevation = 26;
    }
    if (state.gameMode === "redlight") {
      distance = 30;
      elevation = 24;
    }

    this.camTarget.lerp(new THREE.Vector3(pos.x, 1.0, pos.z), 1 - Math.pow(0.005, dt));
    const camZ = Math.max(this.camTarget.z + distance * 0.75, 20);
    const desiredPos = new THREE.Vector3(
      this.camTarget.x + 6,
      elevation,
      camZ,
    );

    // Camera shake
    if (this.camShake > 0) {
      desiredPos.x += (Math.random() - 0.5) * this.camShake;
      desiredPos.y += (Math.random() - 0.5) * this.camShake;
      this.camShake = Math.max(0, this.camShake - dt * 2);
    }

    this.camPos.lerp(desiredPos, 1 - Math.pow(0.005, dt));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }

  shake(intensity) {
    this.camShake = Math.max(this.camShake, intensity || 0.5);
  }

  // Convert screen mouse coords to game coords (raycast against seafloor plane)
  screenToGame(clientX, clientY) {
    var rect = this.canvas.getBoundingClientRect();
    var mouse = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    var raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, this.camera);
    // Intersect with horizontal plane at Y=0
    var plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    var target = new THREE.Vector3();
    raycaster.ray.intersectPlane(plane, target);
    if (target) {
      return worldToGame(target.x, target.z);
    }
    return null;
  }

  // Temporarily focus camera on a specific player
  focusOnPlayer(playerId, duration) {
    this.focusPlayerId = playerId;
    this.focusTimer = duration || 3;
  }

  // ===== HELPERS =====
  disposeGroup(group) {
    group.traverse(function (child) {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (child.material.map) child.material.map.dispose();
        child.material.dispose();
      }
    });
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight || w * (9 / 16);
    this.camera.aspect = w / Math.max(h, 1);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  dispose() {
    window.removeEventListener("resize", this._onResize);
    this.renderer.dispose();
    this.scene.traverse(function (child) {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (child.material.map) child.material.map.dispose();
        child.material.dispose();
      }
    });
  }
}

window.ThreeRenderer = ThreeRenderer;
