/* Post-reveal component colors and pinned typewriter labels.
 * Presentation only: experimental/rest geometry and molecular motion are untouched. */
"use strict";
(() => {
  const clamp=v=>Math.max(0,Math.min(1,v)),ease=v=>{v=clamp(v);return v*v*v*(v*(v*6-15)+10);};
  const palette={A:'#00deff',B:'#ff4fa3',backbone:'#00deff',sidechain:'#ff4fa3',disulfide:'#ffd23f',water:'#91f55b',ion:'#b68aff',cofactor:'#ffad55',ligand:'#ff718d'};
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const molecular=m=>m?.id==='insulin'||m?.motion?.kind==='protein';
  class Presentation {
    static isMolecular=molecular;
    static palette=palette;
    static colorStart=.45;
    static colorDuration=7.2;
    static labelsStart=7.9;
    constructor(canvas){
      this.canvas=canvas;this.model=null;this.frame={progress:0,labels:[]};
      this.layer=document.createElement('div');this.layer.className='protein-annotations';this.layer.hidden=true;this.layer.setAttribute('aria-hidden','true');
      this.svg=document.createElementNS('http://www.w3.org/2000/svg','svg');this.layer.append(this.svg);
      this.scan=document.createElementNS(this.svg.namespaceURI,'path');this.scan.setAttribute('stroke','#dffbff');this.scan.setAttribute('fill','none');this.svg.append(this.scan);
      this.nodes=Array.from({length:2},()=>{
        const path=document.createElementNS(this.svg.namespaceURI,'path'),ring=document.createElementNS(this.svg.namespaceURI,'circle');
        path.setAttribute('fill','none');path.setAttribute('pathLength','1');ring.setAttribute('fill','none');this.svg.append(path,ring);
        const box=document.createElement('div');box.className='protein-tag';
        const title=document.createElement('span'),detail=document.createElement('small');title.className='protein-tag-title';box.append(title,detail);this.layer.append(box);
        return {path,ring,box,title,detail};
      });
      canvas.parentElement.append(this.layer);
    }
    reset(model){
      this.model=molecular(model)?model:null;this.frame={progress:0,labels:[]};this.layer.hidden=true;
      this.colors=new Float32Array(model.pointCount*3).fill(1);this.order=new Float32Array(model.pointCount);
      this.labels=[];this.scanBounds=[-1,1];this.projected=new Float32Array(model.pointCount*2);if(!this.model)return;
      const parts=model.parts||[],keyFor=p=>p.category==='coordination'?'ion':model.id==='insulin'&&['backbone','sidechain'].includes(p.category)?p.chain:p.category;
      for(const part of parts){const color=rgb(palette[keyFor(part)]||'#eeeeee'),strength=model.id==='insulin'&&part.category==='sidechain'?.78:1;
        for(let i=part.start;i<part.start+part.count;i++)for(let d=0;d<3;d++)this.colors[i*3+d]=color[d]*strength;
      }
      const partAt=v=>parts.find(p=>v>=p.start&&v<p.start+p.count);
      this.labels=model.landmarks.slice(0,4).map(mark=>{const part=partAt(mark.vertex);return {...mark,color:palette[keyFor(part||{})]||'#eeeeee',detail:this.detail(part)};});
      // The insulin tour includes the two actual deposited sites used in the
      // video, but still shows only two labels at once (four main landmarks stay).
      if(model.id==='insulin'){
        this.labels[0].name='Chain A';this.labels[0].detail='21 residues';
        this.labels[1].name='Chain B';this.labels[1].detail='30 residues';
        this.labels[2].name='Disulfide';this.labels[2].detail='Cys A7 — Cys B7';
        this.labels[3].name='Zinc ion';this.labels[3].detail='Zn · D501';
        for(const [name,detail,partName,position,key] of [
          ['Crystal water','Oxygen · B511','crystal_waters',[2.87378,-3.11272,.85636],'water'],
          ['His B10','Zinc contact','zinc_coordination',[2.42077,-2.82043,.08283],'ion']]){
          const part=parts.find(p=>p.name===partName);if(!part)continue;
          let vertex=part.start,best=Infinity;
          for(let i=part.start;i<part.start+part.count;i++){const d=position.reduce((sum,v,k)=>sum+(v-model.positions[i*3+k])**2,0);if(d<best){best=d;vertex=i;}}
          this.labels.push({name,detail,vertex,partName,color:palette[key]});
        }
      }
    }
    detail(part){if(!part)return '';return ({backbone:'Peptide backbone',sidechain:'Amino-acid side chain',disulfide:'Sulfur–sulfur link',water:'Deposited oxygen site',ion:'Recorded metal site',coordination:'Recorded metal contact',cofactor:'Recorded cofactor',ligand:'Deposited molecule'})[part.category]||'';}
    // Fit the scan to the actual projected molecule, not the full viewport.
    // Otherwise a small Home specimen receives all its color in a split second.
    prepare(positions,matrix,area){
      if(!this.model)return;
      let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
      for(let i=0;i<this.model.pointCount;i++){
        const k=i*3,x=positions[k],y=positions[k+1],z=positions[k+2];
        const w=matrix[3]*x+matrix[7]*y+matrix[11]*z+matrix[15];
        const px=(matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12])/w;
        const py=(matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13])/w;
        this.projected[i*2]=px;this.projected[i*2+1]=py;
        if(w>0){minX=Math.min(minX,px);maxX=Math.max(maxX,px);minY=Math.min(minY,py);maxY=Math.max(maxY,py);}
      }
      this.scanBounds=[minX,maxX];
      this.bounds={x:area.x+(minX+1)*area.width/2,y:area.y+(1-maxY)*area.height/2,width:(maxX-minX)*area.width/2,height:(maxY-minY)*area.height/2};
      for(let i=0;i<this.model.pointCount;i++)this.order[i]=(this.projected[i*2]-minX)/Math.max(.001,maxX-minX);
    }
    progress(time){return clamp((time-Presentation.colorStart)/Presentation.colorDuration);}
    mixAt(vertex,time){const p=this.progress(time);return p===0?0:p===1?1:ease((p*1.06-.03-this.order[vertex]+.02)/.04);}
    sample(time,reduced=false){
      if(!this.model||time<Presentation.labelsStart)return [];
      const pairDuration=5.4,groups=Math.ceil(this.labels.length/2),cycle=groups*pairDuration+2.4;
      const t=reduced?2:(time-Presentation.labelsStart)%cycle,group=reduced?0:Math.floor(t/pairDuration);
      if(group>=groups)return [];
      return this.labels.slice(group*2,group*2+2).map((label,index)=>{
        const age=t-group*pairDuration-index*.18,remaining=pairDuration-(t-group*pairDuration);
        const total=label.name.length*.045+label.detail.length*.028+.45;
        const erase=Math.max(.9,Math.min(2,total));
        const chars=reduced?label.name.length:Math.max(0,Math.min(label.name.length,Math.floor((age-.22)/.045)+1,Math.ceil((remaining-.2)/.045)));
        const detailChars=reduced?label.detail.length:Math.max(0,Math.min(label.detail.length,Math.floor((age-.32-label.name.length*.045)/.028)+1,Math.ceil((remaining-.2-label.name.length*.045)/.028)));
        return {...label,index,chars,detailChars,leader:reduced?1:ease(age/.38)*ease(remaining/.23),erasing:remaining<erase,age};
      }).filter(label=>label.age>=0&&label.leader>0);
    }
    draw(positions,matrix,area,time,{enabled=true,reduced=false,visibility=null}={}){
      this.frame={progress:this.model?this.progress(time):0,labels:[]};
      this.layer.hidden=!enabled||!this.model;
      for(const n of this.nodes){n.box.hidden=true;n.path.style.display='none';n.ring.style.display='none';}
      if(this.layer.hidden)return;
      const width=this.canvas.clientWidth,height=this.canvas.clientHeight;
      this.svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
      const mobile=width<600,margin=mobile?12:18,placed=[],progress=this.progress(time);
      this.scan.style.display=progress>0&&progress<1&&this.bounds?'':'none';
      if(this.bounds){const b=this.bounds,x=b.x+(progress*1.06-.03)*b.width;
        this.scan.setAttribute('d',`M ${x} ${b.y} L ${x} ${b.y+b.height}`);this.scan.style.opacity=.26*ease(progress/.08)*ease((1-progress)/.08);}

      for(const label of this.sample(time,reduced)){
        if(visibility&&visibility[label.vertex]===0)continue;
        const k=label.vertex*3,p=[positions[k],positions[k+1],positions[k+2],1];
        const q=[0,1,3].map(r=>p.reduce((sum,v,c)=>sum+v*matrix[c*4+r],0));
        if(q[2]<=0||Math.abs(q[0]/q[2])>1||Math.abs(q[1]/q[2])>1)continue;
        const anchor=[area.x+(q[0]/q[2]+1)*area.width/2,area.y+(1-q[1]/q[2])*area.height/2];
        const n=this.nodes[label.index],preferRight=label.index===1;
        const tagWidth=Math.min(width-2*margin,Math.max(118,label.name.length*(mobile?7.2:8.4),label.detail.length*(mobile?6:6.6))+8),tagHeight=42,gap=22;
        const top=Math.max(margin,area.labelTop??area.y+8),bottom=Math.min(height-margin,area.y+area.height);
        const candidates=[
          {x:anchor[0]-gap-tagWidth,y:anchor[1]-58,right:false},
          {x:anchor[0]+gap,y:anchor[1]+12,right:true},
          {x:anchor[0]-tagWidth/2,y:anchor[1]-76,right:preferRight},
          {x:anchor[0]-tagWidth/2,y:anchor[1]+26,right:preferRight}
        ].map((p,i)=>{
          const x=Math.max(margin,Math.min(width-margin-tagWidth,p.x)),y=Math.max(top,Math.min(bottom-tagHeight,p.y));
          const overlap=placed.some(b=>x<b.x+b.width+12&&x+tagWidth+12>b.x&&y<b.y+b.height+12&&y+tagHeight+12>b.y);
          return {...p,x,y,cost:(overlap?10000:0)+Math.abs(x-p.x)*3+Math.abs(y-p.y)*3+(i===Number(preferRight)?0:20)+Math.hypot(anchor[0]-(p.right?x:x+tagWidth),anchor[1]-(y+42))};
        }).sort((a,b)=>a.cost-b.cost);
        const {x,y,right}=candidates[0],edge=right?x-6:x+tagWidth+6;
        placed.push({x,y,width:tagWidth,height:tagHeight});
        const leaderLength=Math.hypot(anchor[0]-edge,anchor[1]-(y+42));
        const path=`M ${anchor[0]} ${anchor[1]} L ${edge} ${y+42} L ${right?x+tagWidth:x} ${y+42}`;
        n.path.setAttribute('d',path);n.path.setAttribute('stroke',label.color);n.path.setAttribute('stroke-dasharray','1');n.path.setAttribute('stroke-dashoffset',1-label.leader);n.path.style.display='';n.path.style.opacity=.62*label.leader;
        n.ring.setAttribute('cx',anchor[0]);n.ring.setAttribute('cy',anchor[1]);n.ring.setAttribute('r',3.5+(reduced?0:1.2*Math.sin(label.age*3)**2));n.ring.setAttribute('stroke',label.color);n.ring.style.display='';n.ring.style.opacity=.9*label.leader;
        Object.assign(n.box.style,{left:x+'px',top:y+'px',width:tagWidth+'px',color:label.color,opacity:Math.min(1,label.leader*2)});n.box.hidden=false;
        n.title.textContent=label.name.slice(0,label.chars);n.detail.textContent=label.detail.slice(0,label.detailChars);
        n.title.classList.toggle('typing',label.chars>0&&(label.chars<label.name.length||label.erasing));
        n.box.dataset.vertex=label.vertex;n.box.dataset.fullText=label.name;
        this.frame.labels.push({...label,anchor,box:{x,y,width:tagWidth,height:tagHeight},leaderLength});
      }
    }
    hide(){this.layer.hidden=true;this.frame.labels=[];}
  }
  window.DotmodelsProteinPresentation=Presentation;
})();
