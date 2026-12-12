/**
 * LivingImageOverlay — paints a live WebGL fire loop over its placeholder node.
 *
 * The living-image sibling of LottieOverlay: each living image is a rectangle
 * node carrying `customData.livingImage` (see canvas/living-image.ts). This
 * overlay polls the scene for those nodes, positions a <canvas> over each in
 * screen space, and runs the fire shader inside it — driven each frame by the
 * node's animation Clip (anim/clip.ts: sampleClip → uniforms + scale push-in).
 *
 * Read-only over the canvas: pointer events pass through to Excalidraw, so the
 * underlying node still selects/moves; the animation rides on top. Players are
 * created when a node appears and torn down (GL context released) when it leaves.
 */
import { useEffect, useRef, useState } from "react";
import { sceneCoordsToViewportCoords } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import type { LivingImageMeta } from "../canvas/living-image";
import { sampleClip } from "../anim/clip";

type Placed = { id: string; x: number; y: number; width: number; height: number; meta: LivingImageMeta };

export function LivingImageOverlay({ api }: { api: ExcalidrawImperativeAPI | null }) {
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [view, setView] = useState({ scrollX: 0, scrollY: 0, zoom: 1, offsetLeft: 0, offsetTop: 0 });

  // Poll scene for living-image nodes + the viewport transform (LottieOverlay pattern).
  useEffect(() => {
    if (!api) { setPlaced([]); return; }
    let raf = 0;
    const tick = () => {
      try {
        const st = api.getAppState() as unknown as { scrollX: number; scrollY: number; zoom: { value: number }; offsetLeft: number; offsetTop: number };
        setView((v) => {
          const next = { scrollX: st.scrollX, scrollY: st.scrollY, zoom: st.zoom.value, offsetLeft: st.offsetLeft, offsetTop: st.offsetTop };
          return same(v, next) ? v : next;
        });
        const els = api.getSceneElements() as unknown as Array<{ id: string; x: number; y: number; width: number; height: number; isDeleted?: boolean; customData?: { livingImage?: LivingImageMeta } | null }>;
        const next: Placed[] = [];
        for (const e of els) {
          const meta = e.customData?.livingImage;
          if (!e.isDeleted && meta) next.push({ id: e.id, x: e.x, y: e.y, width: e.width, height: e.height, meta });
        }
        setPlaced((prev) => (samePlaced(prev, next) ? prev : next));
      } catch { /* scene not ready */ }
      raf = window.setTimeout(tick, 120) as unknown as number;
    };
    tick();
    return () => window.clearTimeout(raf);
  }, [api]);

  if (!api || placed.length === 0) return null;
  const vp = { zoom: { value: view.zoom }, offsetLeft: view.offsetLeft, offsetTop: view.offsetTop, scrollX: view.scrollX, scrollY: view.scrollY } as unknown as Parameters<typeof sceneCoordsToViewportCoords>[1];

  return (
    <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 4, overflow: "hidden" }}>
      {placed.map((p) => {
        const tl = sceneCoordsToViewportCoords({ sceneX: p.x, sceneY: p.y }, vp);
        return (
          <FirePlayer
            key={p.id}
            meta={p.meta}
            left={tl.x}
            top={tl.y}
            width={p.width * view.zoom}
            height={p.height * view.zoom}
          />
        );
      })}
    </div>
  );
}

/** One living image. Owns a WebGL context for its lifetime; animates on rAF. */
function FirePlayer({ meta, left, top, width, height }: { meta: LivingImageMeta; left: number; top: number; width: number; height: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const metaRef = useRef(meta);
  metaRef.current = meta; // latest for the rAF closure (play state, clip edits)

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { premultipliedAlpha: false, antialias: false });
    if (!gl) return;

    const prog = buildProgram(gl);
    if (!prog) return;
    gl.useProgram(prog.program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(prog.loc);
    gl.vertexAttribPointer(prog.loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    let ready = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      ready = true;
    };
    img.src = meta.src;

    const start = performance.now();
    let pausedAt = 0;        // accumulated paused time, so pause holds the frame
    let lastPauseStart = 0;
    let wasPlaying = true;
    let raf = 0;

    const render = () => {
      const m = metaRef.current;
      // manage paused clock so the loop freezes when playing=false
      if (!m.playing && wasPlaying) { lastPauseStart = performance.now(); wasPlaying = false; }
      if (m.playing && !wasPlaying) { pausedAt += performance.now() - lastPauseStart; wasPlaying = true; }
      const tMs = (m.playing ? performance.now() : lastPauseStart) - start - pausedAt;

      if (ready) {
        const st = sampleClip(m.clip, tMs);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
          canvas.width = w * dpr; canvas.height = h * dpr;
        }
        // cover-fit the source into the node rect
        const imgAR = meta.srcWidth / meta.srcHeight, boxAR = w / h;
        const cover: [number, number] = boxAR > imgAR ? [1, imgAR / boxAR] : [boxAR / imgAR, 1];

        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(prog.program);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(prog.u.tex, 0);
        gl.uniform1f(prog.u.fire, st["u:fire"] ?? 0.7);
        gl.uniform1f(prog.u.halo, st["u:halo"] ?? 0.5);
        gl.uniform1f(prog.u.scale, st.scale ?? 1);
        gl.uniform1f(prog.u.time, (tMs / m.clip.durationMs) % 1);
        gl.uniform2f(prog.u.cover, cover[0], cover[1]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      raf = requestAnimationFrame(render);
    };
    render();

    return () => {
      cancelAnimationFrame(raf);
      const lose = gl.getExtension("WEBGL_lose_context");
      lose?.loseContext();
    };
    // rebuild only when the source image changes; play state + clip read live via metaRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.src, meta.srcWidth, meta.srcHeight]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={`Living image: ${meta.name}`}
      style={{ position: "absolute", left, top, width, height, pointerEvents: "none" }}
    />
  );
}

// ── shader (the verified fire, parameterized by clip uniforms) ────────────────

const VERT = `attribute vec2 p; varying vec2 vUv;
void main(){ vUv=vec2(p.x*.5+.5, 1.0-(p.y*.5+.5)); gl_Position=vec4(p,0.,1.);}`;

const FRAG = `precision highp float;
varying vec2 vUv; uniform sampler2D uTex; uniform float uTime; uniform vec2 uCover;
uniform float uFire; uniform float uHalo; uniform float uScale;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
 float a=hash(i),b=hash(i+vec2(1,0)),c=hash(i+vec2(0,1)),d=hash(i+vec2(1,1));
 return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*vnoise(p);p=p*2.+11.3;a*=.5;}return v;}
const float TAU=6.28318530718;
void main(){
  vec2 uv=(vUv-0.5)*uCover+0.5;
  vec2 cuv=(uv-0.5)/uScale+0.5;
  vec3 base=texture2D(uTex,cuv).rgb;
  float lum=dot(base,vec3(.299,.587,.114));
  float warm=clamp(base.r*.9+base.g*.5-base.b*1.2,0.,1.);
  float fire=smoothstep(.15,.55,warm)*smoothstep(.18,.5,lum)*(0.5+uFire);
  vec2 q=cuv*vec2(3.5,6.0);
  vec2 w1=vec2(fbm(q*.7+vec2(0.,-uTime*6.)),fbm(q*.7+vec2(5.2,-uTime*6.)+3.3));
  float n1=fbm(q+w1*1.5+vec2(0.,-uTime*8.));
  float n2=fbm(q*2.1+vec2(.3,-uTime*14.));
  float flow=n1*.6+n2*.4;
  float disp=flow-.5; float strength=.07*fire;
  vec2 warp=vec2(disp*strength*.95, -abs(disp)*strength*1.5 - flow*.028*fire);
  float haze=sin(cuv.y*36.+uTime*TAU*3.)*.0016 + sin(cuv.x*28.-uTime*TAU*2.)*.0012;
  warp+=vec2(haze,haze*.5)*(.5+fire*1.5);
  vec3 col=texture2D(uTex,cuv+warp).rgb;
  float flick=fbm(cuv*vec2(7.,12.)+vec2(0.,-uTime*16.));
  col*=1.0+(flick-.5)*.78*fire;
  float ember=0.;
  for(int i=0;i<3;i++){float fi=float(i);float speed=1.0+fi;
    float yphase=fract(cuv.y+uTime*speed+fi*.37);
    vec2 cell=vec2(cuv.x*18.,floor((cuv.y+uTime*speed+fi*.37)*9.));
    float rx=hash(cell+fi*7.1);
    float sx=abs(fract(cuv.x*18.)-rx), sy=abs(yphase-.5);
    ember+=smoothstep(.03,0.,sx)*smoothstep(.08,0.,sy)*fire*(1.-cuv.y*.2);}
  col+=vec3(1.,.6,.2)*ember*1.2;
  float haloMask=smoothstep(.6,.9,lum)*smoothstep(.1,.6,warm);
  vec2 hc=cuv-vec2(.33,.42); float ang=atan(hc.y,hc.x);
  float rays=.5+.5*sin(ang*48.+uTime*TAU*2.);
  col+=vec3(1.,.85,.55)*haloMask*(.08+.10*uHalo)*(.6+.4*rays);
  col*=1.0+.02*uHalo;
  float d=distance(uv,vec2(.5)); col*=smoothstep(1.05,.35,d)*.15+.85;
  if(cuv.x<0.||cuv.x>1.||cuv.y<0.||cuv.y>1.) col=vec3(0.02,0.01,0.01);
  gl_FragColor=vec4(col,1.);
}`;

function buildProgram(gl: WebGLRenderingContext) {
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  };
  const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const program = gl.createProgram()!;
  gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(program)); return null; }
  return {
    program,
    loc: gl.getAttribLocation(program, "p"),
    u: {
      tex: gl.getUniformLocation(program, "uTex"),
      time: gl.getUniformLocation(program, "uTime"),
      cover: gl.getUniformLocation(program, "uCover"),
      fire: gl.getUniformLocation(program, "uFire"),
      halo: gl.getUniformLocation(program, "uHalo"),
      scale: gl.getUniformLocation(program, "uScale"),
    },
  };
}

type View = { scrollX: number; scrollY: number; zoom: number; offsetLeft: number; offsetTop: number };
function same(a: View, b: View): boolean {
  return a.scrollX === b.scrollX && a.scrollY === b.scrollY && a.zoom === b.zoom && a.offsetLeft === b.offsetLeft && a.offsetTop === b.offsetTop;
}
function samePlaced(a: Placed[], b: Placed[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].x !== b[i].x || a[i].y !== b[i].y || a[i].width !== b[i].width || a[i].height !== b[i].height || a[i].meta !== b[i].meta) return false;
  }
  return true;
}
