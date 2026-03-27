/**
 * Code DNA Renderer
 * Three.js-based 3D DNA visualization
 * Optimized for performance with geometry/material caching
 */

class DNARenderer {
  constructor(container) {
    this.container = container;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.dnaGroup = null;
    this.strands = [];
    this.animationId = null;
    this.healthStatus = 'healthy';
    this.emotionModifiers = {};
    this.time = 0;
    
    // Geometry and material caches to avoid recreation
    this.geometryCache = new Map();
    this.materialCache = new Map();
    
    this.init();
    this.animate();
  }

  getGeometry(type, params) {
    const key = `${type}:${JSON.stringify(params)}`;
    if (!this.geometryCache.has(key)) {
      switch (type) {
        case 'sphere':
          this.geometryCache.set(key, new THREE.SphereGeometry(params.radius, params.widthSeg, params.heightSeg));
          break;
        case 'cylinder':
          this.geometryCache.set(key, new THREE.CylinderGeometry(params.top, params.bottom, params.height, params.radialSeg));
          break;
        case 'octahedron':
          this.geometryCache.set(key, new THREE.OctahedronGeometry(params.radius));
          break;
        case 'cone':
          this.geometryCache.set(key, new THREE.ConeGeometry(params.radius, params.height, params.radialSeg));
          break;
        case 'dodecahedron':
          this.geometryCache.set(key, new THREE.DodecahedronGeometry(params.radius));
          break;
        case 'icosahedron':
          this.geometryCache.set(key, new THREE.IcosahedronGeometry(params.radius));
          break;
      }
    }
    return this.geometryCache.get(key);
  }

  getMaterial(type, color, props = {}) {
    const key = `${type}:${color}:${JSON.stringify(props)}`;
    if (!this.materialCache.has(key)) {
      let material;
      switch (type) {
        case 'phong':
          material = new THREE.MeshPhongMaterial({
            color,
            emissive: props.emissive || color,
            emissiveIntensity: props.emissiveIntensity || 0.3,
            shininess: props.shininess || 100,
            transparent: props.transparent || false,
            opacity: props.opacity || 1
          });
          break;
        case 'basic':
          material = new THREE.MeshBasicMaterial({
            color,
            transparent: props.transparent || false,
            opacity: props.opacity || 1
          });
          break;
      }
      this.materialCache.set(key, material);
    } else {
      // Reuse existing material but clone if we need to modify it
      material = this.materialCache.get(key).clone();
    }
    return material;
  }

  init() {
    // Scene setup
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0a0f);
    this.scene.fog = new THREE.FogExp2(0x0a0a0f, 0.02);

    // Camera setup
    this.camera = new THREE.PerspectiveCamera(
      75,
      this.container.clientWidth / this.container.clientHeight,
      0.1,
      1000
    );
    this.camera.position.set(0, 0, 30);

    // Renderer setup
    this.renderer = new THREE.WebGLRenderer({ 
      antialias: true,
      alpha: true
    });
    this.renderer.setSize(
      this.container.clientWidth,
      this.container.clientHeight
    );
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.container.appendChild(this.renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    this.scene.add(ambientLight);

    const pointLight1 = new THREE.PointLight(0x4A90D9, 1, 100);
    pointLight1.position.set(10, 10, 10);
    this.scene.add(pointLight1);

    const pointLight2 = new THREE.PointLight(0x7CB342, 1, 100);
    pointLight2.position.set(-10, -10, 10);
    this.scene.add(pointLight2);

    // DNA group
    this.dnaGroup = new THREE.Group();
    this.scene.add(this.dnaGroup);

    // Handle resize
    window.addEventListener('resize', () => this.onResize());

    // Mouse interaction
    this.mouseX = 0;
    this.mouseY = 0;
    this.targetRotationX = 0;
    this.targetRotationY = 0;

    this.container.addEventListener('mousemove', (e) => {
      this.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
    });

    // Scroll for time travel
    this.container.addEventListener('wheel', (e) => {
      e.preventDefault();
      // Time travel handled by parent
    }, { passive: false });
  }

  createBasePair(x, y, z, type, color, healthStatus) {
    const group = new THREE.Group();
    
    // Adjust color based on health
    let finalColor = color;
    if (healthStatus === 'critical') {
      finalColor = '#FF5252';
    } else if (healthStatus === 'warning') {
      finalColor = '#FFC107';
    }

    // Create spheres for base pairs using cached geometry/material
    const sphereGeometry = this.getGeometry('sphere', { radius: 0.8, widthSeg: 16, heightSeg: 16 });
    const sphereMaterial = this.getMaterial('phong', finalColor, { emissiveIntensity: 0.3, shininess: 100 });

    const sphere1 = new THREE.Mesh(sphereGeometry, sphereMaterial);
    sphere1.position.set(-2, 0, 0);
    
    const sphere2 = new THREE.Mesh(sphereGeometry, sphereMaterial.clone());
    sphere2.position.set(2, 0, 0);

    // Create connector (helix backbone) using cached geometry
    const connectorGeometry = this.getGeometry('cylinder', { top: 0.2, bottom: 0.2, height: 4, radialSeg: 8 });
    const connectorMaterial = this.getMaterial('phong', 0xffffff, { transparent: true, opacity: 0.3 });
    const connector = new THREE.Mesh(connectorGeometry, connectorMaterial);
    connector.rotation.z = Math.PI / 2;

    // Add type label (small geometry representing type)
    const typeGeometry = this.getGeometry('octahedron', { radius: 0.5 });
    const typeMaterial = this.getMaterial('phong', color, { emissiveIntensity: 0.5 });
    const typeMesh = new THREE.Mesh(typeGeometry, typeMaterial);
    typeMesh.position.set(0, 0, 0);

    group.add(sphere1, sphere2, connector, typeMesh);
    group.position.set(x, y, z);

    return group;
  }

  renderDNA(strands, health, sentiment) {
    // Clear existing DNA
    while(this.dnaGroup.children.length > 0) {
      this.dnaGroup.remove(this.dnaGroup.children[0]);
    }
    this.strands = [];

    if (strands.length === 0) return;

    const strandHeight = 0.8;
    const totalHeight = strands.length * strandHeight;
    const startY = -totalHeight / 2;

    // Create double helix
    strands.forEach((strand, index) => {
      const angle = (index / strands.length) * Math.PI * 8; // 4 full rotations
      const radius = 3 + Math.sin(this.time * 0.001 + index * 0.1) * 0.3;
      
      const x1 = Math.cos(angle) * radius;
      const z1 = Math.sin(angle) * radius;
      const x2 = Math.cos(angle + Math.PI) * radius;
      const z2 = Math.sin(angle + Math.PI) * radius;
      
      const y = startY + index * strandHeight;

      // Apply depth-based twist
      const twistAmount = strand.depth * 0.1;
      
      // Create base pair
      const basePair = this.createBasePair(
        0, y, 0,
        strand.type,
        strand.color,
        health.status
      );
      
      basePair.rotation.y = angle + twistAmount;
      basePair.scale.set(
        1 + Math.sin(this.time * 0.002 + index) * 0.1,
        1,
        1 + Math.cos(this.time * 0.002 + index) * 0.1
      );

      // Add glow effect for healthy code
      if (health.status === 'healthy') {
        const glowGeometry = this.getGeometry('sphere', { radius: 1.2, widthSeg: 16, heightSeg: 16 });
        const glowMaterial = this.getMaterial('basic', strand.color, { transparent: true, opacity: 0.1 });
        const glow = new THREE.Mesh(glowGeometry, glowMaterial);
        basePair.add(glow);
      }

      // Add spikes for angry emotions
      if (sentiment && sentiment.spikes) {
        sentiment.spikes.forEach(spike => {
          if (Math.abs(spike.position - index) < 2) {
            const spikeGeometry = this.getGeometry('cone', { radius: 0.3, height: spike.height * 2, radialSeg: 8 });
            const spikeMaterial = this.getMaterial('phong', 0xFF0000, { emissive: 0xFF0000, emissiveIntensity: 0.8 });
            const spike = new THREE.Mesh(spikeGeometry, spikeMaterial);
            spike.position.set(0, 0, 2.5);
            spike.rotation.x = Math.PI / 2;
            basePair.add(spike);
          }
        });
      }

      // Add lesions for frustrated code
      if (sentiment && sentiment.lesions) {
        sentiment.lesions.forEach(lesion => {
          if (Math.abs(lesion.position - index) < 1) {
            const lesionGeometry = this.getGeometry('dodecahedron', { radius: 0.4 });
            const lesionMaterial = this.getMaterial('phong', 0x8B0000, { emissive: 0x8B0000, emissiveIntensity: 0.6 });
            const lesion = new THREE.Mesh(lesionGeometry, lesionMaterial);
            lesion.position.set(
              (Math.random() - 0.5) * 3,
              0,
              (Math.random() - 0.5) * 3
            );
            basePair.add(lesion);
          }
        });
      }

      // Golden ratio perfection
      if (sentiment && sentiment.goldenRatio) {
        const goldenGeometry = this.getGeometry('icosahedron', { radius: 0.6 });
        const goldenMaterial = this.getMaterial('phong', 0xFFD700, { emissiveIntensity: 0.4, shininess: 150 });
        const golden = new THREE.Mesh(goldenGeometry, goldenMaterial);
        golden.position.set(0, 0, 0);
        basePair.add(golden);
      }

      // Glitch effect for critical health
      if (health.status === 'critical') {
        if (Math.random() > 0.7) {
          basePair.position.x += (Math.random() - 0.5) * 2;
          basePair.position.z += (Math.random() - 0.5) * 2;
        }
      }

      this.dnaGroup.add(basePair);
      this.strands.push(basePair);
    });

    // Update health status
    this.healthStatus = health.status;
  }

  updateHealthVisuals(health) {
    const healthFill = document.getElementById('health-fill');
    const healthText = document.getElementById('health-text');
    const complexityText = document.getElementById('complexity-text');

    if (!healthFill || !healthText) return;

    healthFill.style.width = `${health.score}%`;
    healthText.textContent = `Health: ${health.score}%`;

    // Update gradient based on health
    if (health.status === 'critical') {
      healthFill.style.background = 'linear-gradient(90deg, #FF5252, #FF1744)';
    } else if (health.status === 'warning') {
      healthFill.style.background = 'linear-gradient(90deg, #FFC107, #FF9800)';
    } else {
      healthFill.style.background = 'linear-gradient(90deg, #4A90D9, #7CB342)';
    }

    // Complexity indicator
    let complexityLabel = 'Low';
    if (health.avgComplexity > 5) complexityLabel = 'Medium';
    if (health.avgComplexity > 8) complexityLabel = 'High';
    complexityText.textContent = `Complexity: ${complexityLabel}`;
  }

  updateEmotions(sentiment) {
    const emotionIndicator = document.getElementById('emotion-indicator');
    if (!emotionIndicator) return;

    emotionIndicator.classList.remove('hidden');

    const emotions = sentiment.overall;
    
    ['anger', 'frustration', 'confidence', 'joy'].forEach(emotion => {
      const bar = document.getElementById(`emotion-${emotion}`);
      if (bar) {
        bar.style.width = `${emotions[emotion] * 100}%`;
      }
    });

    // Update dominant emotion stat
    const statEmotion = document.getElementById('stat-emotion');
    if (statEmotion) {
      statEmotion.textContent = sentiment.dominantEmotion || 'Neutral';
    }
  }

  onResize() {
    if (!this.camera || !this.renderer) return;

    this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(
      this.container.clientWidth,
      this.container.clientHeight
    );
  }

  animate() {
    this.animationId = requestAnimationFrame(() => this.animate());

    this.time += 16; // ~60fps

    // Smooth rotation based on mouse
    this.targetRotationX = this.mouseY * 0.5;
    this.targetRotationY = this.mouseX * 0.5;

    this.dnaGroup.rotation.x += (this.targetRotationX - this.dnaGroup.rotation.x) * 0.05;
    this.dnaGroup.rotation.y += (this.targetRotationY - this.dnaGroup.rotation.y) * 0.05;

    // Continuous slow rotation
    this.dnaGroup.rotation.y += 0.002;

    // Animate individual strands
    this.strands.forEach((strand, index) => {
      // Pulse effect based on health
      const pulseSpeed = this.healthStatus === 'critical' ? 0.02 : 
                         this.healthStatus === 'warning' ? 0.01 : 0.005;
      
      strand.scale.set(
        1 + Math.sin(this.time * pulseSpeed + index * 0.2) * 0.1,
        1 + Math.cos(this.time * pulseSpeed + index * 0.2) * 0.1,
        1
      );

      // Glitch animation for critical
      if (this.healthStatus === 'critical') {
        if (Math.random() > 0.9) {
          strand.position.y += (Math.random() - 0.5) * 0.5;
        }
      }
    });

    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    
    // Dispose of cached geometries and materials
    this.geometryCache.forEach(geometry => geometry.dispose());
    this.materialCache.forEach(material => material.dispose());
    this.geometryCache.clear();
    this.materialCache.clear();
    
    if (this.renderer) {
      this.renderer.dispose();
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

// Export for use in main renderer
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DNARenderer;
}
