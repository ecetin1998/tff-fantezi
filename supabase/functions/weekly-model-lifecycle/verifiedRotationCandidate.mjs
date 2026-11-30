/**
 * Shadow candidate: verified match-by-match role and substitution evidence.
 * A role is a conditional lineup-selection weight, not an XI probability.
 * Missing squad rows are UNKNOWN, not unused substitutes. The caller must
 * reconcile final minutes with a completed provider box and current club.
 * Never apply to an injury/suspension/official role override.
 */
const stamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?Date.parse(v):null
export function verifiedRotationCandidate({baselineRole,baselineBench,availability,targetWeek,cutoffAt,history=[],officialOverride=false}={}){
  const original={role:Number(baselineRole),bench:Number(baselineBench),reason:'unchanged',weeks:[]}
  const w=Number(targetWeek),cutoff=stamp(cutoffAt)
  if(officialOverride||!(Number(availability)>=.8)||!Number.isInteger(w)||cutoff===null||
     !Number.isFinite(original.role)||original.role<=0||original.role>=1||
     !Number.isFinite(original.bench)||original.bench<0)return original
  const h=history.filter(r=>r?.verified===true&&Number.isInteger(Number(r.w))&&
    Number(r.w)>=w-4&&Number(r.w)<w&&typeof r.started==='boolean'&&
    r.min!=null&&Number.isFinite(Number(r.min))&&Number(r.min)>=0&&Number(r.min)<=90&&
    stamp(r.observed_at)!==null&&stamp(r.observed_at)<cutoff).sort((a,b)=>Number(b.w)-Number(a.w))
  if(h.length<3||new Set(h.map(r=>Number(r.w))).size!==h.length||
     Number(h[0].w)!==w-1||Number(h[1].w)!==w-2)return original
  const starts=h.filter(r=>r.started&&Number(r.min)>=45).length
  const unused=h.filter(r=>!r.started&&Number(r.min)===0).length
  const subs=h.filter(r=>!r.started&&Number(r.min)>0).length
  const weeks=h.map(r=>Number(r.w))
  if(starts>=3&&h.slice(0,2).every(r=>r.started&&Number(r.min)>=45))
    return {...original,role:Math.max(original.role,starts===4?.92:.80),reason:'verified_recent_starter',weeks}
  if(unused===h.length&&unused>=3)
    return {...original,role:Math.min(original.role,.035),bench:Math.max(.005,original.bench*.15),reason:'verified_unused_bench',weeks}
  if(subs>=2&&h.slice(0,2).some(r=>!r.started&&Number(r.min)>0))
    return {...original,bench:Math.max(original.bench,.6+subs*.5),reason:'verified_rotation_sub',weeks}
  return original
}
