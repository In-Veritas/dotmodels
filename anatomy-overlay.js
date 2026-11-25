/* One anatomical callout at a time, after the model reveal; anchors follow the real mesh. */
"use strict";
window.DotmodelsAnatomy = class {
  static timing={type:.075,erase:.055,leader:.85,textDelay:.28,hold:2.6,retract:.75,gap:.50,delay:.80};
  static ease(value){const t=Math.max(0,Math.min(1,value));return t*t*t*(t*(t*6-15)+10);}
  constructor(canvas,container,invalidate) {
    this.canvas=canvas;this.container=container;this.invalidate=invalidate;
    this.pointer=null;this.hovered=false;this.blocked=false;this.dragging=false;
    this.needsFrame=false;this.visible=[];this.nodes=[];
    canvas.addEventListener('pointermove',e=>{
      if(e.pointerType!=='mouse')return;
      const r=canvas.getBoundingClientRect();this.pointer=[e.clientX-r.left,e.clientY-r.top];
      if(!this.dragging)invalidate();
    });
    canvas.addEventListener('pointerleave',()=>{this.pointer=null;this.blocked=false;if(this.hovered)this.leave();invalidate();});
    canvas.addEventListener('pointerdown',()=>{this.dragging=true;this.interact();});
    for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,()=>{this.dragging=false;invalidate();});
    canvas.addEventListener('wheel',()=>this.interact(),{passive:true});
    canvas.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','=','r','R'].includes(e.key))this.interact();});
  }
  reset(model,automatic=true) {
    this.model=model;this.hovered=false;this.blocked=false;this.automatic=automatic;this.erasing=false;this.hoverFrom=[];
    this.activeIndex=-1;
    const t=window.DotmodelsAnatomy.timing;let start=t.delay;
    this.timeline=model.landmarks.map((mark,index)=>{
      const eraseAt=t.textDelay+mark.name.length*t.type+t.hold;
      const duration=eraseAt+mark.name.length*t.erase+t.retract;
      const entry={index,start,eraseAt,duration};start+=duration+t.gap;return entry;
    });
    this.tourDuration=start;
    this.projected=new Float32Array(model.pointCount*3);
    this.nodes=model.landmarks.map(mark=>{
      const node=document.createElement('span');node.className='annotation';node.hidden=true;
      const label=document.createElement('span');label.className='annotation-label';
      label.dataset.fullText=mark.name;label.setAttribute('aria-label',mark.name);
      const text=document.createElement('span');text.className='typed-text';label.append(text);node.append(label);
      return {node,label,text};
    });
    this.container.replaceChildren(...this.nodes.map(n=>n.node));this.container.hidden=false;
    this.visible=[];this.needsFrame=false;
  }
  dismiss() {
    this.hovered=false;this.automatic=false;this.erasing=false;this.visible=[];this.needsFrame=false;
    for(const {node} of this.nodes)node.hidden=true;
  }
  leave() {
    if(!this.hovered)return;
    if(this.reduced){this.dismiss();return;}
    this.hovered=false;this.automatic=false;this.erasing=true;
    this.eraseStart=performance.now()/1000;
    this.eraseFrom=this.nodes.map(({node,text})=>({
      count:node.hidden?0:text.textContent.length,
      opacity:Number(node.style.opacity)||0,
      stem:Number(node.style.getPropertyValue('--stem-scale'))||0
    }));
    if(this.activeIndex<0||!this.eraseFrom[this.activeIndex]?.count){this.erasing=false;this.needsFrame=false;return;}
    this.needsFrame=true;
  }
  interact() {this.blocked=true;this.dismiss();this.invalidate();}
  // Project each real vertex once. A triangle hit avoids a rectangular hover
  // area around the animal, including empty spaces between fins and body.
  project(positions,matrix,area) {
    const p=this.projected;
    for(let i=0;i<positions.length;i+=3){
      const x=positions[i],y=positions[i+1],z=positions[i+2];
      const w=matrix[3]*x+matrix[7]*y+matrix[11]*z+matrix[15];
      p[i]=area.x+(1+(matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12])/w)*area.width/2;
      p[i+1]=area.y+(1-(matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13])/w)*area.height/2;
      p[i+2]=w;
    }
  }
  hit() {
    if(!this.pointer)return false;
    const [x,y]=this.pointer,p=this.projected,t=this.model.triangles;
    for(let i=0;i<t.length;i+=3){
      const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
      if(p[a+2]<=0||p[b+2]<=0||p[c+2]<=0)continue;
      if(x<Math.min(p[a],p[b],p[c])||x>Math.max(p[a],p[b],p[c])||y<Math.min(p[a+1],p[b+1],p[c+1])||y>Math.max(p[a+1],p[b+1],p[c+1]))continue;
      const ab=(x-p[b])*(p[a+1]-p[b+1])-(p[a]-p[b])*(y-p[b+1]);
      const bc=(x-p[c])*(p[b+1]-p[c+1])-(p[b]-p[c])*(y-p[c+1]);
      const ca=(x-p[a])*(p[c+1]-p[a+1])-(p[c]-p[a])*(y-p[a+1]);
      if(!((ab<0||bc<0||ca<0)&&(ab>0||bc>0||ca>0)))return true;
    }
    return false;
  }
  sampleTour(time,loop=false){
    const t=window.DotmodelsAnatomy.timing,ease=window.DotmodelsAnatomy.ease;
    if(loop)time=((time%this.tourDuration)+this.tourDuration)%this.tourDuration;
    const slot=this.timeline.find(slot=>time>=slot.start&&time<slot.start+slot.duration);
    if(!slot)return null;
    const mark=this.model.landmarks[slot.index],age=time-slot.start,eraseAge=age-slot.eraseAt;
    const erasing=eraseAge>=0;
    const count=erasing?Math.max(0,mark.name.length-Math.floor(eraseAge/t.erase)):
      Math.max(0,Math.min(mark.name.length,1+Math.floor((age-t.textDelay)/t.type)));
    const fade=ease(age/.65)*(1-ease(eraseAge/(mark.name.length*t.erase+t.retract)));
    const stem=ease(age/t.leader)*(1-ease((eraseAge-mark.name.length*t.erase)/t.retract));
    return {index:slot.index,age,count,fade,stem,erasing};
  }
  update(positions,matrix,area,reveal,reduced=false,{colorAt=null}={}) {
    if(!this.model)return;
    const now=performance.now()/1000,t=window.DotmodelsAnatomy.timing,ease=window.DotmodelsAnatomy.ease;
    this.reduced=reduced;this.project(positions,matrix,area);this.visible=[];this.needsFrame=false;
    const hide=()=>{for(const {node} of this.nodes)node.hidden=true;};
    if(reveal.elapsed<reveal.duration){hide();this.hovered=false;return;}
    const hit=!this.dragging&&this.hit();
    if(!hit&&!this.dragging){if(this.hovered)this.leave();this.blocked=false;}
    const autoTime=reveal.settledElapsed||0;
    if(hit&&!this.blocked&&!this.hovered){
      let resume=0;
      if(this.erasing&&this.activeIndex>=0){const entry=this.timeline[this.activeIndex],count=this.nodes[this.activeIndex].text.textContent.length;resume=entry.start+t.textDelay+count*t.type;}
      else if(this.automatic&&autoTime<this.tourDuration)resume=autoTime;
      this.erasing=false;this.hovered=true;this.hoverStart=now-resume;
    }
    hide();
    if(this.dragging||this.blocked)return;
    let sample=null;
    if(this.erasing&&this.activeIndex>=0){
      const from=this.eraseFrom[this.activeIndex],age=now-this.eraseStart;
      const count=Math.max(0,from.count-Math.floor(age/t.erase));
      const fade=from.opacity*(1-ease(age/(from.count*t.erase+t.retract)));
      const stem=from.stem*(1-ease((age-from.count*t.erase)/t.retract));
      if(age<from.count*t.erase+t.retract&&from.count)sample={index:this.activeIndex,count,fade,stem,erasing:true};
      else this.erasing=false;
    }else if(reduced&&this.hovered){
      let index=0,best=Infinity;
      for(let i=0;i<this.model.landmarks.length;i++){const k=this.model.landmarks[i].vertex*3,d=Math.hypot(this.projected[k]-this.pointer[0],this.projected[k+1]-this.pointer[1]);if(d<best){best=d;index=i;}}
      sample={index,count:this.model.landmarks[index].name.length,fade:1,stem:1,erasing:false};
    }else if(this.hovered)sample=this.sampleTour(now-this.hoverStart,true);
    else if(this.automatic&&!reduced)sample=this.sampleTour(autoTime);
    this.needsFrame=this.erasing||this.hovered&&!reduced;
    if(!sample)return;
    const {index,count,fade,stem,erasing}=sample,mark=this.model.landmarks[index],{node,label,text}=this.nodes[index];
    const k=mark.vertex*3,x=this.projected[k],y=this.projected[k+1];
    if(this.projected[k+2]<=0||x<0||x>this.canvas.clientWidth||y<0||y>area.height)return;
    this.activeIndex=index;text.textContent=mark.name.slice(0,count);
    label.classList.toggle('typing',count>0&&(erasing||count<mark.name.length));
    node.style.opacity=fade;node.hidden=false;
    if(colorAt)node.style.setProperty('--annotation-color',`rgb(${colorAt(mark.vertex).join(',')})`);else node.style.removeProperty('--annotation-color');
    const w=label.offsetWidth,h=label.offsetHeight,margin=10,top=area.labelTop??margin;
    const canvasRect=this.canvas.getBoundingClientRect();
    const reserved=[document.getElementById('navigation'),document.querySelector('.identity')].filter(Boolean).map(el=>{const r=el.getBoundingClientRect();return{x:r.left-canvasRect.left-8,y:r.top-canvasRect.top-8,w:r.width+16,h:r.height+16};});
    const candidates=[];
    for(const rise of [area.width<600?72:108,136,170,208,246])for(const side of [1,-1]){
      const height=Math.min(y-top,rise),left=Math.max(margin,Math.min(this.canvas.clientWidth-w-margin,side===1?x+9:x-w-9)),labelTop=y-height;
      if(height<h||left+w>this.canvas.clientWidth-margin)continue;
      const overlap=reserved.some(r=>left<r.x+r.w&&left+w>r.x&&labelTop<r.y+r.h&&labelTop+h>r.y);
      if(!overlap)candidates.push({height,left,cost:Math.abs(height-(area.width<600?72:108))+(side===1?0:8)});
    }
    if(!candidates.length){node.hidden=true;return;}
    candidates.sort((a,b)=>a.cost-b.cost);const chosen=candidates[0];
    node.style.left=x+'px';node.style.top=y+'px';node.style.height=chosen.height+'px';
    node.style.setProperty('--stem-scale',stem);label.style.transform=`translateX(${chosen.left-x}px)`;
    this.visible.push(mark.name);
  }
};
