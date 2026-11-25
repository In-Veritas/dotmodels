'use strict';
// Cover-specific cameras and layouts. All dimensions are at 1584 x 396.
// No model coordinates, pigment arrays or point-radius arrays are edited.
const width=1584,height=396;
const models=[
  ['blue','Blue whale','Balaenoptera musculus',-.30,.22,1.166,'animal'],
  ['right','Southern right whale','Eubalaena australis',-.27,.17,1.1,'animal'],
  ['humpback','Humpback whale','Megaptera novaeangliae',-.34,.34,.7,'animal'],
  ['vaquita','Vaquita','Phocoena sinus',-.33,.16,1.2,'animal'],
  ['orca','Orca','Orcinus orca',-.38,.16,1.0,'animal'],
  ['emperor-family','Emperor angelfish group','Pomacanthus imperator',-.8,.13,29,'animal'],
  ['pike','Northern pike','Esox lucius',-.24,.15,3,'animal'],
  ['clownfish-darwin-pair','Darwin clownfish pair','Amphiprion ocellaris',-.28,.16,1.2,'animal'],
  ['insulin','Insulin','Human insulin · chains A + B · PDB 1MSO · UniProt P01308',-.34,.26,2.3,'protein'],
  ['human-myoglobin','Human myoglobin','Homo sapiens · K45R/C110A · PDB 3RGK · UniProt P02144',-.32,.24,2.8,'protein'],
  ['whale-myoglobin','Sperm whale myoglobin','Physeter macrocephalus · PDB 1A6M · UniProt P02185',-.32,.24,2.8,'protein'],
  ['rvfv-nucleoprotein','Rift Valley fever virus N','Chain A · PDB 3LYF · UniProt D3K5I7',-.25,.18,3.6,'protein'],
  ['hantaan-gn','Hantaan virus Gn','Soluble ectodomain · chain A · PDB 5OPG · UniProt A0A077D153',-.32,.18,2.5,'protein'],
  ['whale-shark','Whale shark','Rhincodon typus',-.52,.16,4.5,'animal'],
  ['euphyllia-glabrescens','Dragon Soul torch coral','Euphyllia glabrescens',-.38,.18,3,'coral'],
  ['corallium-rubrum','Mediterranean red coral','Corallium rubrum',-.28,.14,4,'coral'],
  ['pumping-xenia','Pumping xenia','Xenia umbellata',-.38,.26,19.55,'coral']
].map(([id,name,subtitle,yaw,pitch,time,group])=>({id,name,subtitle,yaw,pitch,time,group,
  asset:['blue','right','humpback'].includes(id)?`models/variants/spaced-2/${id}.js`:`models/experiments/${id}/${id}.js`}));
const item=(id,rect,extra={})=>({id,rect,...extra});
const long=new Set(['blue','right','humpback','pike','whale-shark','orca','vaquita']);
const covers=models.map(m=>({id:`single-${m.id}`,name:m.name,subtitle:m.subtitle,kind:'individual',
  background:m.group==='animal'?'navy':'black',
  items:[item(m.id,m.id==='blue'?[310,28,1260,340]:long.has(m.id)?[340,38,1190,320]:[570,26,860,344])]}));
covers.push(
  {id:'composition-whales',name:'Three whales',subtitle:'Blue whale · Southern right whale · Humpback whale',kind:'composition',background:'navy',items:[
    item('blue',[325,29,740,135],{yaw:-.25,pitch:.14,time:1.166}),
    item('right',[790,132,745,135],{yaw:-.25,pitch:.13,time:1.1}),
    item('humpback',[385,242,740,130],{yaw:-.30,pitch:.24,time:.7})]},
  {id:'composition-reef',name:'Reef life',subtitle:'Emperor angelfish · Darwin clownfish · Dragon Soul torch coral · Red coral',kind:'composition',background:'black',items:[
    item('emperor-family',[360,32,365,330]),
    item('clownfish-darwin-pair',[735,62,290,270],{time:1.2}),
    item('euphyllia-glabrescens',[1045,75,220,278],{time:3}),
    item('corallium-rubrum',[1285,42,245,310],{time:4})]},
  {id:'composition-proteins',name:'Five proteins',subtitle:'Insulin · Human and whale myoglobin · RVFV N · Hantaan Gn',kind:'composition',background:'black',items:[
    item('insulin',[330,75,240,245]),item('human-myoglobin',[575,48,225,300]),
    item('whale-myoglobin',[815,48,225,300]),item('rvfv-nucleoprotein',[1050,70,240,260]),
    item('hantaan-gn',[1300,80,240,240])]},
  {id:'composition-life',name:'Across scales',subtitle:'Blue whale · Whale shark · Insulin · Emperor angelfish · Pumping xenia',kind:'composition',background:'navy',items:[
    item('blue',[340,35,580,137],{pitch:.17}),item('whale-shark',[965,24,570,165],{yaw:-.52,pitch:.16}),
    item('insulin',[410,205,230,165]),item('emperor-family',[745,203,350,168]),
    item('pumping-xenia',[1195,200,290,175])]}
);
const helpers=['swim-motion.js','new-model-motion.js','protein-motion.js','whale-shark-motion.js','coral-motion.js','xenia-motion.js'];
module.exports={width,height,models,covers,helpers};
