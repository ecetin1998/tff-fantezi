// Shadow calibration helper. Resample a whole fixture scenario, never a single player's outcome.
export const JOINT_SCORELINE_RESAMPLE_VERSION='joint-scoreline-resample-v3';
export function scorelineRepeatCounts(scorelineKeys, logWeights, phaseSeed=0){
 if(scorelineKeys.length!==logWeights.length||!scorelineKeys.length)throw Error('Missing paired scenarios');
 if(!Number.isInteger(phaseSeed))throw Error('Invalid seed');
 const counts=new Map(), masses=new Map(), w=new Float64Array(logWeights.length),out=new Uint32Array(logWeights.length);
 for(let i=0;i<w.length;i++){
   const key=scorelineKeys[i],v=logWeights[i];
   if(!Number.isInteger(key)||key<0||key>4095||!Number.isFinite(v))throw Error('Invalid scoreline weight');
   w[i]=Math.exp(Math.max(-.9,Math.min(.9,v)));
   counts.set(key,(counts.get(key)||0)+1);
   masses.set(key,(masses.get(key)||0)+w[i]);
 }
 const cum=new Map(), reps=new Map();
 // Decorrelate systematic draws from the engine's draw order without moving rows across scorelines.
 const perm=Uint32Array.from({length:w.length},(_,i)=>i);
 const hashed=i=>{
   let x=(i+1+Math.imul(phaseSeed,0x9e3779b9))>>>0;
   x=Math.imul(x^(x>>>16),0x21f0aaad)>>>0;
   x=Math.imul(x^(x>>>15),0x735a2d97)>>>0;
   return (x^(x>>>15))>>>0;
 };
 const orderKey=perm.map(hashed);
 perm.sort((a,b)=>orderKey[a]-orderKey[b]||a-b);
 let sumSquares=0;
 for(const i of perm){
   const k=scorelineKeys[i],n=counts.get(k);
   const x=w[i]*n/masses.get(k);
   sumSquares+=x*x;
   const total=(cum.get(k)||0)+x;
   const phase=(((Math.imul(k+151,2654435761)>>>0)^Math.imul(phaseSeed+51,2246822519))>>>0)/4294967296;
   const until=Math.min(n,Math.max(0,Math.floor(total+1-phase)));
   const last=reps.get(k)||0;
   if(until<last)throw Error('Nonmonotone resampling');
   out[i]=until-last;
   cum.set(k,total);reps.set(k,until);
 }
 for(const [k,n] of counts)if(reps.get(k)!==n)throw Error('Scoreline count changed');
 const ess=w.length/sumSquares;
 if(!Number.isFinite(ess)||ess<=0||ess>1+1e-10)throw Error('Invalid effective draws');
 return {repeats:out,effectiveFraction:Math.min(1,ess)};
}

/**
 * Tilt complete, valid scenarios toward a pre-match player model. Scoreline
 * counts are held fixed; every count refers to the same whole-match row.
 * Points/minutes are flattened in row-major draw-player order.
 */
export function calibrateFixtureScenarios({keys,points,minutes,players,pointDelta,minuteDelta,seed}){
 const size=keys.length;
 if(!Number.isInteger(players)||players<1||players>70||size<2||size>50000||
    points.length!==size*players||minutes.length!==points.length||
    pointDelta.length!==players||minuteDelta.length!==players)throw Error('Invalid fixture matrix');
 const n=players, f0=new Float64Array(n),m0=new Float64Array(n),counts=new Float64Array(4096);
 for(let d=0;d<size;d++){
  const key=keys[d];if(!Number.isInteger(key)||key<0||key>=counts.length)throw Error('Invalid scoreline');
  counts[key]++;
  for(let j=0;j<n;j++){
   const k=d*n+j,p=points[k],m=minutes[k];
   if(!Number.isInteger(p)||!Number.isInteger(m)||m<0||m>90||p< -40||p>215)
    throw Error('Invalid simulated scenario');
   f0[j]+=p;m0[j]+=m;
  }
 }
 const targetF=new Float64Array(n),targetM=new Float64Array(n);
 for(let j=0;j<n;j++){
  if(!Number.isFinite(pointDelta[j])||Math.abs(pointDelta[j])>4||!Number.isFinite(minuteDelta[j])||Math.abs(minuteDelta[j])>30)throw Error('Invalid prior delta');
  f0[j]/=size;m0[j]/=size;
  targetF[j]=f0[j]+.65*pointDelta[j];targetM[j]=m0[j]+.65*minuteDelta[j];
 }
 const fpW=new Float64Array(n),minW=new Float64Array(n),F=new Float64Array(n),M=new Float64Array(n);
 const weights=new Float64Array(size), log=new Float64Array(size), mass=new Float64Array(counts.length);
 const clip=(x,k)=>Math.min(k,Math.max(-k,x));
 for(let step=0;step<26;step++){
  mass.fill(0);F.fill(0);M.fill(0);
  for(let d=0;d<size;d++){
   const i=d*n;let z=0;
   for(let j=0;j<n;j++)z+=fpW[j]*(points[i+j]-f0[j])/4+minW[j]*(minutes[i+j]-m0[j])/32;
   log[d]=clip(z,.9);weights[d]=Math.exp(log[d]);mass[keys[d]]+=weights[d];
  }
  if(step===25)break;
  for(let d=0;d<size;d++){
   const i=d*n,k=keys[d],w=weights[d]*counts[k]/mass[k];
   for(let j=0;j<n;j++){F[j]+=w*points[i+j];M[j]+=w*minutes[i+j];}
  }
  for(let j=0;j<n;j++){
   fpW[j]=clip(.985*fpW[j]+.32*(targetF[j]-F[j]/size)/4,.55);
   minW[j]=clip(.985*minW[j]+.32*(targetM[j]-M[j]/size)/32,.55);
  }
 }
 const out=scorelineRepeatCounts(keys,log,seed);
 if(out.effectiveFraction<.72)throw Error('Effective scenario pool too small');
 return out;
}

