/* Independent animal and molecular studies, with a shared point-surface mesh. */
"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $("scene");
  const hasControls = Boolean($("replay"));
  const composition = window.DOTMODELS_COMPOSITION;
  const study = window.DOTMODELS_STUDY;
  const swimStudy = Boolean(window.DotmodelsNewMotion || study);
  const whales = ["blue","right","humpback"];
  const species = study?study.models.map(m=>m.id):[...whales,"vaquita","orca","emperor-family","pike","clownfish-darwin-pair","insulin","human-myoglobin","whale-myoglobin","rvfv-nucleoprotein","hantaan-gn","whale-shark","euphyllia-glabrescens","corallium-rubrum","pumping-xenia"];
  const molecularModel = model => model?.id==='insulin' || model?.motion?.kind==='protein';
  const REVEAL_DELAY = .18, REVEAL_TAIL = 1.0, POINT_FADE = .50;
  const CREST_IN = .20, CREST_HOLD = .28, CREST_END = .80;
  const TYPE_INTERVAL = .055;
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, preserveDrawingBuffer: true });
  const state = { model: null, level: "spaced-2", pendingId: "blue", yaw: -.34, pitch: .38, zoom: 1, pan: [0, 0, 0], view: "perspective", size: 2.2, opacity: .90, network: false, faces: false, landmarks: true, xray: false, frames: 0,
    reveal: { elapsed: 0, duration: 6, running: false, paused: false, letteringElapsed:0, letteringDuration:0, componentElapsed:0, settledElapsed:0 },
    molecular: { sidechain:true, water:true, ion:true, cofactor:true, ligand:true },
    swim: { fluctuations:true, enabled: swimStudy, playing: !matchMedia("(prefers-reduced-motion: reduce)").matches, elapsed: 0, speed: 1 } };
  state.landmarks = hasControls;
  if(study)Object.assign(state.molecular,{tentacle:true,polyp:true,mouth:true});
  if (composition) { state.size = composition.pointSize; state.opacity = 1; state.landmarks = false; }
  const api = window.dotmodels = { state, select, setView, render, replay, finishReveal, error: null, swim: null, setSwimPlaying, setSwimPhase, setMotionVariant, setMolecularLayer, setMolecularFluctuations };
  const fail = (message) => { api.error = message; $("loading").hidden = true; $("error").hidden = false; $("error").textContent = message; };
  if (!gl) { fail("This viewer requires WebGL 2. Enable hardware acceleration in your browser. PLY, GLB and preview files remain available in the project folder."); return; }

  // Quintic easing has continuous velocity and acceleration at both ends.
  const smoothFadeGLSL = `float smoothFade(float start, float end, float value) {
    float t = clamp((value-start)/(end-start),0.,1.);
    return t*t*t*(t*(t*6.-15.)+10.);
  }`;
  const vertexSource = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 color;
    layout(location=3) in float radius;
    layout(location=4) in float birth;
    layout(location=6) in vec3 componentColor;
    layout(location=7) in float componentOrder;
    uniform float componentProgress;
    uniform float coralProgress, coralKind;
    uniform vec2 componentBounds;
    layout(location=5) in float layerVisible;
    uniform mat4 view, projection;
    uniform float size, dpr, pointPass, fixedPointSize;
    uniform float revealTime, revealDuration;
    uniform vec3 camera;
    out vec3 ink;
    out float facing;
    out float appearance;
    out float revealAge;
    out float layerVisibility;
    ${smoothFadeGLSL}
    void main() {
      layerVisibility = layerVisible;
      vec4 p = view * vec4(position,1.);
      gl_Position = projection * p;
      // A fixed world-space bias cannot grow into a thick transparent band
      // at distance, unlike the former constant clip-space depth offset.
      vec4 biased = projection * (p + vec4(0.,0.,pointPass*.004,0.));
      gl_Position.z = biased.z * gl_Position.w / biased.w;
      float pixelSize = fixedPointSize > 0. ? fixedPointSize : size*16./max(3.,-p.z);
      gl_PointSize = clamp(pixelSize*dpr*radius, .8, 16.);
      vec3 n = normalize(normal);
      vec3 toEye = projection[3][3] > .5 ? vec3(0.,0.,1.) : normalize(-p.xyz);
      facing = dot(mat3(view)*n,toEye);
      float light = .65 + .35*max(dot(n,normalize(vec3(-.3,.8,1.))),0.);
      float rim = pow(1.-abs(dot(n,normalize(camera-position))),2.5);
      float tone = coralKind>.5?.76:dot(color,vec3(.2126,.7152,.0722));
      ink = vec3(.14 + pow(tone,.9)*light*.82 + .04*rim);
      float age = revealTime - (${REVEAL_DELAY} + birth * (revealDuration - ${REVEAL_TAIL.toFixed(1)}));
      revealAge = age;
      appearance = smoothFade(0., ${POINT_FADE}, age);
      // A brief white crest reveals the same neutral surface tones.
      float crest = smoothFade(0., ${CREST_IN}, age) * (1. - smoothFade(${CREST_HOLD}, ${CREST_END}, age));
      ink = mix(ink, vec3(.96), crest*.48);
      float screenOrder=(gl_Position.x/gl_Position.w-componentBounds.x)/max(.001,componentBounds.y-componentBounds.x);
      float mapped=componentProgress<=0.?0.:componentProgress>=1.?1.:smoothFade(screenOrder-.02,screenOrder+.02,componentProgress*1.06-.03);
      ink *= mix(vec3(1.),componentColor,mapped);
      if(coralKind>.5){
        // Pigment spreads through each polyp/branch in its own local order.
        // A soft transient lift reaches the tips; there is no screen-space line.
        float bloom=coralProgress<=0.?0.:coralProgress>=1.?1.:smoothFade(componentOrder,componentOrder+.26,coralProgress*1.26);
        float pulse=4.*bloom*(1.-bloom);
        ink=mix(ink,componentColor*(.83+.13*light+.10*pulse),bloom);
      }
    }`;
  // Point-sprite coordinates only exist for POINTS. Keep them out of the
  // triangle/line program: sharing one linked program produced an empty point
  // pass after the depth prepass in the tested Zen/Gecko native GL path.
  const pointFragmentSource = `#version 300 es
    precision highp float;
    in vec3 ink;
    in float layerVisibility;
    in float facing;
    in float appearance;
    uniform float opacity;
    uniform float showBack;
    out vec4 fragColor;
    void main() {
      if(layerVisibility < .5) discard;
      float r = length(gl_PointCoord*2.-1.);
      if (r > 1.) discard;
      if (showBack < .5 && facing < -.02) discard;
      if (appearance <= 0.) discard;
      fragColor = vec4(ink,opacity*appearance*(1.-smoothstep(.56,1.,r)));
    }`;
  const surfaceFragmentSource = `#version 300 es
    precision highp float;
    in vec3 ink;
    in float layerVisibility;
    in float appearance;
    in float revealAge;
    uniform float opacity;
    uniform int kind;
    out vec4 fragColor;
    ${smoothFadeGLSL}
    void main() {
      if(layerVisibility < .5) discard;
      float alpha = kind == 0 ? 1. : appearance;
      if (kind >= 2) {
        // The moving crest briefly traces the real mesh edges. The checkbox
        // optionally retains their dimmer inspection view after the wave.
        // Evaluate the pulse along the edge, instead of interpolating endpoint
        // brightness: the crest flows through triangles without flickering.
        float edgeCrest = smoothFade(0., ${CREST_IN}, revealAge) * (1. - smoothFade(${CREST_HOLD}, ${CREST_END}, revealAge));
        alpha = max(kind == 2 ? .22*appearance : 0., .55*edgeCrest);
      }
      fragColor = vec4(ink,opacity*alpha);
    }`;
  function shader(type, source) {
    const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function createProgram(fragmentSource) {
    const program = gl.createProgram();
    const shaders = [shader(gl.VERTEX_SHADER, vertexSource), shader(gl.FRAGMENT_SHADER, fragmentSource)];
    shaders.forEach((s) => gl.attachShader(program, s)); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    shaders.forEach((s) => gl.deleteShader(s));
    const uniforms = Object.fromEntries(["view", "projection", "camera", "size", "dpr", "pointPass", "fixedPointSize", "opacity", "kind", "showBack", "revealTime", "revealDuration", "componentProgress", "componentBounds", "coralProgress", "coralKind"].map((name) => [name, gl.getUniformLocation(program, name)]));
    return { program, uniforms };
  }
  let surfaceProgram, pointProgram, lettering;
  try {
    surfaceProgram = createProgram(surfaceFragmentSource);
    pointProgram = createProgram(pointFragmentSource);
    lettering = api.lettering = new window.DotmodelsLettering(gl);
  } catch (err) { fail(`Could not prepare the surface: ${err.message}`); return; }
  const drift=api.drift=new window.DotmodelsDrift(gl);
  const presentation=api.presentation=new window.DotmodelsProteinPresentation(canvas);
  const coral=api.coral=new window.DotmodelsCoralReveal();
  const anatomy=api.anatomy=window.DotmodelsAnatomy&&hasControls?new window.DotmodelsAnatomy(canvas,$('annotations'),render):null;
  let geometry = null, requestSerial = 0, queued = false, lastMatrix = null, lastTick = null, lastSwimTick = null;
  const cache = new Map(), pending = new Map();
  function decode(str, Type) {
    const raw = atob(str), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Type(bytes.buffer);
  }
  function assetBase(id, level) { return study?study.models.find(m=>m.id===id).asset:whales.includes(id)?`models/variants/${level}/${id}`:`models/experiments/${id}/${id}`; }
  function load(id, level) {
    const key = `${id}:${level}`;
    if (cache.has(key)) return Promise.resolve(cache.get(key));
    if (pending.has(key)) return pending.get(key);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement("script"); script.src = assetBase(id,level)+(id==='euphyllia-glabrescens'?".js?v=7":".js?v=8");
      script.onload = () => {
        try {
          const source = window.DOTMODELS[key];
          const model = { ...source.meta, ...window.DOTMODELS_EN?.species[id], level };
          for (const name of ["positions", "normals", "colors", "sizes", "triangles", "lines"]) model[name] = decode(source[name], ["triangles", "lines"].includes(name) ? Uint32Array : Float32Array);
          if(source.colorOrder)model.colorOrder=decode(source.colorOrder,Float32Array);
          if(molecularModel(model)){
            const center=model.motion?.center||[0,0,0];let radius=0;
            for(let i=0;i<model.positions.length;i+=3)radius=Math.max(radius,Math.hypot(model.positions[i]-center[0],model.positions[i+1]-center[1],model.positions[i+2]-center[2]));
            model.framingRadius=radius+.15;
            if(model.id==='insulin')addMolecularLabels(model);
          }
          // Metadata landmarks are reference coordinates, not vertex indices.
          // Anchor each label to an actual surface vertex without changing it.
          model.landmarks = selectLabels(model).map(mark => {
            if(Number.isInteger(mark.vertex)&&mark.vertex>=0&&mark.vertex<model.pointCount){
              return {...mark,name:window.DOTMODELS_EN?.landmarks[mark.name]||mark.name,position:Array.from(model.positions.subarray(mark.vertex*3,mark.vertex*3+3))};
            }
            let vertex = 0, nearest = Infinity;
            const ranges=mark.partName?model.parts.filter(p=>p.name===mark.partName):mark.category?model.parts.filter(p=>p.category===mark.category):[{start:0,count:model.pointCount}];
            for(const part of ranges)for (let i=part.start; i<part.start+part.count; i++) {
              const distance = mark.position.reduce((sum,v,k)=>sum+(v-model.positions[i*3+k])**2,0);
              if (distance < nearest) { nearest = distance; vertex = i; }
            }
            return { ...mark, name: window.DOTMODELS_EN?.landmarks[mark.name] || mark.name, vertex, position: Array.from(model.positions.subarray(vertex*3,vertex*3+3)) };
          });
          cache.set(key, model); delete window.DOTMODELS[key]; script.remove(); resolve(model);
        } catch (err) { script.remove(); reject(err); }
      };
      script.onerror = () => { script.remove(); reject(new Error(`File ${assetBase(id,level)}.js not found.`)); };
      document.head.append(script);
    });
    pending.set(key, promise);
    promise.finally(() => pending.delete(key)).catch(() => {});
    return promise;
  }
  function makeMotion(model) {
    if(model.motion?.kind==='whale-shark')return new window.DotmodelsWhaleSharkMotion(model);
    if(model.motion?.kind==='xenia')return new window.DotmodelsXeniaMotion(model);
    if(model.motion?.kind==='coral')return new window.DotmodelsCoralMotion(model);
    if(whales.includes(model.id))return new window.DotmodelsSwimming(model);
    if(model.motion?.kind==='protein')return new window.DotmodelsProteinMotion(model);
    return new window.DotmodelsNewMotion(model);
  }
  function upload(model) {
    if (geometry) { geometry.buffers.forEach((b) => gl.deleteBuffer(b)); gl.deleteVertexArray(geometry.vao); }
    const vao = gl.createVertexArray(), buffers = []; gl.bindVertexArray(vao);
    ["positions", "normals", "colors", "sizes"].forEach((name, location) => {
      const buffer = gl.createBuffer(); buffers.push(buffer); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, model[name], location<2 ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, name === "sizes" ? 1 : 3, gl.FLOAT, false, 0, 0);
    });
    presentation.reset(composition ? {...model,id:'video-composition',motion:null} : model);
    coral.reset(composition ? {...model,motion:null} : model);
    for(const [location,data,components] of [[6,coral.model?coral.colors:presentation.colors,3],[7,coral.model?coral.order:presentation.order,1]]){
      const buffer=gl.createBuffer();buffers.push(buffer);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,components,gl.FLOAT,false,0,0);
    }
    const elements = {};
    for (const name of ["triangles", "lines"]) {
      const buffer = gl.createBuffer(); buffers.push(buffer); elements[name] = buffer;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model[name], gl.STATIC_DRAW);
    }
    const births = gl.createBuffer(); buffers.push(births);
    gl.bindBuffer(gl.ARRAY_BUFFER,births); gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4,1,gl.FLOAT,false,0,0);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(model.pointCount),gl.DYNAMIC_DRAW);
    const visibility = gl.createBuffer(), visible = new Float32Array(model.pointCount).fill(1);
    buffers.push(visibility);gl.bindBuffer(gl.ARRAY_BUFFER,visibility);
    gl.bufferData(gl.ARRAY_BUFFER,visible,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(5);gl.vertexAttribPointer(5,1,gl.FLOAT,false,0,0);
    geometry = { vao, buffers, births, visibility, visible, ...elements };
  }
  function addMolecularLabels(model){
    const definitions=[
      ['chain_A','Chain A · 21 residues',0,-1],
      ['chain_B','Chain B · 30 residues',1,1],
      ['sidechains_A','Amino-acid side chains',2,1]
    ];
    const extra=[];
    for(const [partName,name,axis,direction] of definitions){
      const part=model.parts.find(p=>p.name===partName);if(!part)continue;
      let vertex=part.start;
      for(let i=part.start+1;i<part.start+part.count;i++)if(direction*model.positions[i*3+axis]>direction*model.positions[vertex*3+axis])vertex=i;
      extra.push({name,partName,position:Array.from(model.positions.subarray(vertex*3,vertex*3+3))});
    }
    model.landmarks=[...extra,...(model.landmarks||[]).map(mark=>({...mark,category:mark.name.startsWith('S–S')?'disulfide':mark.name.startsWith('Water O')?'water':mark.name.startsWith('Zn')?'ion':'coordination',name:mark.name.startsWith('S–S')?'Disulfide '+mark.name:mark.name.startsWith('Water O')?'Crystal water · oxygen':mark.name}))];
  }
  function selectLabels(model){
    const marks=model.landmarks||[];
    if(whales.includes(model.id)||['emperor-family','clownfish-darwin-pair'].includes(model.id)||model.motion?.kind==='protein')return marks.slice(0,4);
    const preferred=model.id==='insulin'?[/^Chain A/,/^Chain B/,/^Disulfide/,/^Zn/]:
      model.id==='pike'?[/eye/i,/jaw|mouth/i,/operculum/i,/caudal/i]:[/eye/i,/pectoral/i,/dorsal/i,/caudal|fluke/i];
    const chosen=[];
    for(const expression of preferred){const mark=marks.find(m=>expression.test(m.name)&&!chosen.includes(m));if(mark)chosen.push(mark);}
    for(const mark of marks)if(chosen.length<4&&!chosen.includes(mark))chosen.push(mark);
    return chosen.slice(0,4);
  }
  function updateMolecularLayers() {
    if(!geometry||!state.model)return;
    geometry.visible.fill(1);
    for(const part of state.model.parts||[]){
      const category=part.category==='coordination'?'ion':part.category;
      if(state.molecular[category]===false)geometry.visible.fill(0,part.start,part.start+part.count);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,geometry.visibility);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,geometry.visible);
    if(hasControls){
      const visible=geometry.visible.reduce((sum,n)=>sum+n,0),total=state.model.pointCount;
      $('point-count').textContent=visible===total?total.toLocaleString('en-US'):`${visible.toLocaleString('en-US')} / ${total.toLocaleString('en-US')}`;
      for(const category of Object.keys(state.molecular)){
        const control=$(`molecular-${category}`);control.checked=state.molecular[category];
        control.closest('label').hidden=!(state.model.parts||[]).some(p=>(p.category==='coordination'?'ion':p.category)===category);
      }
    }
    render();
  }
  function updateMolecularKey(model){
    const definitions=model.id==='insulin'?[
      ['Chains A + B','The two peptide chains of one insulin molecule: 21 and 30 residues.'],
      ['Side chains','The chemical groups extending from the peptide backbone.'],
      ['Disulfide bridges','Three sulfur–sulfur links: one within chain A and two connecting A to B.'],
      ['Zinc and coordination','A zinc ion and its recorded contacts in the crystal. The full surrounding assembly is not shown.'],
      ['Crystal waters','29 selected water oxygen positions from the structure; hydrogen atoms are not drawn.']
    ]:[
      ['backbone','Peptide backbone','The selected experimental chain or domain.'],
      ['sidechain','Side chains','Representative side chains, with extra detail around bound molecules.'],
      ['disulfide','Disulfide bridges','Sulfur–sulfur links in the selected structure.'],
      ['cofactor','Cofactors','Recorded cofactors, including the heme group in myoglobin.'],
      ['ligand','Bound molecules','Other molecules recorded in the crystal structure.'],
      ['ion','Ions','Recorded ions and selected coordination contacts.'],
      ['water','Crystal waters','Selected deposited water oxygen positions; hydrogen atoms are not drawn.']
    ].filter(([category])=>(model.parts||[]).some(p=>p.category===category)).map(([,name,description])=>[name,description]);
    $('molecular-key').querySelector('dl').replaceChildren(...definitions.flatMap(([name,description])=>[
      Object.assign(document.createElement('dt'),{textContent:name}),Object.assign(document.createElement('dd'),{textContent:description})]));
  }
  function setMolecularLayer(category,visible) {
    if(!Object.hasOwn(state.molecular,category))return;
    state.molecular[category]=Boolean(visible);updateMolecularLayers();
  }
  function setMolecularFluctuations(enabled) {
    state.swim.fluctuations=Boolean(enabled);
    api.swim?.setMolecularFluctuations?.(state.swim.fluctuations);
    if(hasControls)$('molecular-fluctuations').checked=state.swim.fluctuations;
    render();
  }
  async function select(id, level = state.level, keepCamera = false) {
    if(["emperor-juvenile","emperor-adult"].includes(id))id="emperor-family";
    if (!species.includes(id)) return;
    if (level !== "spaced-2") return;
    const serial = ++requestSerial;
    state.pendingId = id;
    state.reveal.running = false; lastTick = null;
    $("loading").hidden = false; $("error").hidden = true;
    try {
      const model = await load(id,level);
      if (serial !== requestSerial) return;
      upload(model); state.model = model; state.level = level; api.error = null;
      api.swim = swimStudy ? makeMotion(model) : null;
      setMolecularFluctuations(state.swim.fluctuations);
      state.swim.elapsed = 0; lastSwimTick = null;
      canvas.setAttribute("aria-label", `${model.scientificName} — ${model.name}. ${composition ? "LinkedIn cover with a six-second wave reveal." : "3D point model with a six-second wave reveal. Drag to rotate; scroll to zoom. Arrow keys rotate; plus and minus control zoom."}`);
      if (hasControls) {
        $("density-info").textContent = `${model.pointCount.toLocaleString("en-US")} vertices · ${model.triangleCount.toLocaleString("en-US")} faces · point-surface study`;
        $("specimen-label").textContent = `SPECIMEN ${String(species.indexOf(id)+1).padStart(2,'0')} / ${String(species.length).padStart(2,'0')}`;
        $("description").textContent = model.description;
        $("features").replaceChildren(...(model.features || []).map((text) => Object.assign(document.createElement("li"), { textContent: text })));
        $("point-count").textContent = model.pointCount.toLocaleString("en-US");
        $("length").textContent = model.referenceLabel || (model.referenceLengthM ? `${model.referenceLengthM} m reference length` : "Normalized coordinates");
        $("open-render").href = `collection-render.html?species=${id}`;
        $("export-json").href = assetBase(id,level)+".json";
        document.title = model.name + " — dotmodels collection";
        $('molecular-controls').hidden=!molecularModel(model);
        $('molecular-key').hidden=!molecularModel(model);
        updateMolecularKey(model);
        $('landmark-label').textContent=molecularModel(model)?'Molecular labels':'Anatomical labels';
        $('landmarks').checked=state.landmarks;
        updateMotionVariants();
        document.querySelectorAll("[data-species]").forEach((button) => { const active = button.dataset.species === id; button.classList.toggle("active", active); button.setAttribute("aria-pressed", active); });
      }
      updateMolecularLayers();
      $("annotations").replaceChildren(...model.landmarks.map((mark) => {
        const el = Object.assign(document.createElement("span"), { className: "annotation", hidden: true });
        const label = Object.assign(document.createElement("span"), { className: "annotation-label" });
        prepareTypewriter(label,mark.name); el.append(label);
        return el;
      }));
      $("loading").hidden = true; if (!keepCamera) setView("perspective");
      replay();
      if (swimStudy) { setSwimPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches); updateSwimControls(); }
      if(matchMedia("(prefers-reduced-motion: reduce)").matches)finishReveal();
      canvas.dispatchEvent(new CustomEvent("dotmodels:ready", { detail: { species: id } }));
    } catch (err) { if (serial === requestSerial) fail(err.message); }
  }

  function prepareTypewriter(el, text) {
    el.classList.add("typewriter"); el.classList.remove("typing");
    el.dataset.fullText = text;
    el.setAttribute("aria-label",text);
    el.replaceChildren(Object.assign(document.createElement("span"), { className: "typed-text" }));
  }
  function typeName(el, age) {
    const full = el.dataset.fullText;
    const count = state.reveal.elapsed >= state.reveal.duration ? full.length
      : age <= 0 ? 0 : Math.min(full.length,1+Math.floor(age/TYPE_INTERVAL));
    const text = full.slice(0,count);
    if (el.firstElementChild.textContent !== text) el.firstElementChild.textContent = text;
    el.classList.toggle("typing",count>0 && count<full.length);
  }

  const subtract = (a, b) => a.map((v, i) => v - b[i]);
  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const normalized = (a) => { const n = Math.hypot(...a); return a.map((v) => v / n); };
  function multiply(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c*4+r] += a[k*4+r]*b[c*4+k];
    return out;
  }
  function lookAt(eye, target) {
    const z = normalized(subtract(eye, target)), x = normalized(cross([0,1,0], z)), y = cross(z, x);
    return new Float32Array([x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
  }
  function projection(aspect) {
    const near = .05, far = 200, f = 1/Math.tan(38*Math.PI/360);
    if (state.view === "perspective" || state.view === "free") return new Float32Array([f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)/(near-far),-1, 0,0,2*far*near/(near-far),0]);
    const radius=api.swim?.framingRadius || state.model?.framingRadius;
    const width = (radius?radius*2.2:["front", "tail"].includes(state.view) ? 8 : 12.5)/state.zoom;
    const height = Math.max(width/aspect, radius?width:(state.view === "top" || state.view === "bottom") ? 7.5/state.zoom : 3.5/state.zoom);
    const actualWidth = height*aspect;
    return new Float32Array([2/actualWidth,0,0,0, 0,2/height,0,0, 0,0,-2/(far-near),0, 0,0,-(far+near)/(far-near),1]);
  }
  function cameras(aspect) {
    if (composition && state.model) return fittedCoverCamera(aspect);
    const tangent=Math.tan(38*Math.PI/360),radius=api.swim?.framingRadius || state.model?.framingRadius;
    // The molecule and solvent keep one stable fit throughout their full rotation.
    const dist = (radius?radius/Math.sin(Math.atan(tangent*Math.min(1,aspect)*.91)):
      Math.max(6.15/(tangent*aspect),4.6/tangent))/state.zoom;
    const eye = [Math.sin(state.yaw)*Math.cos(state.pitch)*dist, Math.sin(state.pitch)*dist, Math.cos(state.yaw)*Math.cos(state.pitch)*dist].map((v, i) => v + state.pan[i]);
    return { eye, view: lookAt(eye, state.pan), projection: projection(aspect) };
  }
  function fittedCoverCamera(aspect) {
    const direction = [Math.sin(state.yaw)*Math.cos(state.pitch), Math.sin(state.pitch), Math.cos(state.yaw)*Math.cos(state.pitch)];
    const right = normalized(cross([0,1,0],direction)), up = cross(direction,right);
    const positions = state.model.positions, projected = [];
    const min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity];
    for (let i=0; i<positions.length; i+=3) {
      const p = positions.subarray(i,i+3), q = [dot(p,right),dot(p,up),dot(p,direction)];
      projected.push(q);
      q.forEach((v,k) => { min[k]=Math.min(min[k],v); max[k]=Math.max(max[k],v); });
    }
    const center = min.map((v,i)=>(v+max[i])/2), tangent = Math.tan(38*Math.PI/360);
    let distance = 0;
    for (const p of projected) {
      const z = p[2]-center[2];
      distance = Math.max(distance, z+Math.abs(p[0]-center[0])/(tangent*aspect*.91), z+Math.abs(p[1]-center[1])/(tangent*.91));
    }
    const target = right.map((v,i)=>v*center[0]+up[i]*center[1]+direction[i]*center[2]);
    const eye = target.map((v,i)=>v+direction[i]*distance);
    return { eye, view: lookAt(eye,target), projection: projection(aspect) };
  }
  // Leave real canvas space beneath the animal for its two rendered names.
  // Use the same model area for drawing, reveal timing and landmark projection.
  function modelHeight(rect) { return Math.max(1, rect.height - (rect.width < 600 ? 108 : 130)); }
  function sceneRect() { return composition || canvas.getBoundingClientRect(); }
  function modelArea(rect) { return composition?.modelArea || { x:0, y:0, width:rect.width, height:modelHeight(rect) }; }
  function render() {
    if (queued) return;
    queued = true;
    requestAnimationFrame((time) => {
      queued = false;
      const reveal = state.reveal;
      const revealing=(reveal.running || reveal.letteringElapsed<reveal.letteringDuration || state.swim.playing) && !reveal.paused && !document.hidden;
      if (revealing) {
        const delta=lastTick===null?0:Math.max(0,(time-lastTick)/1000),remaining=Math.max(0,reveal.duration-reveal.elapsed);
        if(reveal.running)reveal.elapsed=Math.min(reveal.duration,reveal.elapsed+delta);
        if(reveal.elapsed>=reveal.duration){
          reveal.letteringElapsed=Math.min(reveal.letteringDuration,reveal.letteringElapsed+Math.max(0,delta-remaining));
          if((presentation.model||coral.model)&&state.swim.playing)reveal.componentElapsed+=Math.max(0,delta-remaining);
          if(state.swim.playing)reveal.settledElapsed+=Math.max(0,delta-remaining);
        }
        lastTick = time;
        if (reveal.elapsed >= reveal.duration) reveal.running = false;
      }else lastTick=null;
      if (swimStudy && state.swim.enabled && state.swim.playing && !document.hidden) {
        if (lastSwimTick !== null) state.swim.elapsed += Math.max(0,(time-lastSwimTick)/1000)*state.swim.speed;
        lastSwimTick = time;
      } else lastSwimTick = null;
      draw(); updateRevealControls(); updateSwimControls();
      if (!document.hidden && (revealing || anatomy?.needsFrame || (swimStudy && state.swim.enabled && state.swim.playing))) render();
    });
  }
  function replay() {
    if (!state.model || !geometry || gl.isContextLost()) return;
    // Freeze birth order in the starting camera. Orbiting or resizing during
    // the reveal must never make already-visible points disappear again.
    const rect = sceneRect(), area = modelArea(rect);
    const cam = cameras(Math.max(1,area.width)/Math.max(1,area.height));
    const matrix = multiply(cam.projection,cam.view);
    const projected = [], positions = state.model.positions;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i=0; i<positions.length; i+=3) {
      const p = [positions[i],positions[i+1],positions[i+2],1];
      const q = [0,1,3].map(r=>p.reduce((sum,v,c)=>sum+v*matrix[c*4+r],0));
      const x = (q[0]/q[2]+1)*area.width/2, y = (1-q[1]/q[2])*area.height/2;
      projected.push([x,y]);
      minX=Math.min(minX,x); maxX=Math.max(maxX,x); minY=Math.min(minY,y); maxY=Math.max(maxY,y);
    }
    const columns = Math.max(1,(maxX-minX)/24);
    const births = new Float32Array(projected.map(([x,y])=> {
      const cell = (x-minX)/24;
      const row = (y-minY)/Math.max(1,maxY-minY);
      // Continuous column position removes the jump at each 24 px boundary.
      // Preserve Mary's top-to-bottom stagger within the traveling front.
      return (cell + row*.80)/(columns+.80);
    }));
    gl.bindBuffer(gl.ARRAY_BUFFER,geometry.births); gl.bufferData(gl.ARRAY_BUFFER,births,gl.DYNAMIC_DRAW);
    state.model.landmarks.forEach(mark => { mark.revealAt = REVEAL_DELAY + births[mark.vertex]*(state.reveal.duration-REVEAL_TAIL); });
    state.reveal.componentElapsed=0;state.reveal.settledElapsed=0;
    anatomy?.reset(state.model,!matchMedia('(prefers-reduced-motion: reduce)').matches);
    state.reveal.elapsed = 0; state.reveal.running = true; state.reveal.paused = false; lastTick = null;
    state.reveal.letteringElapsed=0;
    state.reveal.letteringDuration=.15+(state.model.scientificName.length+(state.model.subtitle||state.model.name).length)*TYPE_INTERVAL+.20;
    if (hasControls) $("reveal-status").textContent = "The wave is revealing the model.";
    if(matchMedia("(prefers-reduced-motion: reduce)").matches)finishReveal();
    updateRevealControls(); render();
  }
  function finishReveal() {
    state.reveal.componentElapsed=Math.max(window.DotmodelsProteinPresentation.labelsStart+1.8,window.DotmodelsCoralReveal.delay+window.DotmodelsCoralReveal.duration);
    state.reveal.elapsed = state.reveal.duration; state.reveal.running = false; state.reveal.paused = false; lastTick = null;
    state.reveal.letteringElapsed=state.reveal.letteringDuration;
    updateRevealControls(); render();
  }
  function updateRevealControls() {
    if (!hasControls) return;
    const reveal = state.reveal, complete = reveal.elapsed >= reveal.duration;
    const text = (id,value) => { if ($(id).textContent !== value) $(id).textContent = value; };
    $("reveal-progress").value = reveal.elapsed/reveal.duration;
    text("reveal-percent",`${Math.round(reveal.elapsed/reveal.duration*100)}%`);
    text("reveal-label",complete ? "COMPLETE" : reveal.paused ? "PAUSED" : "REVEALING");
    text("pause-reveal",reveal.paused ? "Resume" : "Pause");
    $("pause-reveal").disabled = !reveal.running;
    $("finish-reveal").disabled = !reveal.running;
    if (complete) text("reveal-status","Model complete. Drag to explore or replay the wave.");
  }
  function useProgram(binding, cam, dpr, pointPass) {
    const { program, uniforms } = binding;
    gl.useProgram(program);
    gl.uniformMatrix4fv(uniforms.view,false,cam.view); gl.uniformMatrix4fv(uniforms.projection,false,cam.projection);
    gl.uniform3fv(uniforms.camera,cam.eye); gl.uniform1f(uniforms.size,state.size); gl.uniform1f(uniforms.dpr,dpr);
    gl.uniform1f(uniforms.fixedPointSize,composition ? state.size : 0);
    gl.uniform1f(uniforms.opacity,state.opacity); gl.uniform1f(uniforms.pointPass,pointPass);
    gl.uniform1f(uniforms.showBack,state.xray ? 1 : 0);
    gl.uniform1f(uniforms.revealTime,state.reveal.elapsed); gl.uniform1f(uniforms.revealDuration,state.reveal.duration);
    gl.uniform1f(uniforms.componentProgress,presentation.model?presentation.progress(state.reveal.componentElapsed):0);
    gl.uniform2fv(uniforms.componentBounds,presentation.scanBounds);
    gl.uniform1f(uniforms.coralKind,coral.model?1:0);
    gl.uniform1f(uniforms.coralProgress,coral.model?coral.progress(state.reveal.componentElapsed):0);
    return uniforms;
  }
  function draw() {
    if (!geometry || gl.isContextLost()) return;
    if (api.swim && state.swim.enabled && api.swim.update(state.swim.elapsed)) {
      for (const [index, data] of [[0,api.swim.positions],[1,api.swim.normals]]) {
        gl.bindBuffer(gl.ARRAY_BUFFER,geometry.buffers[index]); gl.bufferSubData(gl.ARRAY_BUFFER,0,data);
      }
    }
    const rect = sceneRect(), dpr = composition ? 1 : Math.min(window.devicePixelRatio || 1, 2.5);
    const width = Math.round(rect.width*dpr), height = Math.round(rect.height*dpr);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const area = modelArea(rect), scenePixels = Math.round(area.height*dpr), sceneWidth = Math.round(area.width*dpr);
    gl.viewport(Math.round(area.x*dpr),height-Math.round(area.y*dpr)-scenePixels,sceneWidth,scenePixels); gl.clearColor(0,0,0,1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const cam = cameras(sceneWidth/scenePixels); lastMatrix = multiply(cam.projection, cam.view);
    presentation.prepare(api.swim?api.swim.positions:state.model.positions,lastMatrix,area);
    gl.bindVertexArray(geometry.vao);
    const uniforms = useProgram(surfaceProgram,cam,dpr,0);
    gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
    if (!state.xray) {
      // These faces reference the EXACT visible vertices at the selected level.
      gl.colorMask(false,false,false,false); gl.uniform1i(uniforms.kind,0); gl.uniform1f(uniforms.pointPass,0);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1,1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,geometry.triangles); gl.drawElements(gl.TRIANGLES,state.model.triangles.length,gl.UNSIGNED_INT,0);
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true,true,true,true);
    } else gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    if (state.faces) {
      gl.uniform1i(uniforms.kind,1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,geometry.triangles); gl.drawElements(gl.TRIANGLES,state.model.triangles.length,gl.UNSIGNED_INT,0);
    }
    gl.uniform1f(uniforms.pointPass,1);
    if (state.network || state.reveal.elapsed < state.reveal.duration) {
      gl.uniform1i(uniforms.kind,state.network ? 2 : 3);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,geometry.lines); gl.drawElements(gl.LINES,state.model.lines.length,gl.UNSIGNED_INT,0);
    }
    useProgram(pointProgram,cam,dpr,1);
    gl.drawArrays(gl.POINTS,0,state.model.pointCount);
    drift.draw(cam,dpr,area.height,api.swim?.flowFrame&&!matchMedia('(prefers-reduced-motion: reduce)').matches?state.swim.elapsed-state.reveal.duration:-1,api.swim?.flowFrame?{rig:api.swim,motionTime:state.swim.elapsed}:null);
    gl.depthMask(true); state.frames++;
    gl.viewport(0,0,width,height);
    lettering.draw(state.model, state.reveal, rect.width, rect.height, dpr, .15, TYPE_INTERVAL, composition?.lettering);
    if(presentation.model){
      $('annotations').hidden=true;
      presentation.draw(api.swim?api.swim.positions:state.model.positions,lastMatrix,area,state.reveal.componentElapsed,{enabled:!hasControls||state.landmarks,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,visibility:geometry.visible});
    }else if(anatomy){
      $('annotations').hidden=!state.landmarks;
      if(state.landmarks)anatomy.update(api.swim?api.swim.positions:state.model.positions,lastMatrix,area,state.reveal,matchMedia('(prefers-reduced-motion: reduce)').matches,coral.model?{colorAt:vertex=>{
        const color=Array.from(coral.colors.subarray(vertex*3,vertex*3+3)),peak=Math.max(...color,.001),mix=coral.mixAt(vertex,state.reveal.componentElapsed);
        return color.map(v=>Math.round(255*(1-mix+mix*v*Math.max(1,.72/peak))));
      }}:{});
      else anatomy.dismiss();
    }else placeAnnotations(area.width, area.height);
  }
  function placeAnnotations(width, height) {
    const container = $("annotations"); container.hidden = !state.landmarks;
    if (!state.landmarks || !lastMatrix) return;
    const occupied = [];
    state.model.landmarks.forEach((mark, i) => {
      const el = container.children[i];
      const age = state.reveal.elapsed - mark.revealAt;
      const label = el.firstElementChild;
      typeName(label,age);
      if (!(age > 0)||geometry.visible[mark.vertex]===0) { el.hidden = true; return; }
      const position = api.swim && state.swim.enabled ? api.swim.positions.subarray(mark.vertex*3,mark.vertex*3+3) : mark.position;
      const p = [...position,1];
      const q = [0,1,2,3].map((r) => p.reduce((s,v,c) => s+v*lastMatrix[c*4+r],0));
      if (q[3] <= 0 || Math.abs(q[0]/q[3])>1 || Math.abs(q[1]/q[3])>1) { el.hidden = true; return; }
      el.hidden = false;
      const fade = Math.min(1,age/POINT_FADE);
      el.style.setProperty("--stem-opacity",fade*fade*fade*(fade*(fade*6-15)+10));
      const w = label.offsetWidth, h = label.offsetHeight;
      const x = (q[0]/q[3]+1)*width/2, y = (1-q[1]/q[3])*height/2;
      const labelX = Math.max(6,Math.min(width-w-6,x+9));
      let stem = Math.min(y-8,(width < 600 ? 64 : 88)+(i%2)*18);
      if (stem < h) { el.hidden = true; return; }
      // Raise the label to avoid collisions; the stem's foot stays on its
      // actual vertex, including when text must shift at a viewport edge.
      for (let attempt=0; attempt<14 && occupied.some(r=>labelX<r.x+r.w+6 && labelX+w+6>r.x && y-stem<r.y+r.h+6 && y-stem+h+6>r.y); attempt++) {
        if (stem+24 > y-8) break;
        stem += 24;
      }
      el.style.height = stem+"px";
      label.style.transform = `translateX(${labelX-x-9}px)`;
      el.style.left = x+"px"; el.style.top = y+"px";
      occupied.push({ x:labelX,y:y-stem,w,h });
    });
  }
  function setSwimPlaying(playing) {
    if (!swimStudy) return;
    state.swim.playing = Boolean(playing); lastSwimTick = null;
    updateSwimControls(); render();
  }
  function setSwimPhase(fraction) {
    if (!api.swim) return;
    setSwimPlaying(false);
    finishReveal();
    state.swim.elapsed = Math.max(0,Math.min(1,fraction))*api.swim.config.period;
    render(); updateSwimControls();
  }
  function updateMotionVariants(){
    if(!hasControls)return;
    const variants=api.swim?.variants||[];
    $('motion-variant-control').hidden=variants.length<2;
    $('motion-variant').replaceChildren(...variants.map(v=>Object.assign(document.createElement('option'),{value:v.id,textContent:v.label})));
    $('motion-variant').value=api.swim?.variant||'cruise';
    updateSceneLink();
  }
  function updateSceneLink(){
    if(hasControls&&state.model)$('open-render').href=`collection-render.html?species=${state.model.id}`+(api.swim?.variant&&api.swim.variant!=='cruise'?`&motion=${api.swim.variant}`:'');
  }
  function setMotionVariant(id){
    if(id==='darting'&&api.swim?.variants?.some(v=>v.id==='sequence'))id='sequence';
    if(!api.swim?.variants?.some(v=>v.id===id))return false;
    api.swim.setVariant(id);state.swim.elapsed=0;lastSwimTick=null;
    if(hasControls)$('motion-variant').value=api.swim.variant;
    updateSceneLink();render();updateSwimControls();return true;
  }
  function updateSwimControls() {
    if (!swimStudy || !$("swim-toggle")) return;
    $("reveal-label").textContent = state.swim.playing ? "IN MOTION" : "PAUSED";
    $("swim-toggle").textContent = state.swim.playing ? "Pause motion" : "Play motion";
    $("swim-toggle").setAttribute("aria-pressed",String(state.swim.playing));
    if (api.swim) {
      $("swim-cycle").textContent = api.swim.config.period.toFixed(1)+" s / cycle";
      if (document.activeElement !== $("swim-phase")) $("swim-phase").value = (state.swim.elapsed/api.swim.config.period%1)*100;
    }
  }
  if (swimStudy && hasControls) {
    $("swim-toggle").addEventListener("click",()=>setSwimPlaying(!state.swim.playing));
    $("swim-phase").addEventListener("input",()=>setSwimPhase(Number($("swim-phase").value)/100));
    $("swim-speed").addEventListener("input",()=>{state.swim.speed=Number($("swim-speed").value);$("swim-speed-value").textContent=state.swim.speed.toFixed(2)+"×";});
    $("swim-restart").addEventListener("click",()=>{state.swim.elapsed=0;setSwimPlaying(true);});
    $('motion-variant').addEventListener('change',event=>{setMotionVariant(event.target.value);setSwimPlaying(!matchMedia('(prefers-reduced-motion: reduce)').matches);});
  }
  const viewNames = { perspective:"PERSPECTIVE · ¾", side:"SIDE VIEW", top:"DORSAL VIEW", bottom:"VENTRAL VIEW", front:"FRONT VIEW", tail:"TAIL VIEW", head:"DETAIL · HEAD", free:"FREE ORBIT" };
  function setView(view) {
    if (!(view in viewNames)) return;
    state.view = view; state.zoom = view === "head" ? 2.25 : 1; state.pan = view === "head" && !molecularModel(state.model) ? [-3.25,.1,0] : [0,0,0];
    state.yaw = view === "front" ? -Math.PI/2 : view === "tail" ? Math.PI/2 : ["perspective","head"].includes(view) ? -.34 : 0;
    if(view === "perspective" && state.model?.id === "whale-shark")state.yaw=-.52;
    state.pitch = view === "top" ? Math.PI/2-.001 : view === "bottom" ? -Math.PI/2+.001 : ["perspective","head"].includes(view) ? .38 : 0;
    if(view === "perspective" && state.model?.id === "whale-shark")state.pitch=.16;
    if (composition) {
      state.view = "perspective"; state.zoom = 1;
      state.yaw = composition.camera.yaw; state.pitch = composition.camera.pitch;
    }
    updateViewButtons(); render();
  }
  function updateViewButtons() {
    if (!hasControls) return;
    $("orientation").textContent = viewNames[state.view];
    document.querySelectorAll("[data-view]").forEach((button) => { const active = button.dataset.view === state.view; button.classList.toggle("active",active); button.setAttribute("aria-pressed",active); });
  }
  function orbit(dx,dy) {
    state.yaw -= dx*.006; state.pitch = Math.max(-Math.PI/2+.015,Math.min(Math.PI/2-.015,state.pitch+dy*.006));
    state.view = "free"; updateViewButtons(); render();
  }
  function pan(dx,dy) {
    const speed = .016/state.zoom;
    const right = [Math.cos(state.yaw),0,-Math.sin(state.yaw)];
    const up = [-Math.sin(state.yaw)*Math.sin(state.pitch),Math.cos(state.pitch),-Math.cos(state.yaw)*Math.sin(state.pitch)];
    state.pan = state.pan.map((v,i) => v-dx*speed*right[i]+dy*speed*up[i]); render();
  }
  const zoom = (factor) => { state.zoom = Math.max(.4,Math.min(6,state.zoom*factor)); render(); };
  const pointers = new Map(); let pinch = 0;
  canvas.addEventListener("pointerdown", (event) => { canvas.setPointerCapture(event.pointerId); pointers.set(event.pointerId,[event.clientX,event.clientY]); if (pointers.size===2) pinch = Math.hypot(...subtract(...Array.from(pointers.values()))); canvas.focus({preventScroll:true}); });
  canvas.addEventListener("pointermove", (event) => {
    const previous = pointers.get(event.pointerId); if (!previous) return;
    pointers.set(event.pointerId,[event.clientX,event.clientY]);
    if (pointers.size===2) { const d = Math.hypot(...subtract(...Array.from(pointers.values()))); if (pinch>0) zoom(d/pinch); pinch=d; return; }
    (event.shiftKey || event.buttons===2 ? pan : orbit)(event.clientX-previous[0],event.clientY-previous[1]);
  });
  for (const type of ["pointerup","pointercancel","lostpointercapture"]) canvas.addEventListener(type,(event) => { pointers.delete(event.pointerId); pinch=0; });
  canvas.addEventListener("contextmenu",(event) => event.preventDefault());
  canvas.addEventListener("wheel",(event) => { event.preventDefault(); zoom(Math.exp(-event.deltaY*.001)); },{passive:false});
  canvas.addEventListener("keydown",(event) => {
    const actions = { ArrowLeft:()=>orbit(-14,0), ArrowRight:()=>orbit(14,0), ArrowUp:()=>orbit(0,-14), ArrowDown:()=>orbit(0,14), "+":()=>zoom(1.12), "=":()=>zoom(1.12), "-":()=>zoom(1/1.12), r:()=>setView("perspective"), R:()=>setView("perspective") };
    if (actions[event.key]) { event.preventDefault(); actions[event.key](); }
  });
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change",event=>{if(event.matches){finishReveal();setSwimPlaying(false);}});
  document.addEventListener("visibilitychange",()=> { lastTick = null; lastSwimTick = null; if (!document.hidden) render(); });
  // The rendering-only page shares the scene without creating hidden controls.
  if (hasControls) {
    document.querySelectorAll("[data-species]").forEach((button) => button.addEventListener("click",()=>select(button.dataset.species)));
    $("replay").addEventListener("click",replay);
    $("finish-reveal").addEventListener("click",finishReveal);
    $("pause-reveal").addEventListener("click",()=> {
      if (!state.reveal.running) return;
      state.reveal.paused = !state.reveal.paused; lastTick = null;
      $("reveal-status").textContent = state.reveal.paused ? "Wave paused." : "The wave is revealing the model.";
      updateRevealControls(); render();
    });
    document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click",()=>setView(button.dataset.view)));
    $("reset").addEventListener("click",()=>setView("perspective"));
    for (const id of ["size","opacity"]) $(id).addEventListener("input",()=> { state[id]=Number($(id).value); $(id+"-value").value=id==="size"?state[id].toFixed(2):Math.round(state[id]*100)+"%"; render(); });
    for (const id of ["network","faces","landmarks","xray"]) $(id).addEventListener("change",()=> {
      state[id]=$(id).checked;
      if(id==='landmarks'&&state.landmarks&&anatomy&&!presentation.model){
        anatomy.reset(state.model,!matchMedia('(prefers-reduced-motion: reduce)').matches);
        state.reveal.settledElapsed=0;
      }
      if (state[id] && id === "faces") { state.xray=false; $("xray").checked=false; }
      if (state[id] && id === "xray") { state.faces=false; $("faces").checked=false; }
      render();
    });
    $('molecular-fluctuations').addEventListener('change',event=>setMolecularFluctuations(event.target.checked));
    for(const category of Object.keys(state.molecular))$(`molecular-${category}`).addEventListener('change',event=>setMolecularLayer(category,event.target.checked));
    $("export-png").addEventListener("click",()=> {
      if (!state.model) return;
      draw();
      canvas.toBlob((blob)=> { if (!blob) return; const url=URL.createObjectURL(blob), link=document.createElement("a"); link.href=url; link.download=`dotmodels-${state.model.id}-${state.level}-${state.view}.png`; link.click(); setTimeout(()=>URL.revokeObjectURL(url),10000); },"image/png");
    });
  }
  canvas.addEventListener("webglcontextlost",(event)=> { event.preventDefault(); state.reveal.running = false; fail("The graphics connection was interrupted. Reload this page to restore the model."); });
  new ResizeObserver(render).observe($("viewport"));
  window.addEventListener("resize",render);
  const initial = new URLSearchParams(location.search);
  if(["emperor-juvenile","emperor-adult"].includes(initial.get("species")))initial.set("species","emperor-family");
  const initialSpecies = species.includes(initial.get("species")) ? initial.get("species") : species[0];
  api.ready=document.fonts.load('24px PlexMono').then(()=>select(initialSpecies)).then(()=>{if(initial.has('motion'))setMotionVariant(initial.get('motion'));});
})();
