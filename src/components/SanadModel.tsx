import { useEffect, useRef, useState } from 'react';
import { SanadFigure } from './SanadFigure';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export default function SanadModel({ mood, pulse, lookAt, below, search, outfit }: { outfit?:string; search?: boolean; mood: string; pulse: number; lookAt?:number; below?:boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, set] = useState(false);
  const state = useRef({ mood, pulse, lookAt, below, search, outfit });
  state.current = { mood, pulse, lookAt, below, search, outfit };
  useEffect(() => {
    const el = canvas.current!;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        canvas: el,
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      });
    } catch {
      return;
    }
    renderer.setSize(240, 270, false);
    const scene = new T.Scene(),
      cam = new T.OrthographicCamera(-2.04, 2.04, 2.3, -2.3, 0.1, 30);
    cam.position.z = 9;
    const body = new T.Group(),
      head = new T.Group();
    scene.add(body);
    body.add(head);
    head.position.y = 0.48;
    const shell = new T.MeshStandardMaterial({ color: 0xe7efff, roughness: 0.27, metalness: 0.22 });
    const blue = new T.MeshStandardMaterial({ color: 0x4943e8, roughness: 0.32, metalness: 0.27 });
    const gold = new T.MeshStandardMaterial({ color: 0xffbf30, roughness: 0.26, metalness: 0.4 });
    const glass = new T.MeshStandardMaterial({ color: 0x08152f, roughness: 0.19, metalness: 0.32 });
    const light = new T.MeshBasicMaterial({ color: 0x56faff });
    const pink = new T.MeshBasicMaterial({ color: 0xff95ae });
    const white = new T.MeshBasicMaterial({ color: 0xffffff });
    function put(parent: T.Group, shape: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) {
      const o = new T.Mesh(shape, mat);
      parent.add(o);
      o.position.set(x, y, z);
      return o;
    }
    function ball(
      g: T.Group,
      m: T.Material,
      x: number,
      y: number,
      z: number,
      a: number,
      b: number,
      c: number,
    ) {
      const o = put(g, new T.SphereGeometry(1, 24, 16), m, x, y, z);
      o.scale.set(a, b, c);
      return o;
    }
    function arc(g: T.Group, m: T.Material, x: number, y: number, z: number, r: number, up: boolean) {
      const a = put(g, new T.TorusGeometry(r, 0.04, 8, 20, Math.PI), m, x, y, z);
      if (!up) a.rotation.z = Math.PI;
      return a;
    }
    put(head, new RoundedBoxGeometry(2.65, 1.92, 1.64, 5, 0.72), shell, 0, 0, 0);
    put(head, new RoundedBoxGeometry(2.31, 1.4, 0.82, 5, 0.4), glass, 0, -0.03, 0.54);
    const glasses = new T.Group();
    head.add(glasses);
    for (const sign of [-1, 1])
      put(glasses, new T.TorusGeometry(0.39, 0.042, 8, 36), gold, sign * 0.49, -0.02, 1.04);
    put(glasses, new T.BoxGeometry(0.23, 0.06, 0.06), gold, 0, -0.01, 1.045);
    const pencil = new T.Group();
    body.add(pencil);
    pencil.position.set(1.12, -0.88, 0.52);
    pencil.rotation.z = -0.35;
    put(pencil, new T.CylinderGeometry(0.078, 0.078, 0.94, 12), gold, 0, 0, 0);
    put(pencil, new T.CylinderGeometry(0.08, 0.08, 0.15, 12), pink, 0, 0.52, 0);
    put(pencil, new T.CylinderGeometry(0.078, 0, 0.23, 12), shell, 0, -0.58, 0);
    put(pencil, new T.CylinderGeometry(0.03, 0, 0.1, 12), glass, 0, -0.69, 0);
    const eyes: T.Mesh[] = [],
      joy: T.Mesh[] = [],
      hands: T.Group[] = [];
    for (const s of [-1, 1]) {
      ball(head, blue, 1.31 * s, 0, 0, 0.2, 0.42, 0.41);
      eyes.push(ball(head, light, 0.49 * s, 0.02, 0.956, 0.13, 0.26, 0.055));
      joy.push(arc(head, light, 0.49 * s, 0.015, 0.96, 0.19, true));
      ball(head, pink, 0.74 * s, -0.24, 0.957, 0.115, 0.05, 0.02);
      const hand = new T.Group();
      body.add(hand);
      hand.position.set(0.59 * s, -0.63, 0);
      ball(hand, blue, 0.25 * s, -0.14, 0, 0.28, 0.14, 0.14);
      ball(hand, shell, 0.48 * s, -0.32, 0.1, 0.27, 0.41, 0.31);
      hands.push(hand);
    }
    const smile = arc(head, white, 0, -0.22, 0.975, 0.15, false);
    const mouth = ball(head, light, 0, -0.32, 0.975, 0.085, 0.13, 0.025);
    const cap = put(head, new T.CylinderGeometry(0.86, 0.91, 0.28, 36), blue, 0, 0.91, 0);
    cap.rotation.x = 0.12;
    const board = put(head, new RoundedBoxGeometry(2.25, 0.12, 2.25, 2, 0.045), blue, 0, 1.08, 0);
    board.rotation.order = 'XYZ';
    board.rotation.x = 0.21;
    board.rotation.y = Math.PI / 4;
    ball(head, gold, 0, 1.17, 0, 0.12, 0.07, 0.12);
    put(head, new T.CylinderGeometry(0.028, 0.028, 0.69, 10), gold, 1.27, 0.72, 0.28);
    put(head, new T.CylinderGeometry(0.05, 0.115, 0.29, 12), gold, 1.27, 0.38, 0.28);
    ball(body, blue, 0, -0.96, 0, 0.77, 0.79, 0.61);
    ball(body, shell, 0, -0.92, 0.34, 0.57, 0.55, 0.38);
    ball(body, light, 0, -1.7, 0, 0.31, 0.11, 0.29);
    const star = new T.Shape();
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5,
        r = j % 2 ? 0.15 : 0.32;
      star[j ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
    }
    star.closePath();
    put(
      body,
      new T.ExtrudeGeometry(star, { depth: 0.055, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 }),
      gold,
      0,
      -1.04,
      0.71,
    );
    // Small accessories share the existing renderer and lighting.
    const wings:T.Group[]=[], brows:T.Mesh[]=[], shoes:T.Mesh[]=[];
    const lens=new T.Group(),book=new T.Group(),hat=new T.Group();
    body.add(lens,book);
    head.add(hat);
    for(const part of [...head.children]) if(part!==hat && (part.position.y>0.7 || part.position.x===1.27))hat.add(part);
    for(const s of [-1,1]){
      const wing=new T.Group();
      wings.push(wing);
      body.add(wing);
      wing.position.set(.6*s,-.79,-.25);
      for(let j=0;j<3;j++){
        const plume=ball(wing,j===1?light:shell,s*(.59-.08*j),.16-.21*j,0,.68-.1*j,.16,.13);
        plume.rotation.z=s*(.34-j*.17);
      }
      brows.push(ball(head,white,.49*s,.41,.945,.23,.046,.048));
      shoes.push(ball(body,blue,.43*s,-1.66,.19,.31,.21,.35));
      const glove=hands[s<0?0:1];
      for(let j=-1;j<=1;j++)ball(glove,shell,s*(.49+j*.123),-.59,.18,.084,.17,.105);
      ball(glove,shell,.27*s,-.33,.29,.12,.19,.12);
      const cover=put(book,new RoundedBoxGeometry(.87,.79,.12,2,.05),blue,s*.43,0,0);
      cover.rotation.y=.38*s;
      const page=put(book,new RoundedBoxGeometry(.78,.67,.08,2,.03),shell,s*.41,.04,.13);
      page.rotation.y=.38*s;
      for(let j=0;j<3;j++){
        const rule=ball(book,blue,s*.4,.18-j*.14,.19,.27,.018,.015);
        rule.rotation.y=s*.38;
      }
    }
    book.position.set(0,-.97,1.09);
    put(lens,new T.TorusGeometry(.44,.07,8,26),gold,0,0,0);
    put(lens,new T.CylinderGeometry(.085,.085,.7,8),blue,.47,-.52,0).rotation.z=.72;
    ball(lens,white,-.21,.19,.01,.045,.12,.04).rotation.z=-.68;
    const bow=ball(body,gold,0,-.62,.94,.15,.15,.09);
    const ribbons=[-1,1].map(s=>ball(body,gold,.22*s,-.62,.91,.23,.145,.09));
    const shadow=ball(body,glass,0,-2.02,-.3,.8,.045,.21);
    const haze=new T.MeshBasicMaterial({color:0x4138a6,transparent:true,opacity:.17});
    shadow.material=haze;
    const key = new T.DirectionalLight(0xffffff, 2.6);
    key.position.set(-3, 5, 5);
    const rim = new T.DirectionalLight(0x99ceff, 3.5);
    rim.position.set(3, 2, -3);
    scene.add(key, rim, new T.HemisphereLight(0xffffff, 0x927fe8, 1.65));
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0,
      last = 0,
      px = 0.12,
      py = 0,
      start = 0,
      prev = -1,
      old = '';
    function pointer(e: PointerEvent) {
      const r = el.getBoundingClientRect();
      px = Math.max(-0.39, Math.min(0.39, (e.clientX - r.x - r.width / 2) / 460));
      py = Math.max(-0.2, Math.min(0.2, (e.clientY - r.y - r.height / 2) / 650));
    }
    let writing=false,reading=false,checkAt=0
    function draw(ms: number) {
      frame = requestAnimationFrame(draw);
      const { mood: m, pulse: p } = state.current;
      if(document.hidden||!el.getClientRects().length)return
      if(ms>=checkAt){
        writing=Boolean(document.querySelector('[data-sanad-quiz="yes"]'))
        reading=!writing&&Boolean(document.querySelector('.sanadChat,.subject-toolbar-title'))
        checkAt=ms+220
      }
      const thinking=state.current.lookAt!==undefined;
      if(thinking){writing=!state.current.search;reading=false}
      else if(m==='reading'){reading=true;writing=false}
      if(state.current.outfit==='glasses'&&!thinking)reading=true;
      const dress=m==='great'||m==='win'||m==='done'||state.current.outfit==='bow';
      const changed = bow.visible!==dress || pencil.visible !== writing || glasses.visible !== reading || p !== prev || m !== old;
      if (!changed && (ms - last < (m==='idle' || m==='reading'? 85:42) || reduced.matches))
        return;
      if (changed) {
        start = ms;
        prev = p;
        old = m;
      }
      pencil.visible = writing;
      glasses.visible = reading;
      last = ms;
      const time = reduced.matches ? 0 : ms / 1000,
        q = reduced.matches ? 10 : (ms - start) / 1000;
      const look = reduced.matches ? 0 : state.current.lookAt ?? Number(document.body.style.getPropertyValue('--sanad-look'));
      const dizzy=m==='dizzy',shy=m==='cheeks',poked=m==='eyes',happy=m==='great'||m==='win'||m==='done';
      const fall=m==='head' && q<1.8?Math.sin(Math.PI*q/1.8)**2:0;
      const kick=m==='feet' && q<1.8;
      const search=m==='search'||m==='suggest'&&state.current.search;
      const fly=thinking && !reduced.matches;
      hat.rotation.z=-.52*fall+.055*Math.sin(time*2.5);
      hat.position.set(.52*fall,-.52*fall,1.05*fall);
      for(let i=0;i<2;i++){
        const s=i?1:-1;
        wings[i].visible=thinking || m==='drag'||dizzy||happy;
        wings[i].rotation.z=s*(.23+.47*Math.sin(time*(fly?19:7)));
        wings[i].rotation.y=s*.26*Math.sin(time*12);
        brows[i].rotation.z=s*(poked||thinking ? .36:shy?-.37:.05);
        brows[i].position.y=.42+(happy||dizzy ? .11:0)+.035*Math.cos(time*4);
        shoes[i].position.y=-1.66+(kick ? .24*Math.sin(q*20)*s:0);
        shoes[i].rotation.z=s*(.18+(kick ? .48*Math.cos(q*20):0));
        ribbons[i].visible=dress;
      }
      bow.visible=dress;
      shadow.scale.x=.82+.12*Math.sin(time*2);
      book.visible=m==='reading';
      book.rotation.x=-.19+.06*Math.sin(time*2);
      lens.visible=!!search;
      lens.position.set(.51+.13*Math.sin(time*4),.35+.09*Math.cos(time*3),1.31);
      pencil.position.z=1.05;
      pencil.rotation.z=-.45+.21*Math.sin(time*10);
      pencil.position.y=-.86+.12*Math.sin(time*12);
      pink.color.setHex(shy?0xff3779:0xff95ae);
      rim.intensity=happy?4.6:3.5;
      const laugh = !look && ['cheeks','feet','win', 'great', 'share', 'done', 'copy', 'tickle', 'head'].includes(m);
      const sleepy = !look && m === 'idle',
        giggle = (m === 'tickle' || m === 'belly') && q < 1.3;
      const blink = sleepy || (poked && q<1.3) || time % 4.3 > 4.16;
      eyes.forEach((e, index) => {
        e.position.x = (index === 0 ? -0.49 : 0.49) + look * 0.18 + (dizzy ? .14*Math.cos(time*11):reading ? .1*Math.sin(time*2):0);
        e.position.y = thinking ? (state.current.below ? .12 : -.12) : look ? -0.065 : 0.02;
        if(dizzy)e.position.y=.12*Math.sin(time*11);
        e.visible = !laugh;
        e.scale.y = blink ? 0.025 : 0.26;
      });
      joy.forEach((e) => (e.visible = laugh));
      smile.visible = !sleepy;
      mouth.visible = sleepy;
      body.position.y =
        -0.1 + 0.052 * Math.sin(time * 2) + (laugh && q < 1.4 ? 0.21 * Math.abs(Math.sin(q * 7)) : 0);
      body.rotation.z = giggle ? Math.sin(q * 32) * 0.13 : Math.sin(time) * 0.035;
      head.rotation.y += ((reduced.matches ? 0.12 : thinking ? look : look || px) - head.rotation.y) * 0.15;
      head.rotation.x += ((sleepy ? 0.29 : reduced.matches ? 0 : thinking ? (state.current.below ? -.19 : .23) : look ? 0.3 : py) - head.rotation.x) * 0.16;
      head.rotation.z = thinking ? (m==='suggest' ? -.24 : .12) + (q<.38 ? .18*Math.sin(q*16) : .055*Math.sin(time*3)) : sleepy ? 0.21 : m === 'retry' ? -0.14 : q < 0.5 ? 0.11 * Math.sin(q * 6.28) : 0;
      if(dizzy)body.rotation.z=.23*Math.sin(time*10);
      if(shy)head.rotation.z=.27*Math.cos(time*3);
      if(book.visible)head.rotation.x=.25;
      if(sleepy)mouth.scale.y=q<1.6 ? .12+.17*Math.sin(q*1.96) : .07+.035*Math.abs(Math.sin(time*1.65));
      hands.forEach((h, i) => {
        const s = i ? 1 : -1;
        h.rotation.z =
          s *
          (giggle
            ? -1.6
            : laugh
              ? 1.58 + 0.24 * Math.sin(time * 9)
              : i && q < 1.55
                ? 1.6 + 0.44 * Math.sin(q * 13)
                : 0.12 * Math.sin(time * 2));
        if (i && writing) h.rotation.z = 0.1;
        h.position.z = giggle ? 0.68 : 0;
        h.position.x=.59*s;
        h.position.y=-.63;
        if((m==='arms'||fall>.02) && i){ h.rotation.z=1.92+.46*Math.cos(time*12);h.position.z=.83; }
        if(poked && q<1.65){h.position.y=-.22;h.position.z=1.42;h.rotation.z=s*2.13;}
        if(book.visible){h.position.z=1.22;h.rotation.z=-s*.55;}
        if(thinking && !i){
          h.position.x=-.46;
          h.position.z=1.12;
          h.rotation.z=2.78+.07*Math.sin(time*3);
        } else if(thinking) {h.position.z=1.04; h.rotation.z=search ? .45:-.3+.14*Math.sin(time*10);}
      });
      renderer.render(scene, cam);
    }
    draw(performance.now());
    set(true);
    window.addEventListener('pointermove', pointer, { passive: true });
    const lost = () => {
      cancelAnimationFrame(frame);
      set(false);
    };
    el.addEventListener('webglcontextlost', lost);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', pointer);
      el.removeEventListener('webglcontextlost', lost);
      scene.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose();
      });
      for (const mat of [shell, blue, gold, glass, light, pink, white]) mat.dispose();
      haze.dispose();
      renderer.dispose();
    };
  }, []);
  return (
    <>
      <canvas ref={canvas} className="sanad3d" style={{ opacity: ready ? 1 : 0 }} aria-hidden="true" />
      {!ready && <SanadFigure />}
    </>
  );
}
