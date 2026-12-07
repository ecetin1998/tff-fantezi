#!/usr/bin/env node
// Read-only historical evaluation. Never imported by the live model or optimizer.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const prob=x=>Math.max(.001,Math.min(.999,x));
const odds=p=>Math.log(prob(p)/(1-prob(p)));
const sigmoid=x=>1/(1+Math.exp(-x));
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const features=r=>[1,odds(r.appearance)/3,3*(r.minutes/90-r.appearance*.6),r.xi-r.appearance,
  ...['GK','DEF','MID','FWD'].map(p=>Number(r.position===p))];
export const MODEL_ID='participation-offset-logistic-shadow-v1';

export function fitParticipation(rows,{cutoff,penalty=.04}={}){
  const t=Date.parse(cutoff);
  if(!Number.isFinite(t)||!Number.isFinite(penalty)||penalty<=0) throw Error('Invalid cutoff or regularization');
  for(const row of rows){
    const f=Date.parse(row.snapshotAt),k=Date.parse(row.kickoff),a=Date.parse(row.actualAvailableAt);
    if(![f,k,a].every(Number.isFinite)||!(f<k&&k<=a&&a<t)||!Number.isInteger(row.actualMinutes)||
       row.actualMinutes<0||row.actualMinutes>130||!validFeatures(row)) throw Error('Invalid training row or future leakage');
  }
  const eligible=rows.filter(r=>r.appearance>.005 && r.appearance<.995);
  if(eligible.length<150)throw Error('Insufficient eligible prior observations');
  const prepared=eligible.map(r=>({x:features(r),offset:odds(r.appearance),y:Number(r.actualMinutes>0)}));
  let weights=Array(8).fill(0);
  for(let step=0;step<550;step++){
    const gradient=weights.map(v=>penalty*v);
    for(const {x,offset,y} of prepared){
      const error=(sigmoid(offset+dot(x,weights))-y)/prepared.length;
      for(let i=0;i<x.length;i++)gradient[i]+=error*x[i];
    }
    weights=weights.map((v,i)=>v-.3*gradient[i]);
  }
  return weights;
}
function validFeatures(r){
  return ['GK','DEF','MID','FWD'].includes(r.position) && [r.appearance,r.xi,r.minutes].every(Number.isFinite) &&
    r.appearance>=0 && r.appearance<=1 && r.xi>=0 && r.xi<=1 && r.minutes>=0 && r.minutes<=100;
}

export function calibrateParticipation(row,weights){
  if(!validFeatures(row)||weights?.length!==8||!weights.every(Number.isFinite))throw Error('Invalid prediction input');
  const bins=row.bins;
  if(!Array.isArray(bins)||!bins.length||
     bins.some((x,i)=>!Array.isArray(x)||x.length!==2||!Number.isInteger(x[0])||!Number.isFinite(x[1])||x[1]<=0||(i>0&&bins[i-1][0]>=x[0]))||
     Math.abs(bins.reduce((s,x)=>s+x[1],0)-1)>1e-8)throw Error('Invalid frozen score distribution');
  const baseline={bins,appearance:row.appearance,minutes:row.minutes,applied:false};
  if(row.appearance<=.005||row.appearance>=.995)return baseline;
  const zeroMass=bins.find(x=>x[0]===0)?.[1]??0;
  const nonappearance=Math.min(1-row.appearance,zeroMass);
  if(Math.abs(nonappearance-(1-row.appearance))>.002||nonappearance>=1)return baseline;
  const appearance=sigmoid(odds(row.appearance)+dot(features(row),weights));
  const multiplier=appearance/(1-nonappearance);
  const recalibrated=bins.map(([score,p])=>[score,(p-(score===0?nonappearance:0))*multiplier+(score===0?1-appearance:0)]);
  return {bins:recalibrated,appearance,minutes:row.minutes*appearance/row.appearance,applied:true};
}

export function measure(rows,predict){
  let n=0,crps=0,mae=0,mse=0,minutesMae=0,appearanceBrier=0;
  for(const row of rows){
    if(!Number.isInteger(row.actualPoints)||!Number.isInteger(row.actualMinutes))throw Error('Evaluation actuals missing');
    const r=predict(row),mean=r.bins.reduce((s,[x,p])=>s+x*p,0);
    const lo=Math.min(row.actualPoints,r.bins[0][0]),hi=Math.max(row.actualPoints,r.bins.at(-1)[0]);
    let j=0,cdf=0;
    for(let x=lo;x<hi;x++){
      if(r.bins[j]?.[0]===x)cdf+=r.bins[j++][1];
      crps+=(cdf-Number(x>=row.actualPoints))**2;
    }
    const delta=mean-row.actualPoints;
    mae+=Math.abs(delta);mse+=delta**2;minutesMae+=Math.abs(r.minutes-row.actualMinutes);
    appearanceBrier+=(r.appearance-Number(row.actualMinutes>0))**2;
    n++;
  }
  if(!n)throw Error('No evaluation observations');
  return {n,crps:crps/n,mae:mae/n,rmse:Math.sqrt(mse/n),minutesMae:minutesMae/n,appearanceBrier:appearanceBrier/n};
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  // JSON input contains separately exported frozen and actual data. Leaves DB and site untouched.
  const {training,evaluation,cutoff}=JSON.parse(readFileSync(process.argv[2],'utf8'));
  if(!evaluation?.every(r=>Date.parse(cutoff)<=Date.parse(r.snapshotAt)&&Date.parse(r.snapshotAt)<Date.parse(r.kickoff)))throw Error('Evaluation snapshot is not eligible');
  const weights=fitParticipation(training,{cutoff});
  const base=r=>r, candidate=r=>calibrateParticipation(r,weights);
  const all={baseline:measure(evaluation,base),candidate:measure(evaluation,candidate)};
  const played=evaluation.filter(r=>r.actualMinutes>0);
  const participating={baseline:measure(played,base),candidate:measure(played,candidate)};
  const promote=all.candidate.crps<all.baseline.crps &&
    all.candidate.mae<=all.baseline.mae && all.candidate.minutesMae<=all.baseline.minutesMae &&
    participating.candidate.mae<=participating.baseline.mae;
  console.log(JSON.stringify({model:MODEL_ID,cutoff,all,participating,explicitlyNotDeployed:true,clearsInitialMetricThresholds:promote},null,2));
}
