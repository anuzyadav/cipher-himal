// The mountains. Two WebGL2 passes:
//   1. ray-march a procedural mountain range into a tiny image, two pixels per letter
//   2. draw one letter per cell, sized and coloured by that image
// The letters are the real ciphertext. Near the pointer they turn back into the message.

export const LETTERS = [...'कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहअआइईउऊऋएऐओऔ०१२३४५६७८९'];
while (LETTERS.length < 64) LETTERS.push(['क्ष', 'त्र', 'ज्ञ', 'श्र', 'द्य', 'ह्म', 'क्त', 'द्ध', 'ॐ', '॥'][LETTERS.length - 54]);

const ATLAS = 16;            // 16 x 16 slots: 64 cipher letters, then up to 191 message letters
const SLOT_W = 48, SLOT_H = 64;
const MAX_TEXT = 2048;

const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;

const TERRAIN = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uTime, uDawn, uAspect; uniform vec2 uLook;
out vec4 o;
float hash(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float path(float z){ return 2.4*sin(z*.11)+1.1*sin(z*.27+1.); }
const mat2 R = mat2(.8,.6,-.6,.8);
float ridges(vec2 p,int oct){ float s=0.,a=.56,w=1.;
  for(int i=0;i<oct;i++){ float n=1.-abs(noise(p)*2.-1.); n*=n; s+=a*n*w; w=clamp(n*1.6,0.,1.); p=R*p*2.07+7.3; a*=.47; }
  return s; }
float height(vec2 p,int oct){
  float d=abs(p.x-path(p.y));
  float open=smoothstep(.5,8.5,d);
  return ridges(p*.155+3.1,oct)*(.55+7.2*open)*(.62+.75*noise(p*.06+9.)); }
void main(){
  vec2 uv=(gl_FragCoord.xy/uRes*2.-1.); uv.x*=uAspect;
  // On tall screens, lift the range above the controls and widen the view.
  float tall=smoothstep(1.1,.5,uAspect); uv.y-=.42*tall; uv*=1.+.35*tall;
  float z=uTime*.55;
  vec3 ro=vec3(path(z),1.75,z);
  float g=height(ro.xz,3); ro.y=max(ro.y,g+.7);
  vec3 f=normalize(vec3(path(z+9.)-ro.x+uLook.x*2.2,1.15+uLook.y*.8,9.));
  vec3 r=normalize(cross(vec3(0,1,0),f)), u=cross(f,r);
  vec3 rd=normalize(f*1.55+r*uv.x+u*uv.y);

  float up=clamp(rd.y*1.5,0.,1.);
  vec3 night=mix(vec3(.13,.21,.42),vec3(.025,.05,.15),pow(up,.6));
  vec3 day=mix(vec3(1.,.62,.42),vec3(.24,.27,.56),pow(up,.55));
  vec3 sunDir=normalize(vec3(.55,.2,.8));
  day+=vec3(.9,.45,.2)*pow(max(dot(rd,sunDir),0.),14.)*.55;
  vec3 sky=mix(night,day,uDawn);

  float t=.25,hit=0.; vec3 p;
  for(int i=0;i<130;i++){ p=ro+rd*t; float h=p.y-height(p.xz,5);
    if(h<.004*t){hit=1.;break;} if(t>46.||p.y>9.5&&rd.y>0.)break; t+=max(.02,h*.42); }
  if(hit<.5){ o=vec4(sky,0.); return; }

  vec2 e=vec2(.012+.004*t,0.);
  vec3 n=normalize(vec3(height(p.xz-e.xy,6)-height(p.xz+e.xy,6),2.*e.x,height(p.xz-e.yx,6)-height(p.xz+e.yx,6)));
  float snow=smoothstep(1.3,2.7,p.y+noise(p.xz*3.)*.9)*smoothstep(.22,.55,n.y);
  vec3 rock=mix(vec3(.17,.2,.3),vec3(.3,.24,.27),uDawn);
  vec3 alb=mix(rock,vec3(.93,.96,1.),snow);
  float moon=max(dot(n,normalize(vec3(-.5,.62,-.55))),0.);
  vec3 cn=alb*(vec3(.17,.23,.43)+vec3(.7,.82,1.1)*moon);
  // Sunrise reaches the summits first, then slides down into the valley.
  float line=mix(8.,.6,uDawn);
  float lit=smoothstep(line-.9,line+.9,p.y);
  float sun=max(dot(n,normalize(vec3(.7,.42,-.35))),0.);
  vec3 cd=alb*(vec3(.27,.22,.42)+vec3(1.45,.74,.42)*sun*lit*1.35);
  vec3 c=mix(cn,cd,smoothstep(0.,.35,uDawn));
  float fog=1.-exp(-pow(t*.036,1.7));
  c=mix(c,mix(vec3(.11,.18,.37),vec3(.93,.58,.47),uDawn),fog*.9);
  o=vec4(c,1.);
}`;

const TYPE = `#version 300 es
precision highp float; precision highp usampler2D;
uniform sampler2D uScene, uAtlas; uniform usampler2D uText;
uniform vec2 uRes, uCell, uGrid, uLens, uShake, uWaveAt;
uniform float uClock, uRadius, uReveal, uWave, uAlarm, uDawn;
uniform int uCipherLen, uPlainLen;
out vec4 o;
float hash(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)+uShake;
  vec2 cell=floor(px/uCell), in_=fract(px/uCell);
  vec2 mid=(cell+.5)*uCell;
  vec4 s=texture(uScene,vec2((cell.x+.5)/uGrid.x,1.-(cell.y+.5)/uGrid.y));
  vec4 smoothS=texture(uScene,vec2(px.x/(uCell.x*uGrid.x),1.-px.y/(uCell.y*uGrid.y)));
  float lum=dot(s.rgb,vec3(.3,.59,.11));

  int at=int(cell.y)*int(uGrid.x)+int(cell.x);
  float h=hash(cell+3.);
  float tick=floor(uClock*(1.5+3.*h)+h*20.);
  uint id=texelFetch(uText,ivec2(at%uCipherLen,0),0).r;

  float d=distance(mid,uLens)/uRadius;
  float open=max(uReveal>h?1.:0., step(d+(h-.5)*.35,.82))*s.a;
  float edge=smoothstep(.62,.85,d)*(1.-smoothstep(.95,1.15,d))*s.a;
  if(open>.5&&uPlainLen>0) id=texelFetch(uText,ivec2(at%uPlainLen,1),0).r;
  float w=distance(mid,uWaveAt)-uWave*max(uRes.x,uRes.y)*1.15;
  float ring=uWave>0.&&uWave<1.?exp(-w*w/(uCell.y*uCell.y*14.))*(1.-uWave):0.;
  if(ring>.12||(edge>.4&&h>.45)||(uAlarm>.05&&h<uAlarm)) id=uint(hash(cell+tick*7.7)*63.99);

  float ink=mix(0.,mix(.6,1.12,smoothstep(.02,.6,lum)),s.a);
  float star=step(.972,h)*(1.-s.a)*(1.-uDawn)*(.55+.45*sin(uClock*(1.+h*2.)+h*90.));
  ink=max(ink,star*.5);
  ink=max(ink,ring*1.1);
  ink=mix(ink,max(ink,.98),open*(1.-uReveal));
  vec2 g=(in_-.5)/max(ink,.01)+.5;
  float cov=0.;
  if(ink>.02&&all(greaterThan(g,vec2(0.)))&&all(lessThan(g,vec2(1.)))){
    vec2 slot=vec2(id%16u,id/16u);
    cov=textureGrad(uAtlas,(slot+g)/16.,dFdx(px/uCell)/ink/16.,dFdy(px/uCell)/ink/16.).r;
  }
  vec3 lamp=vec3(1.,.78,.33);
  float glow=exp(-d*d*1.7)*(1.-uReveal)*float(uPlainLen>0);
  vec3 bg=mix(smoothS.rgb,smoothS.rgb*mix(.30,.46,uDawn),smoothS.a);
  bg+=lamp*glow*.1;
  vec3 c=s.rgb*1.55+.045;
  c=mix(c,vec3(.85,.9,1.),(1.-s.a));
  c=mix(c,lamp*(.92+.4*lum),open*(1.-uReveal));
  c+=vec3(1.,.85,.5)*ring;
  c=mix(c,vec3(1.,.32,.28)*(.4+lum),uAlarm*.8);
  bg=mix(bg,bg*vec3(1.25,.6,.65),uAlarm);
  o=vec4(mix(bg,c,cov*(s.a>.5?1.:max(star,ring))),1.);
}`;

function program(gl, frag) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const at = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const { name } = gl.getActiveUniform(p, i);
    at[name] = gl.getUniformLocation(p, name);
  }
  return { p, at };
}

const graphemes = text => globalThis.Intl?.Segmenter
  ? [...new Intl.Segmenter('ne', { granularity: 'grapheme' }).segment(text)].map(s => s.segment)
  : [...text];

export class Himal {
  constructor(canvas, { still = false } = {}) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    Object.assign(this, { canvas, gl, still });
    this.terrain = program(gl, TERRAIN);
    this.type = program(gl, TYPE);
    gl.bindVertexArray(gl.createVertexArray());

    this.travel = 31;          // where on the route the flight begins
    this.clock = 0;
    this.dawn = this.dawnGoal = 0;
    this.reveal = this.revealGoal = 0;
    this.alarm = 0;
    this.wave = 1;
    this.waveAt = [0, 0];
    this.look = [0, 0];
    this.lens = null;
    this.pointer = null;

    this.scene = this.#texture(gl.LINEAR);
    this.fbo = gl.createFramebuffer();
    this.text = this.#texture(gl.NEAREST);
    this.textData = new Uint8Array(MAX_TEXT * 2);
    this.cipherLen = this.plainLen = 1;

    this.atlasCanvas = document.createElement('canvas');
    this.atlasCanvas.width = ATLAS * SLOT_W;
    this.atlasCanvas.height = ATLAS * SLOT_H;
    this.atlas = this.#texture(gl.LINEAR);
    this.plainText = '';
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  #texture(filter) {
    const { gl } = this;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  resize() {
    const { gl, canvas } = this;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(w * this.dpr));
    canvas.height = Math.max(1, Math.round(h * this.dpr));
    const cw = w < 700 ? 8 : 9.5;
    this.cell = [cw * this.dpr, cw * 1.36 * this.dpr];
    this.grid = [Math.ceil(canvas.width / this.cell[0]), Math.ceil(canvas.height / this.cell[1])];
    gl.bindTexture(gl.TEXTURE_2D, this.scene);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.grid[0] * 2, this.grid[1] * 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.scene, 0);
  }

  /** Letters are drawn once into a texture, so call this again after the fonts load. */
  drawLetters() {
    const { gl } = this;
    const c = this.atlasCanvas.getContext('2d');
    c.fillStyle = '#000';
    c.fillRect(0, 0, this.atlasCanvas.width, this.atlasCanvas.height);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    const put = (glyph, slot) => {
      const x = slot % ATLAS, y = Math.floor(slot / ATLAS);
      c.font = `600 ${/^[\x20-\x7e]$/.test(glyph) ? 56 : 50}px Mukta, "Noto Sans Devanagari", sans-serif`;
      const wide = c.measureText(glyph).width;
      const squeeze = Math.min(1, (SLOT_W - 3) / wide);
      c.save();
      c.beginPath();
      c.rect(x * SLOT_W, y * SLOT_H, SLOT_W, SLOT_H);
      c.clip();
      c.translate((x + .5) * SLOT_W, y * SLOT_H + 47);
      c.scale(squeeze, 1);
      c.fillText(glyph, 0, 0);
      c.restore();
    };
    LETTERS.forEach(put);
    const slots = new Map();
    const codes = [];
    for (const g of graphemes(this.plainText.replace(/\s+/g, ' ')).slice(0, MAX_TEXT)) {
      if (!slots.has(g)) {
        if (slots.size >= 191) continue;
        slots.set(g, 64 + slots.size);
        if (g !== ' ') put(g, slots.get(g));
      }
      codes.push(slots.get(g));
    }
    this.plainLen = codes.length;
    this.textData.set(codes, MAX_TEXT);
    this.#uploadText();
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, this.atlasCanvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  #uploadText() {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.text);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, MAX_TEXT, 2, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, this.textData);
  }

  /** What the lamp reveals. An empty string means the message is still locked. */
  setPlain(text) {
    this.plainText = text ? text.trim() + '   ' : '';
    this.drawLetters();
  }

  /** What the mountains are written in: each letter carries 6 bits of the ciphertext. */
  setCipher(bytes) {
    const out = [];
    for (let i = 0; i < bytes.length && out.length < MAX_TEXT - 4; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
      out.push(n >> 18, (n >> 12) & 63, (n >> 6) & 63, n & 63);
    }
    this.cipherLen = out.length;
    this.textData.set(out, 0);
    this.#uploadText();
  }

  ripple(x = innerWidth / 2, y = innerHeight * .8) {
    if (this.still) return;
    this.waveAt = [x * this.dpr, y * this.dpr];
    this.wave = 0;
  }

  refuse() { this.alarm = 1; }
  sunrise() { this.dawnGoal = this.revealGoal = 1; }
  nightfall() { this.dawnGoal = this.revealGoal = 0; }

  frame(dt) {
    const { gl } = this;
    dt = Math.min(dt, .1);
    this.clock += this.still ? 0 : dt;
    this.travel += this.still ? 0 : dt;
    const ease = (from, to, rate) => from + (to - from) * (1 - Math.exp(-dt * rate));
    this.dawn = this.still ? this.dawnGoal : this.dawn + Math.sign(this.dawnGoal - this.dawn) * Math.min(dt / 4.5, Math.abs(this.dawnGoal - this.dawn));
    this.reveal = this.still ? this.revealGoal : this.reveal + Math.sign(this.revealGoal - this.reveal) * Math.min(dt / 2.2, Math.abs(this.revealGoal - this.reveal));
    this.alarm = Math.max(0, this.alarm - dt / .9);
    this.wave = Math.min(1, this.wave + dt / 1.8);

    const W = this.canvas.width, H = this.canvas.height;
    // Until someone moves a pointer, the lamp wanders along the ridges by itself.
    const goal = this.pointer
      ? [this.pointer[0] * this.dpr, this.pointer[1] * this.dpr]
      : [W * (.6 + .2 * Math.sin(this.clock * .31)), H * ((W < H ? .33 : .52) + .07 * Math.sin(this.clock * .47))];
    this.lens ??= goal;
    this.lens = this.lens.map((v, i) => ease(v, goal[i], 9));
    const look = this.still ? [0, 0] : [this.lens[0] / W - .5, .5 - this.lens[1] / H];
    this.look = this.look.map((v, i) => ease(v, look[i], 1.6));

    let { p, at } = this.terrain;
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.grid[0] * 2, this.grid[1] * 2);
    gl.uniform2f(at.uRes, this.grid[0] * 2, this.grid[1] * 2);
    gl.uniform1f(at.uAspect, W / H);
    gl.uniform1f(at.uTime, this.travel);
    gl.uniform1f(at.uDawn, this.dawn * this.dawn * (3 - 2 * this.dawn));
    gl.uniform2fv(at.uLook, this.look);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    ({ p, at } = this.type);
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    [['uScene', this.scene], ['uAtlas', this.atlas], ['uText', this.text]].forEach(([name, tex], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(at[name], i);
    });
    gl.activeTexture(gl.TEXTURE0);
    const shake = this.still ? 0 : this.alarm * this.alarm * 9 * this.dpr;
    gl.uniform2f(at.uRes, W, H);
    gl.uniform2fv(at.uCell, this.cell);
    gl.uniform2fv(at.uGrid, this.grid);
    gl.uniform2fv(at.uLens, this.lens);
    gl.uniform2f(at.uShake, Math.sin(this.clock * 71) * shake, Math.cos(this.clock * 57) * shake * .5);
    gl.uniform2fv(at.uWaveAt, this.waveAt);
    gl.uniform1f(at.uClock, this.clock);
    gl.uniform1f(at.uRadius, Math.min(W, H) * .24);
    gl.uniform1f(at.uReveal, this.reveal);
    gl.uniform1f(at.uWave, this.wave);
    gl.uniform1f(at.uAlarm, this.alarm);
    gl.uniform1f(at.uDawn, this.dawn);
    gl.uniform1i(at.uCipherLen, Math.max(1, this.cipherLen));
    gl.uniform1i(at.uPlainLen, this.plainLen);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
