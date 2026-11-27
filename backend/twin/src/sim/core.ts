// @ts-nocheck
/* Simulator core: same physics as filter_sim.py (v0). Ported unchanged from the web simulator. */

/* ---------- simulator core (no DOM). Port of filter_sim.py ---------- */
const RATED_L = 380;
const FLEET_MODES = ['natural','natural','natural','natural','bypass','oring','clog','kaolin_pulse'];
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
class RNG{
  /* same sequence as mulberry32, but the state lives on the object so a run can be snapshotted and rewound */
  constructor(seed){this.a=((seed*2654435761)>>>0||1);this.sp=null}
  r(){let a=this.a|0;a=a+0x6D2B79F5|0;this.a=a;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
  random(){return this.r()}
  uniform(a,b){return a+(b-a)*this.r()}
  normal(m=0,s=1){if(this.sp!==null){const v=this.sp;this.sp=null;return m+s*v}
    let u=0,v=0;while(u===0)u=this.r();v=this.r();const R=Math.sqrt(-2*Math.log(u));this.sp=R*Math.sin(2*Math.PI*v);return m+s*R*Math.cos(2*Math.PI*v)}
  lognormal(mu,s){return Math.exp(this.normal(mu,s))}
  exponential(mean){return -mean*Math.log(1-this.r())}
  poisson(l){if(l<=0)return 0;const L=Math.exp(-l);let k=0,p=1;do{k++;p*=this.r()}while(p>L);return k-1}
  int(a,b){return a+Math.floor(this.r()*(b-a))}
  choice(arr,p){let x=this.r(),c=0;for(let i=0;i<arr.length;i++){c+=p[i];if(x<c)return arr[i]}return arr[arr.length-1]}
  uuid(){let h='';for(let i=0;i<32;i++)h+=Math.floor(this.r()*16).toString(16);
    return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-'+'89ab'[Math.floor(this.r()*4)]+h.slice(17,20)+'-'+h.slice(20,32)}
}
const SENSOR={G_trans:21000,G_scat:400,G_ref:15000,stray:40,led_tc:-0.005,led_aging_per_L:-2e-5,n_sub:24,
  noise_trans:3,noise_scat:2,noise_ref:3,rel_noise_scat:0.01,spike_rate_per_ntu:0.3,spike_size:30,p_bubble:0.02,
  foul_per_L:2e-4,k_ext_clay:0.003,k_ext_fines:0.02,scat_fines:0.4,G_fluor:1,fluor_bg:20,noise_fluor:3,ksv_cl:0.08,
  p_noise:0.15,p_offset_sd:0.5,flow_kerr_sd:0.05,flow_noise:0.02,temp_offset_sd:0.3};
const logistic=x=>1/(1+Math.exp(-Math.max(Math.min(x,60),-60)));
function hermia(law,x){
  if(law==='cake')return 1+x;
  if(law==='intermediate')return Math.exp(Math.min(x,6));
  if(law==='standard')return (1-Math.min(x/2,0.9))**-2;
  return 1/(1-Math.min(x,0.99));
}
function hermiaInv(law,r){
  if(law==='cake')return r-1;
  if(law==='intermediate')return Math.min(Math.log(r),6);
  if(law==='standard')return Math.min(2*(1-r**-0.5),1.8);
  return Math.min(1-1/r,0.95);
}
const muRatio=T=>Math.exp(-0.0237*(T-20));

function makeParams(rng,mode,schedule){
  const p={mode,rated_L:RATED_L,run_to_L:1.25*RATED_L,p_supply:55,q_clean:1.9,dp_clean:5,hermia_law:'cake',
    K_load:0.002,K_vol:0.0008,eta0:0.97,eta_end:0.5,V50_part:1.4*RATED_L,w_part:0.08*RATED_L,fines0:0.5,fines_tau:6,
    F_in:800,eta_org0:0.85,eta_org_end:0.3,V50_org:110,w_org:20,cl_in_mean:2.8,V50_cl:1.05*RATED_L,w_cl:0.05*RATED_L,
    turb_median:0.12,turb_sigma:0.45,challenge_ntu:1,leak_at_L:null,bypass_frac:0,leak_kind:null,pulse_at_L:null,pulse_ntu:0,pulse_L:15};
  p.dp_clean=Math.exp(rng.uniform(Math.log(2),Math.log(20)));
  p.q_clean=rng.normal(1.9,0.1);
  p.hermia_law=rng.choice(['cake','intermediate','standard','complete'],[0.4,0.3,0.2,0.1]);
  p.K_load=rng.lognormal(Math.log(0.002),0.3);
  p.K_vol=rng.lognormal(Math.log(0.0008),0.3);
  p.eta0=rng.uniform(0.95,0.985); p.eta_end=rng.uniform(0.35,0.6);
  p.V50_part=rng.uniform(1.1,1.6)*RATED_L; p.w_part=rng.uniform(0.05,0.12)*RATED_L;
  p.fines0=rng.uniform(0.2,0.8); p.F_in=rng.normal(800,80);
  p.V50_org=rng.uniform(80,140); p.w_org=rng.uniform(12,30); p.eta_org_end=rng.uniform(0.2,0.4);
  p.V50_cl=rng.uniform(0.95,1.15)*RATED_L;
  p.challenge_ntu=schedule==='aging'?rng.uniform(0.8,1.2):0;
  if(mode==='clog'){
    p.challenge_ntu=Math.max(p.challenge_ntu,1)*rng.uniform(1.5,2.5);
    const Vt=rng.uniform(0.6,1.0)*RATED_L, Rf0=p.dp_clean/p.q_clean, Rs=(p.p_supply-p.dp_clean)/p.q_clean;
    const x=hermiaInv(p.hermia_law,Rs/Rf0+2)-p.K_vol*Vt;
    p.K_load=Math.max(x,0.05)/((p.turb_median*1.1+p.challenge_ntu)*p.eta0*Vt);
  }else if(mode==='bypass'){p.leak_at_L=rng.uniform(0.35,0.65)*RATED_L;p.bypass_frac=rng.uniform(0.3,0.5);p.leak_kind='bypass valve opened'}
  else if(mode==='oring'){p.leak_at_L=rng.uniform(0.35,0.65)*RATED_L;p.bypass_frac=rng.uniform(0.05,0.15);p.leak_kind='O-ring cut'}
  else if(mode==='kaolin_pulse'){p.pulse_at_L=rng.uniform(0.35,0.65)*RATED_L;p.pulse_ntu=rng.uniform(15,25)}
  return p;
}

class Sim{
  constructor(p,s,rng,schedule,start,cid,did,fluor=true){
    Object.assign(this,{p,s,rng,schedule,t:new Date(start),cid,did,fluor});
    this.R_f0=p.dp_clean/p.q_clean; this.R_sys=(p.p_supply-p.dp_clean)/p.q_clean; this.R_up=0.1*this.R_sys; this.R_b=null;
    this.off1=rng.normal(0,s.p_offset_sd); this.off2=rng.normal(0,s.p_offset_sd);
    this.kerr=rng.normal(0,s.flow_kerr_sd); this.toff=rng.normal(0,s.temp_offset_sd);
    this.V=0; this.Vm=0; this.M=0; this.batch=-1; this.dose=0; this.T_base=rng.normal(21,1);
    this.events=[]; this.leakLogged=false; this.pulseLogged=false; this.q0=null; this.stopped=false;
    this.ids=new RNG(Math.floor(rng.random()*1e9)+3);
  }
  get done(){return this.stopped||this.V>=this.p.run_to_L}
  /* full copy of the run state, for undo and rewind */
  snapshot(){
    const o={};for(const k of Object.keys(this)){const v=this[k];
      if(v instanceof RNG)o[k]={a:v.a,sp:v.sp,__rng:1};
      else if(v instanceof Date)o[k]=new Date(v.getTime());
      else if(k==='events')o[k]=v.slice();
      else if(k==='p'||k==='s')o[k]={...v};
      else o[k]=v}
    return o}
  restore(o){for(const k of Object.keys(o)){const v=o[k];
      if(v&&v.__rng){this[k].a=v.a;this[k].sp=v.sp}
      else if(v instanceof Date)this[k]=new Date(v.getTime());
      else if(k==='events')this[k]=v.slice();
      else if(k==='p'||k==='s')this[k]={...v};
      else this[k]=v}}
  leakOn(){const p=this.p;return p.bypass_frac>0&&p.leak_at_L!==null&&this.V>=p.leak_at_L}
  pulseOn(){const p=this.p;return p.pulse_ntu>0&&p.pulse_at_L!==null&&this.V>=p.pulse_at_L&&this.V<p.pulse_at_L+p.pulse_L}
  /* undo a failure in place: close the bypass / fit a new O-ring, or stop the kaolin dose */
  repair(kind){const p=this.p;
    if(kind==='leak'){if(!this.leakOn())return false;const what=p.leak_kind;p.leak_at_L=null;p.bypass_frac=0;this.R_b=null;this.leakLogged=false;
      this.ev('repaired',{what:/bypass/.test(what)?'bypass valve closed':'O-ring replaced',liters:+this.Vm.toFixed(1)});return true}
    if(kind==='pulse'){if(!this.pulseOn())return false;p.pulse_L=Math.max(0,this.V-p.pulse_at_L);this.ev('repaired',{what:'kaolin pulse stopped',liters:+this.Vm.toFixed(1)});return true}
    return false}
  ev(type,detail){this.events.push({id:this.ids.uuid(),cartridge_id:this.cid,ts:this.t.toISOString(),type,detail:JSON.stringify(detail)})}
  env(){
    const h=this.t.getUTCHours()+this.t.getUTCMinutes()/60, r=this.rng;
    if(this.schedule==='household')return [this.p.p_supply+3*Math.sin(2*Math.PI*(h-4)/24)+r.normal(0,1), this.T_base+0.8*Math.sin(2*Math.PI*(h-15)/24)+r.normal(0,0.1)];
    return [this.p.p_supply+r.normal(0,0.8), this.T_base+0.3*Math.sin(this.V/60)+r.normal(0,0.05)];
  }
  influent(){
    const p=this.p,r=this.rng,b=Math.floor(this.V/10);
    if(b!==this.batch){this.batch=b;this.dose=p.challenge_ntu?p.challenge_ntu*r.uniform(0.85,1.15):0}
    let turb=r.lognormal(Math.log(p.turb_median),p.turb_sigma);
    if(r.random()<0.01)turb*=r.uniform(3,8);
    turb+=this.dose;
    const pulse=p.pulse_ntu>0&&p.pulse_at_L!==null&&this.V>=p.pulse_at_L&&this.V<p.pulse_at_L+p.pulse_L;
    if(pulse)turb+=p.pulse_ntu;
    return [turb,Math.max(r.normal(p.F_in,0.05*p.F_in),0),Math.min(Math.max(r.normal(p.cl_in_mean,0.5),0.5),4.8),pulse];
  }
  state(T){
    const p=this.p,mu=muRatio(T),x=p.K_load*this.M+p.K_vol*this.V,rf=hermia(p.hermia_law,x),R_f=this.R_f0*rf*mu;
    const leak=p.bypass_frac>0&&p.leak_at_L!==null&&this.V>=p.leak_at_L;
    if(leak&&this.R_b===null)this.R_b=R_f*(1-p.bypass_frac)/p.bypass_frac;
    const R_eff=leak?1/(1/R_f+1/(this.R_b*mu)):R_f, f=leak?R_eff/(this.R_b*mu):0;
    return {mu,r:rf,R_eff,f,leak,
      eta:p.eta0-(p.eta0-p.eta_end)*logistic((this.V-p.V50_part)/p.w_part),
      eta_org:p.eta_org0-(p.eta_org0-p.eta_org_end)*logistic((this.V-p.V50_org)/p.w_org),
      eta_cl:0.99*(1-logistic((this.V-p.V50_cl)/p.w_cl)),
      fines:p.fines0*Math.exp(-this.V/p.fines_tau)};
  }
  readCell(clay,fines,F,cl,T){
    const s=this.s,r=this.rng,n=s.n_sub;
    const led=(1+s.led_tc*((T+3)-25))*(1+s.led_aging_per_L*this.V), w=Math.exp(-s.foul_per_L*this.V);
    const trT=s.G_trans*led*w*Math.exp(-(s.k_ext_clay*clay+s.k_ext_fines*fines));
    const scT=s.G_scat*led*w*(clay+s.scat_fines*fines)+s.stray*led*(1+2*(1-w));
    const tr=[],sc=[];
    for(let i=0;i<n;i++){
      tr.push(trT+r.normal(0,s.noise_trans));
      let v=scT*(1+r.normal(0,s.rel_noise_scat))+r.normal(0,s.noise_scat);
      const k=r.poisson(s.spike_rate_per_ntu*clay);for(let j=0;j<k;j++)v+=r.exponential(s.spike_size)*led*w;
      sc.push(v);
    }
    const bubble=r.random()<s.p_bubble;
    if(bubble){const i0=r.int(0,n-3),L=r.int(3,9);for(let i=i0;i<Math.min(n,i0+L);i++){sc[i]+=r.uniform(300,1500);tr[i]-=r.uniform(500,3000)}}
    const trc=tr.map(v=>Math.min(Math.max(v,-32768),26200));
    const mean=a=>a.reduce((x,y)=>x+y,0)/a.length, ms=mean(sc);
    const sd=Math.sqrt(sc.reduce((x,y)=>x+(y-ms)**2,0)/(n-1));
    const extra={};
    if(this.fluor)extra.fluor_365=+(s.G_fluor*F/(1+s.ksv_cl*cl)+s.fluor_bg+r.normal(0,s.noise_fluor)).toFixed(1);
    return [{ir_trans:Math.round(mean(trc)),ir_scatter:Math.round(ms),ir_ref:Math.round(s.G_ref*led+r.normal(0,s.noise_ref)),
      scatter_rsd:+(sd/Math.max(ms,1e-6)).toFixed(4)},extra,bubble];
  }
  inject(kind){
    const p=this.p,r=this.rng;
    if(kind==='pulse'){p.pulse_at_L=this.V;p.pulse_ntu=r.uniform(15,25);p.pulse_L=15;this.pulseLogged=false;return true}
    if(p.leak_at_L!==null&&this.V>=p.leak_at_L)return false;
    p.leak_at_L=this.V;p.bypass_frac=kind==='bypass'?r.uniform(0.3,0.5):r.uniform(0.05,0.15);
    p.leak_kind=kind==='bypass'?'bypass valve opened':'O-ring cut';this.R_b=null;this.leakLogged=false;return true;
  }
  step(){
    const p=this.p,s=this.s,r=this.rng;
    const [Ps,T]=this.env(), [tin,Fin,clin,pulse]=this.influent(), st=this.state(T);
    if(st.leak&&!this.leakLogged){this.ev('caused_failure',{what:p.leak_kind,liters:+this.Vm.toFixed(1)});this.leakLogged=true}
    if(pulse&&!this.pulseLogged){this.ev('caused_failure',{what:`kaolin pulse ${p.pulse_ntu.toFixed(0)} NTU for ${p.pulse_L} L`,liters:+this.Vm.toFixed(1)});this.pulseLogged=true}
    const Q=Ps/(this.R_sys*st.mu+st.R_eff), p1=Ps-Q*this.R_up*st.mu, p2=p1-Q*st.R_eff;
    const f=st.f, pass=(1-f)*(1-st.eta)+f;
    const sides=[['before',tin,0,Fin,clin,0],['after',tin*pass,st.fines*(1-f),Fin*((1-f)*(1-st.eta_org)+f),clin*((1-f)*(1-st.eta_cl)+f),20000]];
    const rows=[],truths=[];
    for(const [side,clay,fines,F,cl,dt] of sides){
      const [o,extra,bubble]=this.readCell(clay,fines,F,cl,T), id=this.ids.uuid();
      rows.push({id,cartridge_id:this.cid,ts:new Date(this.t.getTime()+dt).toISOString(),side,liters:+this.Vm.toFixed(2),...o,
        p1:+(p1+this.off1+r.normal(0,s.p_noise)).toFixed(2),p2:+(p2+this.off2+r.normal(0,s.p_noise)).toFixed(2),
        flow:+Math.max(Q*(1+this.kerr)+r.normal(0,s.flow_noise),0).toFixed(3),
        temp:Math.round((T+this.toff)/0.0625)*0.0625,extra:JSON.stringify(extra)});
      truths.push({reading_id:id,cartridge_id:this.cid,side,true_liters:+this.V.toFixed(2),true_turb_ntu:+(clay+fines).toFixed(4),
        true_clay_ntu:+clay.toFixed(4),true_fines_ntu:+fines.toFixed(4),true_fluor:+F.toFixed(1),true_chloramine_ppm:+cl.toFixed(3),
        true_dp_psi:+(p1-p2).toFixed(3),true_flow:+Q.toFixed(3),resistance_factor:+st.r.toFixed(3),captured_load:+this.M.toFixed(2),
        bypass_frac:+f.toFixed(4),bubble,pulse,true_removal_particle:+(1-pass).toFixed(4),
        true_removal_org:+((1-f)*st.eta_org).toFixed(4),true_removal_cl:+((1-f)*st.eta_cl).toFixed(4)});
    }
    truths.forEach(t=>t.state=stateOf(t));
    const dV=r.uniform(5,10);
    this.M+=tin*(1-f)*st.eta*dV; this.V+=dV; this.Vm+=dV*(1+this.kerr);
    this.t=new Date(this.t.getTime()+(this.schedule==='aging'?(dV/Q+1)*60000:dV/Math.max(r.normal(12,4),3)*86400000));
    this.q0=this.q0??Q;
    if(Q<0.3*this.q0){this.stopped=true;this.ev('note',{what:'run stopped, flow below 30% of initial'})}
    return {rows,truths,Q,st};
  }
}
function stateOf(t){
  if(t.bypass_frac>0)return 'bypass';
  if(t.true_removal_particle<0.85)return 'particle_breakthrough';
  if(t.resistance_factor>2)return 'clogging';
  if(t.true_removal_org<0.5)return 'organics_breakthrough';
  return 'healthy';
}
function labelTruth(truths,q0,rated){
  let eol=null;
  for(const t of truths)if(t.side==='after'&&(t.true_removal_particle<0.85||t.true_flow<0.5*q0||t.bypass_frac>0)){eol=t.true_liters;break}
  for(const t of truths){t.eol_liters=eol;t.censored=eol===null;t.liters_left=eol===null?null:+Math.max(eol-t.true_liters,0).toFixed(2);t.pct_of_rated=+(100*t.true_liters/rated).toFixed(1)}
  return eol;
}
function runFleet({n,schedule,households,seed,fluor=true}){
  const rng=new RNG(seed), ids=new RNG(seed+99991), start0=Date.UTC(2026,11,1,15,0);
  const hh=[],dev=[];
  for(let h=0;h<households;h++){const id=ids.uuid();
    hh.push({id,name:schedule==='aging'&&households===1?'Bench rig':`Sim household ${h+1}`,owner:`sim-owner-${h+1}`});
    dev.push({id:ids.uuid(),household_id:id,label:`SIM-${String(h+1).padStart(2,'0')}`,firmware:'sim-0.1'})}
  const carts=[],readings=[],truth=[],events=[],params={},summary=[],next={};
  dev.forEach(d=>next[d.id]=start0);
  for(let i=0;i<n;i++){
    const mode=FLEET_MODES[i%FLEET_MODES.length], d=dev[i%dev.length], cid=ids.uuid(), p=makeParams(rng,mode,schedule);
    const sim=new Sim(p,SENSOR,rng,schedule,next[d.id],cid,d.id,fluor);
    const rows=[],tr=[];
    while(!sim.done){const c=sim.step();rows.push(...c.rows);tr.push(...c.truths)}
    const eol=labelTruth(tr,sim.q0,p.rated_L);
    events.push({id:ids.uuid(),cartridge_id:cid,ts:rows[0].ts,type:'note',detail:JSON.stringify({what:'cartridge installed'})},...sim.events);
    carts.push({id:cid,device_id:d.id,model:'Faucet carbon block (sim)',rated_L:p.rated_L,installed_at:rows[0].ts,removed_at:rows[rows.length-1].ts});
    readings.push(...rows); truth.push(...tr);
    params[cid]={index:i,device:d.label,...p};
    summary.push({i,cid,mode,device:d.label,dp:p.dp_clean,law:p.hermia_law,eol,n:rows.length,maxL:rows[rows.length-1].liters});
    next[d.id]=sim.t.getTime()+(schedule==='aging'?2:24)*3600000;
  }
  return {tables:{households:hh,devices:dev,cartridges:carts,readings,events,truth},params:{seed,schedule,sensor:SENSOR,cartridges:params},summary};
}
const COLS={households:['id','name','owner'],devices:['id','household_id','label','firmware'],
  cartridges:['id','device_id','model','rated_L','installed_at','removed_at'],
  readings:['id','cartridge_id','ts','side','liters','ir_trans','ir_scatter','ir_ref','scatter_rsd','p1','p2','flow','temp','extra'],
  events:['id','cartridge_id','ts','type','detail']};
function toCSV(rows,cols){
  cols=cols||Object.keys(rows[0]||{});
  const q=v=>{if(v===null||v===undefined)return '';const s=String(v);return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  return cols.join(',')+'\n'+rows.map(r=>cols.map(c=>q(r[c])).join(',')).join('\n')+'\n';
}


export { RNG, makeParams, Sim, SENSOR, RATED_L, stateOf }
