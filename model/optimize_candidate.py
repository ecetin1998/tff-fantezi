"""Optimize a staged Scout squad from a reviewed player JSON snapshot.

Input is a JSON array with id, team, position, price, xfp, p90, xi, minutes,
availability. No database writes are performed here.
"""
import json
import sys
import numpy as np
from scipy.optimize import milp, Bounds, LinearConstraint
from scipy.sparse import coo_matrix
from optimizer_rules import AGGRESSIVE_MAX_OVERLAP, AGGRESSIVE_MIN_OVERLAP, AGGRESSIVE_XFP_FLOOR, BUDGET, MAX_PER_CLUB, SQUAD_LIMITS, XI_BOUNDS, captain_metric, cheap_bench_tiebreak, formation_of, lineup_metric, metric_scale, best_bench_order


def solve(players, alternative=False, reference_xi=None, reference_xfp=None, max_defensive_stack_per_team=2):
    eligible = [p for p in players if p['availability'] >= .8 and p['price'] > 0]
    n = len(eligible)
    ids = [p['id'] for p in eligible]
    scale = metric_scale(eligible)
    reference_ids=set(reference_xi or [])
    pos = ['GK', 'DEF', 'MID', 'FWD']
    ub = np.ones(3*n)
    for i, p in enumerate(eligible):
        if p['xi'] < .5 or p['minutes'] < 40:
            ub[i] = 0
    c = np.zeros(3*n)
    for i, p in enumerate(eligible):
        base = lineup_metric(p, alternative, scale)
        bench_cost = cheap_bench_tiebreak(p)
        # xi and squad are both 1 for starters, so the tiny price tie-break
        # cancels for starters and applies only to true bench players.
        c[i] = -base - bench_cost
        c[n+i] = bench_cost
        c[2*n+i] = -captain_metric(p, alternative, scale)
        if p['position']=='GK':
            ub[2*n+i] = 0
    rr, cc, dd, lo, hi = [], [], [], [], []
    def add(terms, lower, upper):
        row = len(lo)
        for col, val in terms:
            rr.append(row); cc.append(col); dd.append(val)
        lo.append(lower); hi.append(upper)
    add([(i,1) for i in range(n)],11,11)
    add([(n+i,1) for i in range(n)],15,15)
    add([(2*n+i,1) for i in range(n)],1,1)
    add([(n+i,p['price']) for i,p in enumerate(eligible)],0,BUDGET)
    for position, amount in SQUAD_LIMITS.items():
        xi_min,xi_max=XI_BOUNDS[position]
        ix=[i for i,p in enumerate(eligible) if p['position']==position]
        add([(n+i,1) for i in ix],amount,amount)
        add([(i,1) for i in ix],xi_min,xi_max)
    for team in sorted({p['team'] for p in eligible}):
        ix=[i for i,p in enumerate(eligible) if p['team']==team]
        add([(n+i,1) for i in ix],0,MAX_PER_CLUB)
        add([(i,1) for i in ix if eligible[i]['position'] in ('GK','DEF')],0,max_defensive_stack_per_team)
    if alternative and reference_ids:
        add([(i,1) for i,p in enumerate(eligible) if p['id'] in reference_ids],AGGRESSIVE_MIN_OVERLAP,AGGRESSIVE_MAX_OVERLAP)
        add([(i,float(p['xfp'])) for i,p in enumerate(eligible)],float(reference_xfp or 0)*AGGRESSIVE_XFP_FLOOR,np.inf)
    for i in range(n):
        add([(i,1),(n+i,-1)],-np.inf,0)
        add([(2*n+i,1),(i,-1)],-np.inf,0)
    A=coo_matrix((dd,(rr,cc)),shape=(len(lo),3*n)).tocsr()
    result=milp(c,integrality=np.ones(3*n),bounds=Bounds(0,ub),constraints=LinearConstraint(A,lo,hi),options={'time_limit':60,'mip_rel_gap':.003})
    if not result.success or result.x is None:
        raise RuntimeError('Optimizer did not reach a valid optimum: '+str(result.message))
    xi=[p for i,p in enumerate(eligible) if result.x[i]>.5]
    raw_squad=[p for i,p in enumerate(eligible) if result.x[n+i]>.5]
    cap=next(p for i,p in enumerate(eligible) if result.x[2*n+i]>.5)
    if len(xi)!=11 or len(raw_squad)!=15: raise RuntimeError('Invalid squad size')
    formation=formation_of(xi)
    if not formation: raise RuntimeError('Invalid starting formation')
    # Lock every starter and captain bit. Maximize bench xFP to six
    # decimals, then minimize cost in cents (never more than the budget).
    lower=np.zeros(3*n)
    for block in (slice(0,n),slice(2*n,3*n)):
        lower[block]=ub[block]=np.rint(result.x[block])
    c.fill(0)
    for i,p in enumerate(eligible):
        c[n+i]=round(p['price']*100)-round(p['xfp']*1_000_000)*(BUDGET*100+1)
    final=milp(c,integrality=np.ones(3*n),bounds=Bounds(lower,ub),
               constraints=LinearConstraint(A,lo,hi),options={'time_limit':60,'mip_rel_gap':0})
    if not final.success:
        raise RuntimeError(final.message)
    raw_bench=[p for i,p in enumerate(eligible) if final.x[n+i]>.5 and p not in xi]
    bench,autosub_ev=best_bench_order(xi,raw_bench)
    squad=xi+bench
    return {'variant':'alternative' if alternative else 'recommended','xi':[p['id'] for p in xi],
            'bench':[p['id'] for p in bench], 'captain':cap['id'],
            'budget':round(sum(p['price'] for p in squad),2),
            'xi_xfp':round(sum(p['xfp'] for p in xi),3),
            'xi_xfp_with_captain':round(sum(p['xfp'] for p in xi)+cap['xfp'],3),
            'autosub_ev':round(autosub_ev,3),
            'objective_xfp':round(sum(p['xfp'] for p in xi)+cap['xfp']+autosub_ev,3),
            'formation':formation,
            'solver':result.message}

if __name__=='__main__':
    with open(sys.argv[1],encoding='utf8') as f: players=json.load(f)
    main=solve(players)
    alt=solve(players,True,main['xi'],main['xi_xfp'])
    print(json.dumps([main,alt],ensure_ascii=False))
