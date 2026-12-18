import { LEVELS, STYLES } from '../../modules/office/catalog';
import { catalogItem, sizeOf, supportOf } from '../../modules/office/engine';
import type { OfficeState, PlacedItem } from '../../modules/office';
import type { Hired } from '../../modules/staff/team';
import { HEIGHTS, MODELS, type Part } from './models';
import { personParts } from './people';

export const CELL = 0.5;
type V3 = [number, number, number];

export interface Camera { yaw: number; pitch: number; zoom: number; px: number; pz: number }
export const defaultCamera = (): Camera => ({ yaw: Math.PI / 4, pitch: 0.72, zoom: 1, px: 0, pz: 0 });

export interface Highlight { ids: Set<string>; valid: boolean }

const LIGHTS: Record<string, { dir: V3; sun: V3; sky: V3; ground: V3 }> = {
  day: { dir: [-0.55, -1, -0.35], sun: [0.78, 0.74, 0.66], sky: [0.58, 0.6, 0.64], ground: [0.34, 0.32, 0.3] },
  sunset: { dir: [-0.95, -0.6, -0.25], sun: [0.95, 0.56, 0.28], sky: [0.5, 0.4, 0.42], ground: [0.3, 0.22, 0.2] },
  night: { dir: [-0.35, -1, -0.6], sun: [0.34, 0.38, 0.6], sky: [0.3, 0.33, 0.48], ground: [0.16, 0.16, 0.24] },
  studio: { dir: [-0.25, -1, -0.2], sun: [0.55, 0.55, 0.55], sky: [0.76, 0.76, 0.76], ground: [0.5, 0.5, 0.5] },
};
const FLOOR_KIND: Record<string, number> = { oak: 1, walnut: 1, concrete: 2, carpet: 3 };

const hex = (h: string): V3 => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const norm = (v: V3): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

class Mesh {
  v: number[] = [];
  private tf: (x: number, y: number, z: number) => V3 = (x, y, z) => [x, y, z];
  private rot: (x: number, z: number) => [number, number] = (x, z) => [x, z];
  place(ox: number, oy: number, oz: number, deg: number) {
    const r = (deg * Math.PI) / 180, co = Math.round(Math.cos(r)), si = Math.round(Math.sin(r));
    this.rot = (x, z) => [x * co - z * si, x * si + z * co];
    this.tf = (x, y, z) => { const [a, b] = this.rot(x, z); return [a + ox, y + oy, b + oz]; };
  }
  private put(p: V3, n: V3, c: V3, m: number) {
    const [nx, nz] = this.rot(n[0], n[2]);
    this.v.push(...this.tf(...p), nx, n[1], nz, ...c, m);
  }
  tri(a: V3, b: V3, c: V3, na: V3, nb: V3, nc: V3, col: V3, m: number) { this.put(a, na, col, m); this.put(b, nb, col, m); this.put(c, nc, col, m); }
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, col: V3, m: number) { this.tri(a, b, c, n, n, n, col, m); this.tri(a, c, d, n, n, n, col, m); }
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: V3, m = 0) {
    const a = x - w / 2, b = x + w / 2, e = y + h, f = z - d / 2, g = z + d / 2;
    this.quad([a, e, f], [a, e, g], [b, e, g], [b, e, f], [0, 1, 0], col, m);
    this.quad([a, y, f], [b, y, f], [b, y, g], [a, y, g], [0, -1, 0], col, m);
    this.quad([a, y, g], [b, y, g], [b, e, g], [a, e, g], [0, 0, 1], col, m);
    this.quad([b, y, f], [a, y, f], [a, e, f], [b, e, f], [0, 0, -1], col, m);
    this.quad([b, y, g], [b, y, f], [b, e, f], [b, e, g], [1, 0, 0], col, m);
    this.quad([a, y, f], [a, y, g], [a, e, g], [a, e, f], [-1, 0, 0], col, m);
  }
  cyl(x: number, y: number, z: number, r: number, h: number, col: V3, m = 0) {
    for (let i = 0, N = 16; i < N; i++) {
      const p = (i / N) * 2 * Math.PI, q = ((i + 1) / N) * 2 * Math.PI;
      const n1: V3 = [Math.cos(p), 0, Math.sin(p)], n2: V3 = [Math.cos(q), 0, Math.sin(q)];
      const a: V3 = [x + r * n1[0], y, z + r * n1[2]], b: V3 = [x + r * n2[0], y, z + r * n2[2]];
      const at: V3 = [a[0], y + h, a[2]], bt: V3 = [b[0], y + h, b[2]];
      this.tri(a, b, bt, n1, n2, n2, col, m); this.tri(a, bt, at, n1, n2, n1, col, m);
      this.tri([x, y + h, z], at, bt, [0, 1, 0], [0, 1, 0], [0, 1, 0], col, m);
    }
  }
  ball(x: number, y: number, z: number, r: number, col: V3) {
    const P = (i: number, j: number): V3 => { const t = (i / 10) * Math.PI, p = (j / 14) * 2 * Math.PI; return [Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p)]; };
    const at = (n: V3): V3 => [x + n[0] * r, y + n[1] * r, z + n[2] * r];
    for (let i = 0; i < 10; i++) for (let j = 0; j < 14; j++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      this.tri(at(a), at(b), at(c), a, b, c, col, 0); this.tri(at(a), at(c), at(d), a, c, d, col, 0);
    }
  }
}

const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aCol; layout(location=3) in float aMat;
uniform mat4 uVP, uLight; out vec3 vPos, vNor, vCol; out float vMat; out vec4 vL;
void main(){ vPos=aPos; vNor=aNor; vCol=aCol; vMat=aMat; vL=uLight*vec4(aPos,1.); gl_Position=uVP*vec4(aPos,1.); }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vPos, vNor, vCol; in float vMat; in vec4 vL;
uniform sampler2DShadow uShadow; uniform vec3 uDir, uSun, uSky, uGround; uniform vec2 uRoom; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 c=vCol; int m=int(vMat+.5);
  if(m==9){ o=vec4(c,1.); return; }
  if(m==1){ vec2 q=vPos.xz/vec2(1.2,.2); q.x+=h(vec2(floor(q.y),3.))*3.; vec2 f=fract(q);
    c*=.86+.26*h(floor(q)); c*=.78+.22*smoothstep(0.,.06,f.y)*smoothstep(0.,.012,f.x);
    c*=.97+.05*sin(vPos.z*90.+h(floor(q))*9.+sin(vPos.x*5.)); }
  if(m==2){ vec2 f=fract(vPos.xz); c*=.93+.1*h(floor(vPos.xz*7.)); c*=.86+.14*smoothstep(0.,.015,f.x)*smoothstep(0.,.015,f.y); }
  if(m==3){ c*=.88+.22*h(floor(vPos.xz*55.)); }
  if(m>=1 && m<=3){ vec2 e=min(vPos.xz,uRoom-vPos.xz); c*=.72+.28*smoothstep(0.,.55,min(e.x,e.y)); }
  vec3 n=normalize(vNor); float d=max(dot(n,-uDir),0.);
  vec3 p=vL.xyz/vL.w*.5+.5; float s=1.;
  if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.){ s=0.; float b=.0025+.004*(1.-d);
    for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) s+=texture(uShadow,vec3(p.xy+vec2(i,j)/1200.,p.z-b));
    s/=9.; }
  vec3 amb=mix(uGround,uSky,n.y*.5+.5);
  vec3 lit=c*(amb+uSun*d*s);
  if(m==8) lit=c*1.15;
  o=vec4(lit,1.);
}`;
const DVS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uLight; void main(){ gl_Position=uLight*vec4(aPos,1.); }`;
const DFS = `#version 300 es
precision mediump float; void main(){}`;

function program(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  return p;
}

function ortho(r: V3, u: V3, f: V3, t: V3, sx: number, sy: number, sz: number): Float32Array {
  return new Float32Array([
    r[0] * sx, u[0] * sy, f[0] * sz, 0,
    r[1] * sx, u[1] * sy, f[1] * sz, 0,
    r[2] * sx, u[2] * sy, f[2] * sz, 0,
    -dot(r, t) * sx, -dot(u, t) * sy, -dot(f, t) * sz, 1,
  ]);
}

export function roomSize(o: OfficeState) {
  const l = LEVELS[o.level - 1]!;
  return { W: l.cols * CELL, D: l.rows * CELL };
}

function itemBase(p: PlacedItem, items: readonly PlacedItem[]) {
  if (catalogItem(p.catalogId).layer !== 'top') return 0;
  const sup = supportOf(items, p);
  return sup ? catalogItem(sup.catalogId).surface! : 0.76;
}

/** Базис камеры: вправо, вверх, взгляд */
function basis(cam: Camera): { r: V3; u: V3; f: V3 } {
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const f: V3 = [-sy * cp, -sp, -cy * cp], r: V3 = [cy, 0, -sy];
  return { r, u: cross(r, f), f };
}

export class Renderer {
  private gl: WebGL2RenderingContext;
  private main!: WebGLProgram; private depth!: WebGLProgram;
  private vao!: WebGLVertexArrayObject; private buf!: WebGLBuffer;
  private tex!: WebGLTexture; private fbo!: WebGLFramebuffer;
  private ranges = { solid: 0, walls: [] as { start: number; count: number; n: V3 }[], mark: [0, 0] as [number, number] };

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (!gl) throw new Error('WebGL2 недоступен');
    this.gl = gl;
    this.init();
  }

  init() {
    const gl = this.gl;
    this.main = program(gl, VS, FS);
    this.depth = program(gl, DVS, DFS);
    this.vao = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    let off = 0;
    [3, 3, 3, 1].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, off); off += n * 4; });
    gl.bindVertexArray(null);
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  build(o: OfficeState, items: readonly PlacedItem[], hi: Highlight | null, employees: readonly Hired[] = []) {
    const m = new Mesh(), { W, D } = roomSize(o);
    const style = (id: string, fallback: string) => hex(STYLES.find((s) => s.id === id)?.color ?? fallback);
    m.box(W / 2, -0.25, D / 2, W + 0.3, 0.25, D + 0.3, [0.22, 0.23, 0.25]);
    m.quad([0, 0.001, 0], [0, 0.001, D], [W, 0.001, D], [W, 0.001, 0], [0, 1, 0], style(o.floorId, '#b98b5e'), FLOOR_KIND[o.floorId] ?? 1);
    const emit = (part: Part, tint: ((c: V3) => V3) | null) => {
      const col = tint ? tint(hex(part.c)) : hex(part.c);
      if (part.t === 'box') m.box(part.x, part.y, part.z, part.w, part.h, part.d, col, part.glow ? 8 : 0);
      else if (part.t === 'cyl') m.cyl(part.x, part.y, part.z, part.r, part.h, col, part.glow ? 8 : 0);
      else m.ball(part.x, part.y, part.z, part.r, col);
    };
    for (const p of items) {
      const s = sizeOf(p);
      m.place((p.x + s.w / 2) * CELL, itemBase(p, items), (p.y + s.d / 2) * CELL, p.rotation);
      const on = hi?.ids.has(p.id), mix: V3 = hi?.valid ? [1, 0.72, 0.32] : [1, 0.25, 0.2];
      const tint = on ? (c: V3) => c.map((v, k) => v * 0.6 + mix[k]! * 0.4) as V3 : null;
      for (const part of MODELS[p.catalogId] ?? []) emit(part, tint);
    }
    // Сотрудники сидят за своими столами и двигаются вместе со столом
    for (const e of employees) {
      const desk = items.find((p) => p.id === e.deskId);
      if (!desk) continue;
      const s = sizeOf(desk);
      m.place((desk.x + s.w / 2) * CELL, 0, (desk.y + s.d / 2) * CELL, desk.rotation);
      for (const part of personParts(e, (catalogItem(desk.catalogId).d * CELL) / 2 + 0.24)) emit(part, null);
    }
    m.place(0, 0, 0, 0);
    this.ranges.solid = m.v.length / 10;
    const wall = style(o.wallId, '#e9e4da'), H = 2.7, T = 0.15;
    const glass: V3 = o.lightingId === 'night' ? [0.2, 0.25, 0.42] : o.lightingId === 'sunset' ? [1, 0.72, 0.48] : [0.72, 0.86, 0.96];
    const frame: V3 = [0.2, 0.21, 0.23];
    this.ranges.walls = [];
    const sides: { n: V3; len: number; at: (t: number, out: number) => [number, number]; alongX: boolean }[] = [
      { n: [0, 0, -1], len: W, at: (t, k) => [t, -k], alongX: true },
      { n: [0, 0, 1], len: W, at: (t, k) => [t, D + k], alongX: true },
      { n: [-1, 0, 0], len: D, at: (t, k) => [-k, t], alongX: false },
      { n: [1, 0, 0], len: D, at: (t, k) => [W + k, t], alongX: false },
    ];
    for (const sd of sides) {
      const start = m.v.length / 10;
      const bx = (t: number, y: number, k: number, len: number, h: number, th: number, c: V3, mat = 0) => {
        const [x, z] = sd.at(t, k);
        m.box(x, y, z, sd.alongX ? len : th, h, sd.alongX ? th : len, c, mat);
      };
      bx(sd.len / 2, 0, T / 2, sd.len + T * 2, H, T, wall);
      bx(sd.len / 2, 0, -0.012, sd.len, 0.09, 0.025, frame);
      const n = Math.max(1, Math.floor(sd.len / 2.8)), step = sd.len / n;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) * step;
        bx(t, 0.95, -0.015, 1.68, 1.38, 0.03, frame);
        bx(t, 1.0, -0.035, 1.58, 1.28, 0.02, glass, 8);
        bx(t, 1.0, -0.05, 0.05, 1.28, 0.02, frame);
      }
      this.ranges.walls.push({ start, count: m.v.length / 10 - start, n: sd.n });
    }
    const markStart = m.v.length / 10;
    if (hi) for (const p of items) {
      if (!hi.ids.has(p.id)) continue;
      const s = sizeOf(p), y = itemBase(p, items) + 0.015, x = p.x * CELL, z = p.y * CELL, w = s.w * CELL, d = s.d * CELL, t = 0.045;
      const c: V3 = hi.valid ? [0.95, 0.66, 0.28] : [0.95, 0.25, 0.2];
      for (const [a, b2, e, f] of [[x, z, w, t], [x, z + d - t, w, t], [x, z, t, d], [x + w - t, z, t, d]] as const)
        m.quad([a, y, b2], [a, y, b2 + f], [a + e, y, b2 + f], [a + e, y, b2], [0, 1, 0], c, 9);
    }
    this.ranges.mark = [markStart, m.v.length / 10 - markStart];
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.v), gl.DYNAMIC_DRAW);
  }

  private view(o: OfficeState, cam: Camera) {
    const { W, D } = roomSize(o), w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    const scale = (Math.min(w, h * 0.9) / (Math.hypot(W, D) * 1.03)) * cam.zoom;
    const t: V3 = [W / 2 + cam.px, 0.6, D / 2 + cam.pz];
    return { ...basis(cam), t, scale, w, h };
  }

  draw(o: OfficeState, cam: Camera) {
    const gl = this.gl, L = LIGHTS[o.lightingId] ?? LIGHTS.day!, { W, D } = roomSize(o);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const v = this.view(o, cam), cw = Math.round(v.w * dpr), ch = Math.round(v.h * dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    const dir = norm(L.dir), lr = norm(cross(dir, [0, 0, 1])), lu = cross(lr, dir), ext = Math.hypot(W, D) * 0.62 + 1.5;
    const light = ortho(lr, lu, dir, [W / 2, 0, D / 2], 1 / ext, 1 / ext, 1 / 30);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, 2048, 2048);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.depth);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.depth, 'uLight'), false, light);
    gl.drawArrays(gl.TRIANGLES, 0, this.ranges.solid);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const p = this.main, U = (n: string) => gl.getUniformLocation(p, n);
    gl.useProgram(p);
    gl.uniformMatrix4fv(U('uVP'), false, ortho(v.r, v.u, v.f, v.t, (2 * v.scale) / v.w, (2 * v.scale) / v.h, 1 / 60));
    gl.uniformMatrix4fv(U('uLight'), false, light);
    gl.uniform3fv(U('uDir'), dir);
    gl.uniform3fv(U('uSun'), L.sun); gl.uniform3fv(U('uSky'), L.sky); gl.uniform3fv(U('uGround'), L.ground);
    gl.uniform2f(U('uRoom'), W, D);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(U('uShadow'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, this.ranges.solid);
    // Рисуем только дальние стены, ближние скрыты, чтобы видеть офис
    for (const w of this.ranges.walls) if (dot(w.n, v.f) > 0.04) gl.drawArrays(gl.TRIANGLES, w.start, w.count);
    if (this.ranges.mark[1]) gl.drawArrays(gl.TRIANGLES, this.ranges.mark[0], this.ranges.mark[1]);
    gl.bindVertexArray(null);
  }

  private ray(o: OfficeState, cam: Camera, sx: number, sy: number) {
    const v = this.view(o, cam), a = (sx - v.w / 2) / v.scale, b = (v.h / 2 - sy) / v.scale;
    const origin: V3 = [0, 1, 2].map((k) => v.t[k]! + v.r[k]! * a + v.u[k]! * b - v.f[k]! * 40) as V3;
    return { origin, dir: v.f };
  }

  /** Точка на горизонтальной плоскости y под указанной точкой экрана */
  planePoint(o: OfficeState, cam: Camera, sx: number, sy: number, y: number) {
    const { origin, dir } = this.ray(o, cam, sx, sy), k = (y - origin[1]) / dir[1];
    return { x: origin[0] + dir[0] * k, z: origin[2] + dir[2] * k };
  }

  pick(o: OfficeState, cam: Camera, sx: number, sy: number): PlacedItem | null {
    const { origin, dir } = this.ray(o, cam, sx, sy);
    let best: PlacedItem | null = null, bestT = Infinity;
    for (const p of o.items) {
      const s = sizeOf(p), base = itemBase(p, o.items);
      const lo = [p.x * CELL, base, p.y * CELL], hi = [(p.x + s.w) * CELL, base + Math.max(HEIGHTS[p.catalogId] ?? 0.5, 0.05), (p.y + s.d) * CELL];
      let t0 = -Infinity, t1 = Infinity;
      for (let k = 0; k < 3; k++) {
        const d = dir[k]! || 1e-9, a = (lo[k]! - origin[k]!) / d, b = (hi[k]! - origin[k]!) / d;
        t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
      }
      if (t0 <= t1 && t0 < bestT) { bestT = t0; best = p; }
    }
    return best;
  }

  baseOf(o: OfficeState, p: PlacedItem) { return itemBase(p, o.items); }

  /** Экранные координаты мировой точки */
  project(o: OfficeState, cam: Camera, x: number, y: number, z: number) {
    const v = this.view(o, cam), d: V3 = [x - v.t[0], y - v.t[1], z - v.t[2]];
    return { x: v.w / 2 + dot(d, v.r) * v.scale, y: v.h / 2 - dot(d, v.u) * v.scale };
  }

  pan(o: OfficeState, cam: Camera, dx: number, dy: number): Camera {
    const v = this.view(o, cam), sp = Math.max(Math.sin(cam.pitch), 0.35);
    const a = -dx / v.scale, b = dy / v.scale / sp, { W, D } = roomSize(o);
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), cl = (n: number, m: number) => Math.max(-m, Math.min(m, n));
    return { ...cam, px: cl(cam.px + v.r[0] * a + fx * b, W / 2), pz: cl(cam.pz + v.r[2] * a + fz * b, D / 2) };
  }
}
