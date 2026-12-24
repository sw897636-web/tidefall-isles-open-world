// A small hand-written WebGL renderer: flat-shaded low-poly meshes with baked
// sunlight, distance fog, a gradient sky with sun glow, animated translucent
// water, additive light beams and drifting spark particles. No library, so the
// whole game loads from its own files with zero network requests.

const MESH_VERTEX = `
attribute vec3 aPos;
attribute vec3 aColour;
uniform mat4 uMvp;
uniform mat4 uModel;
varying vec3 vColour;
varying float vDepth;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  gl_Position = uMvp * vec4(aPos, 1.0);
  vColour = aColour;
  vDepth = gl_Position.w;
}`;

const MESH_FRAGMENT = `
precision mediump float;
varying vec3 vColour;
varying float vDepth;
uniform vec3 uFogColour;
uniform float uFogNear;
uniform float uFogFar;
uniform float uAlpha;
uniform vec3 uTint;
void main() {
  float fog = smoothstep(uFogNear, uFogFar, vDepth);
  vec3 colour = mix(vColour * uTint, uFogColour, fog);
  gl_FragColor = vec4(colour, uAlpha);
}`;

const SKY_VERTEX = `
attribute vec2 aCorner;
varying vec2 vUv;
void main() {
  vUv = aCorner * 0.5 + 0.5;
  gl_Position = vec4(aCorner, 0.999, 1.0);
}`;

const SKY_FRAGMENT = `
precision mediump float;
varying vec2 vUv;
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec2 uSunScreen;
uniform vec3 uSunColour;
uniform float uStars;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 colour = mix(uHorizon, uTop, pow(max(vUv.y, 0.0), 0.72));
  float sunDist = distance(vUv * vec2(1.7, 1.0), uSunScreen * vec2(1.7, 1.0));
  colour += uSunColour * (pow(max(0.0, 1.0 - sunDist), 18.0) * 0.85
    + smoothstep(0.045, 0.038, sunDist) * 1.4);
  vec2 cell = floor(vUv * vec2(220.0, 130.0));
  float star = step(0.997, hash(cell)) * uStars * smoothstep(0.35, 0.8, vUv.y);
  colour += vec3(star);
  gl_FragColor = vec4(colour, 1.0);
}`;

const WATER_VERTEX = `
attribute vec3 aPos;
uniform mat4 uMvp;
uniform float uTime;
varying vec3 vWorld;
varying float vDepth;
void main() {
  vec3 pos = aPos;
  pos.y += sin(pos.x * 0.055 + uTime * 1.15) * 0.22 + cos(pos.z * 0.045 + uTime * 0.9) * 0.22;
  vWorld = pos;
  gl_Position = uMvp * vec4(pos, 1.0);
  vDepth = gl_Position.w;
}`;

const WATER_FRAGMENT = `
precision mediump float;
varying vec3 vWorld;
varying float vDepth;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFogColour;
uniform float uTime;
uniform float uAlpha;
void main() {
  float ripple = sin(vWorld.x * 0.32 + uTime * 1.6) * sin(vWorld.z * 0.27 - uTime * 1.25);
  float sparkle = smoothstep(0.86, 0.99, ripple) * 0.35;
  vec3 colour = mix(uDeep, uShallow, 0.5 + 0.5 * sin(vWorld.x * 0.012 + vWorld.z * 0.017));
  colour += sparkle;
  float fog = smoothstep(240.0, 980.0, vDepth);
  gl_FragColor = vec4(mix(colour, uFogColour, fog), uAlpha);
}`;

const POINTS_VERTEX = `
attribute vec3 aPos;
attribute float aSize;
uniform mat4 uMvp;
uniform float uPixelRatio;
void main() {
  gl_Position = uMvp * vec4(aPos, 1.0);
  gl_PointSize = aSize * uPixelRatio * 160.0 / max(gl_Position.w, 1.0);
}`;

const POINTS_FRAGMENT = `
precision mediump float;
uniform vec3 uColour;
uniform float uAlpha;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float falloff = smoothstep(0.5, 0.05, length(d));
  gl_FragColor = vec4(uColour, uAlpha * falloff);
}`;

function compileProgram(gl, vertexSource, fragmentSource) {
  const make = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, make(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, make(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
}

export function createRenderer(canvas) {
  const gl = canvas.getContext("webgl", { antialias: true, alpha: false });
  if (!gl) throw new Error("WebGL is not available in this browser");
  const mesh = compileProgram(gl, MESH_VERTEX, MESH_FRAGMENT);
  const sky = compileProgram(gl, SKY_VERTEX, SKY_FRAGMENT);
  const water = compileProgram(gl, WATER_VERTEX, WATER_FRAGMENT);
  const points = compileProgram(gl, POINTS_VERTEX, POINTS_FRAGMENT);
  const skyBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  return { gl, mesh, sky, water, points, skyBuffer, canvas };
}

export function resizeRenderer(renderer) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.floor(window.innerWidth * ratio);
  const height = Math.floor(window.innerHeight * ratio);
  if (renderer.canvas.width !== width || renderer.canvas.height !== height) {
    renderer.canvas.width = width;
    renderer.canvas.height = height;
  }
  renderer.gl.viewport(0, 0, width, height);
  return width / height;
}

// Builds one flat-shaded mesh triangle by triangle. Sunlight is baked into the
// vertex colours from each face normal, which keeps the shader tiny and the
// low-poly facets crisp.
export class MeshBuilder {
  constructor(sunDirection = [-0.45, 0.8, -0.35]) {
    this.positions = [];
    this.colours = [];
    const len = Math.hypot(...sunDirection);
    this.sun = sunDirection.map((v) => v / len);
  }

  triangle(a, b, c, colour, shadeBoost = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const light = 0.52 + 0.58 * Math.max(0, nx * this.sun[0] + ny * this.sun[1] + nz * this.sun[2]);
    const warm = 1 + 0.05 * Math.max(0, ny);
    for (const p of [a, b, c]) {
      this.positions.push(p[0], p[1], p[2]);
      this.colours.push(
        Math.min(1, colour[0] * light * warm * shadeBoost),
        Math.min(1, colour[1] * light * shadeBoost),
        Math.min(1, colour[2] * light * shadeBoost),
      );
    }
  }

  quad(a, b, c, d, colour, shadeBoost = 1) {
    this.triangle(a, b, c, colour, shadeBoost);
    this.triangle(a, c, d, colour, shadeBoost);
  }

  // A vertex-coloured triangle whose corners already carry their own colours,
  // used for the terrain so sand fades into meadow instead of stepping.
  colouredTriangle(a, b, c) {
    const ux = b.p[0] - a.p[0], uy = b.p[1] - a.p[1], uz = b.p[2] - a.p[2];
    const vx = c.p[0] - a.p[0], vy = c.p[1] - a.p[1], vz = c.p[2] - a.p[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const light = 0.55 + 0.55 * Math.max(0, nx * this.sun[0] + ny * this.sun[1] + nz * this.sun[2]);
    for (const v of [a, b, c]) {
      this.positions.push(v.p[0], v.p[1], v.p[2]);
      this.colours.push(v.c[0] * light, v.c[1] * light, v.c[2] * light);
    }
  }

  box(cx, cy, cz, sx, sy, sz, colour, spin = 0) {
    const cos = Math.cos(spin);
    const sin = Math.sin(spin);
    const corner = (x, y, z) => [cx + x * cos - z * sin, cy + y, cz + x * sin + z * cos];
    const x = sx / 2, y = sy / 2, z = sz / 2;
    const p = [
      corner(-x, -y, -z), corner(x, -y, -z), corner(x, y, -z), corner(-x, y, -z),
      corner(-x, -y, z), corner(x, -y, z), corner(x, y, z), corner(-x, y, z),
    ];
    this.quad(p[4], p[5], p[6], p[7], colour);
    this.quad(p[1], p[0], p[3], p[2], colour);
    this.quad(p[5], p[1], p[2], p[6], colour);
    this.quad(p[0], p[4], p[7], p[3], colour);
    this.quad(p[7], p[6], p[2], p[3], colour);
    this.quad(p[0], p[1], p[5], p[4], colour);
  }

  cone(cx, cy, cz, radius, height, colour, sides = 8, leanX = 0) {
    const apex = [cx + leanX, cy + height, cz];
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      this.triangle(
        [cx + Math.cos(a0) * radius, cy, cz + Math.sin(a0) * radius],
        [cx + Math.cos(a1) * radius, cy, cz + Math.sin(a1) * radius],
        apex, colour,
      );
    }
  }

  cylinder(cx, cy, cz, radiusBottom, radiusTop, height, colour, sides = 10, capTop = true) {
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const b0 = [cx + Math.cos(a0) * radiusBottom, cy, cz + Math.sin(a0) * radiusBottom];
      const b1 = [cx + Math.cos(a1) * radiusBottom, cy, cz + Math.sin(a1) * radiusBottom];
      const t0 = [cx + Math.cos(a0) * radiusTop, cy + height, cz + Math.sin(a0) * radiusTop];
      const t1 = [cx + Math.cos(a1) * radiusTop, cy + height, cz + Math.sin(a1) * radiusTop];
      this.quad(b0, b1, t1, t0, colour);
      if (capTop) this.triangle(t0, t1, [cx, cy + height, cz], colour);
    }
  }

  octahedron(cx, cy, cz, radius, colour, spin = 0) {
    const ring = [];
    for (let i = 0; i < 4; i++) {
      const a = spin + (i / 4) * Math.PI * 2;
      ring.push([cx + Math.cos(a) * radius, cy, cz + Math.sin(a) * radius]);
    }
    const top = [cx, cy + radius * 1.7, cz];
    const bottom = [cx, cy - radius * 1.7, cz];
    for (let i = 0; i < 4; i++) {
      this.triangle(ring[i], ring[(i + 1) % 4], top, colour, 1.25);
      this.triangle(ring[(i + 1) % 4], ring[i], bottom, colour, 0.9);
    }
  }

  upload(gl) {
    const buffer = gl.createBuffer();
    const interleaved = new Float32Array(this.positions.length * 2);
    for (let i = 0, v = 0; i < this.positions.length; i += 3, v += 6) {
      interleaved[v] = this.positions[i];
      interleaved[v + 1] = this.positions[i + 1];
      interleaved[v + 2] = this.positions[i + 2];
      interleaved[v + 3] = this.colours[i];
      interleaved[v + 4] = this.colours[i + 1];
      interleaved[v + 5] = this.colours[i + 2];
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, interleaved, gl.STATIC_DRAW);
    return { buffer, count: this.positions.length / 3 };
  }
}

export function drawMesh(renderer, mesh, mvp, model, options = {}) {
  const { gl, mesh: shader } = renderer;
  gl.useProgram(shader.program);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
  const posLoc = gl.getAttribLocation(shader.program, "aPos");
  const colLoc = gl.getAttribLocation(shader.program, "aColour");
  gl.enableVertexAttribArray(posLoc);
  gl.enableVertexAttribArray(colLoc);
  gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 24, 0);
  gl.vertexAttribPointer(colLoc, 3, gl.FLOAT, false, 24, 12);
  gl.uniformMatrix4fv(shader.uniforms.uMvp, false, mvp);
  gl.uniformMatrix4fv(shader.uniforms.uModel, false, model);
  gl.uniform3fv(shader.uniforms.uFogColour, options.fogColour ?? [0.75, 0.85, 0.92]);
  gl.uniform1f(shader.uniforms.uFogNear, options.fogNear ?? 260);
  gl.uniform1f(shader.uniforms.uFogFar, options.fogFar ?? 1050);
  gl.uniform1f(shader.uniforms.uAlpha, options.alpha ?? 1);
  gl.uniform3fv(shader.uniforms.uTint, options.tint ?? [1, 1, 1]);
  if ((options.alpha ?? 1) < 1) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, options.additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
  }
  gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  if ((options.alpha ?? 1) < 1) {
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  gl.disableVertexAttribArray(posLoc);
  gl.disableVertexAttribArray(colLoc);
}

export function drawSky(renderer, palette, sunScreen) {
  const { gl, sky, skyBuffer } = renderer;
  gl.useProgram(sky.program);
  gl.disable(gl.DEPTH_TEST);
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  const loc = gl.getAttribLocation(sky.program, "aCorner");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.uniform3fv(sky.uniforms.uTop, palette.skyTop);
  gl.uniform3fv(sky.uniforms.uHorizon, palette.skyHorizon);
  gl.uniform2fv(sky.uniforms.uSunScreen, sunScreen);
  gl.uniform3fv(sky.uniforms.uSunColour, palette.sun);
  gl.uniform1f(sky.uniforms.uStars, palette.stars);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disableVertexAttribArray(loc);
  gl.enable(gl.DEPTH_TEST);
}

export function buildWaterMesh(gl, radius = 1150, segments = 56) {
  const positions = [];
  const step = (radius * 2) / segments;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < segments; j++) {
      const x = -radius + i * step;
      const z = -radius + j * step;
      positions.push(x, 0, z, x + step, 0, z, x + step, 0, z + step);
      positions.push(x, 0, z, x + step, 0, z + step, x, 0, z + step);
    }
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
  return { buffer, count: positions.length / 3 };
}

export function drawWater(renderer, waterMesh, mvp, palette, time, level) {
  const { gl, water } = renderer;
  gl.useProgram(water.program);
  gl.bindBuffer(gl.ARRAY_BUFFER, waterMesh.buffer);
  const loc = gl.getAttribLocation(water.program, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
  const raised = multiplyMat4(mvp, translationMatrix(0, level, 0));
  gl.uniformMatrix4fv(water.uniforms.uMvp, false, raised);
  gl.uniform1f(water.uniforms.uTime, time);
  gl.uniform3fv(water.uniforms.uDeep, palette.waterDeep);
  gl.uniform3fv(water.uniforms.uShallow, palette.waterShallow);
  gl.uniform3fv(water.uniforms.uFogColour, palette.fog);
  gl.uniform1f(water.uniforms.uAlpha, 0.82);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  gl.drawArrays(gl.TRIANGLES, 0, waterMesh.count);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  gl.disableVertexAttribArray(loc);
}

export function drawSparkParticles(renderer, positions, sizes, mvp, colour, alpha) {
  const { gl, points } = renderer;
  const data = new Float32Array(positions.length + sizes.length);
  for (let i = 0, v = 0; i < sizes.length; i++, v += 4) {
    data[v] = positions[i * 3];
    data[v + 1] = positions[i * 3 + 1];
    data[v + 2] = positions[i * 3 + 2];
    data[v + 3] = sizes[i];
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  gl.useProgram(points.program);
  const posLoc = gl.getAttribLocation(points.program, "aPos");
  const sizeLoc = gl.getAttribLocation(points.program, "aSize");
  gl.enableVertexAttribArray(posLoc);
  gl.enableVertexAttribArray(sizeLoc);
  gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 16, 0);
  gl.vertexAttribPointer(sizeLoc, 1, gl.FLOAT, false, 16, 12);
  gl.uniformMatrix4fv(points.uniforms.uMvp, false, mvp);
  gl.uniform1f(points.uniforms.uPixelRatio, Math.min(window.devicePixelRatio || 1, 2));
  gl.uniform3fv(points.uniforms.uColour, colour);
  gl.uniform1f(points.uniforms.uAlpha, alpha);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  gl.depthMask(false);
  gl.drawArrays(gl.POINTS, 0, sizes.length);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  gl.disableVertexAttribArray(posLoc);
  gl.disableVertexAttribArray(sizeLoc);
  gl.deleteBuffer(buffer);
}

// --- column-major 4x4 matrices, just the operations the camera rig needs ---

export function identityMatrix() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function multiplyMat4(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

export function perspectiveMatrix(fovRadians, aspect, near, far) {
  const f = 1 / Math.tan(fovRadians / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function lookAtMatrix(eye, target, up = [0, 1, 0]) {
  const z = normalize3([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
  const x = normalize3(cross3(up, z));
  const y = cross3(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot3(x, eye), -dot3(y, eye), -dot3(z, eye), 1,
  ]);
}

export function translationMatrix(x, y, z) {
  const out = identityMatrix();
  out[12] = x;
  out[13] = y;
  out[14] = z;
  return out;
}

export function rotationYMatrix(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}

export function rotationXMatrix(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}

export function rotationZMatrix(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function scaleMatrix(x, y, z) {
  const out = identityMatrix();
  out[0] = x;
  out[5] = y;
  out[10] = z;
  return out;
}

export function composeModelMatrix(x, y, z, spinY = 0, spinX = 0, spinZ = 0, scale = 1) {
  let m = translationMatrix(x, y, z);
  m = multiplyMat4(m, rotationYMatrix(spinY));
  if (spinX) m = multiplyMat4(m, rotationXMatrix(spinX));
  if (spinZ) m = multiplyMat4(m, rotationZMatrix(spinZ));
  if (scale !== 1) m = multiplyMat4(m, scaleMatrix(scale, scale, scale));
  return m;
}

export function normalize3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
