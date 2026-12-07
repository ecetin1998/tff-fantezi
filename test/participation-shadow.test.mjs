import test from 'node:test';
import assert from 'node:assert/strict';
import {fitParticipation,calibrateParticipation,measure} from '../scripts/audit_frozen_participation_calibration.mjs';
const r={snapshotAt:'2026-01-01T00:00:00Z',kickoff:'2026-01-02T00:00:00Z',actualAvailableAt:'2026-01-03T00:00:00Z',actualMinutes:30,actualPoints:2,minutes:30,xi:.30,appearance:.6,position:'MID',bins:[[-1,.1],[0,.5],[1,.15],[2,.25]]};
test('rejects later actuals and post-kickoff snapshots',()=>{
  assert.throws(()=>fitParticipation([r],{cutoff:'2026-01-02T00:00:00Z'}),/future leakage/);
  assert.throws(()=>fitParticipation([{...r,snapshotAt:r.kickoff}],{cutoff:'2026-01-04T00:00:00Z'}),/future leakage/);
});
test('calibration preserves total mass and leaves conditional score ratios unchanged',()=>{
  const c=calibrateParticipation(r,[.3,0,0,0,0,0,0,0]);
  assert.ok(c.applied);
  assert.ok(Math.abs(c.bins.reduce((s,x)=>s+x[1],0)-1)<1e-10);
  assert.ok(Math.abs(c.bins[2][1]/c.bins[3][1]-.15/.25)<1e-10);
  assert.ok(c.appearance>r.appearance);
});
test('keeps hard zeros, missing zero-bin provenance, and accurate point masses',()=>{
  const z={...r,appearance:0,xi:0,minutes:0,bins:[[0,1]]};
  assert.equal(calibrateParticipation(z,[.3,0,0,0,0,0,0,0]).applied,false);
  const noEvidence={...r,bins:[[0,.2],[1,.8]]};
  assert.equal(calibrateParticipation(noEvidence,[.3,0,0,0,0,0,0,0]).applied,false);
  assert.equal(measure([{...r,bins:[[2,1]]}],x=>x).crps,0);
});
