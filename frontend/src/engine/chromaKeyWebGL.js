// Real-time Broadcast-Grade WebGL GLSL YCbCr Chroma-Key + Despill + VFX-Synced Rim-Light Processor
// Works for both built-in 8K Photorealistic AI Presenters and Custom Uploaded PNG/MP4/WebM avatars.

const VERT_SRC = `
attribute vec2 aPos;
attribute vec2 aUv;
varying vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
uniform sampler2D uTex;
uniform vec3 uKeyColor;
uniform vec3 uRimColor;
uniform float uSimilarity;
uniform float uSmoothness;
uniform float uSpill;
uniform float uEnableKey;
uniform float uRimStrength;
varying vec2 vUv;

vec2 rgb2cbcr(vec3 c) {
  float cb = -0.168736 * c.r - 0.331264 * c.g + 0.500000 * c.b;
  float cr =  0.500000 * c.r - 0.418688 * c.g - 0.081312 * c.b;
  return vec2(cb, cr);
}

void main() {
  vec4 col = texture2D(uTex, vUv);
  float alpha = col.a;

  if (uEnableKey > 0.5) {
    // YCbCr chroma distance preserves dark hair/clothes far better than raw RGB distance
    vec2 keyCC = rgb2cbcr(uKeyColor);
    vec2 pixCC = rgb2cbcr(col.rgb);
    float chromaDist = distance(pixCC, keyCC);

    // Scale similarity into YCbCr chroma space (~0.0 - 0.55)
    float edge0 = uSimilarity * 0.58;
    float edge1 = edge0 + max(0.015, uSmoothness * 0.55);
    float mask = smoothstep(edge0, edge1, chromaDist);

    // Also guard against pure green luminance bleed
    float greenExcess = col.g - max(col.r, col.b);
    if (greenExcess > 0.02) {
      float spillAmt = smoothstep(0.02, 0.35, greenExcess) * uSpill;
      col.g -= greenExcess * spillAmt;
      // Subtle warmth recovery on despilled edge pixels
      col.r += greenExcess * spillAmt * 0.08;
      col.b += greenExcess * spillAmt * 0.06;
    }

    alpha *= mask;

    // Broadcast-grade VFX rim-light along silhouette boundary
    float rimZone = (1.0 - smoothstep(edge0, edge1 + 0.09, chromaDist)) * smoothstep(0.05, 0.85, mask);
    col.rgb = mix(col.rgb, uRimColor, rimZone * uRimStrength * 0.72);
  } else {
    // Non-keyed PNG portrait: subtle edge rim glow near alpha boundary
    float edgeRim = smoothstep(0.1, 0.85, alpha) * (1.0 - smoothstep(0.85, 0.99, alpha));
    col.rgb += uRimColor * edgeRim * uRimStrength * 0.65;
  }

  gl_FragColor = vec4(col.rgb, alpha);
}
`;

function hexToRgbNorm(hex) {
  const clean = (hex || "#22d3ee").replace("#", "");
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class ChromaKeyProcessor {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = 640;
    this.canvas.height = 640;
    const gl = this.canvas.getContext("webgl", {
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    this.gl = gl;
    if (!gl) return;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };

    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    this.program = prog;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 0, 1, 1, -1, 1, 1, -1, 1, 0, 0, 1, 1, 1, 0]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(prog, "aPos");
    const aUv = gl.getAttribLocation(prog, "aUv");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);

    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this.locs = {
      uKeyColor: gl.getUniformLocation(prog, "uKeyColor"),
      uRimColor: gl.getUniformLocation(prog, "uRimColor"),
      uSimilarity: gl.getUniformLocation(prog, "uSimilarity"),
      uSmoothness: gl.getUniformLocation(prog, "uSmoothness"),
      uSpill: gl.getUniformLocation(prog, "uSpill"),
      uEnableKey: gl.getUniformLocation(prog, "uEnableKey"),
      uRimStrength: gl.getUniformLocation(prog, "uRimStrength"),
    };
  }

  process(sourceEl, opts = {}) {
    if (!this.gl || !sourceEl) return null;
    const w = sourceEl.videoWidth || sourceEl.naturalWidth || 640;
    const h = sourceEl.videoHeight || sourceEl.naturalHeight || 640;
    if (!w || !h) return null;

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const gl = this.gl;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceEl);

    const keyRgb = hexToRgbNorm(opts.keyColor || "#00ee00");
    const rimRgb = hexToRgbNorm(opts.rimColor || "#22d3ee");

    gl.uniform3f(this.locs.uKeyColor, keyRgb[0], keyRgb[1], keyRgb[2]);
    gl.uniform3f(this.locs.uRimColor, rimRgb[0], rimRgb[1], rimRgb[2]);
    gl.uniform1f(this.locs.uSimilarity, opts.similarity ?? 0.36);
    gl.uniform1f(this.locs.uSmoothness, opts.smoothness ?? 0.14);
    gl.uniform1f(this.locs.uSpill, opts.spill ?? 0.85);
    gl.uniform1f(this.locs.uEnableKey, opts.enableChromaKey ? 1.0 : 0.0);
    gl.uniform1f(this.locs.uRimStrength, opts.rimStrength ?? 0.55);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.canvas;
  }
}
