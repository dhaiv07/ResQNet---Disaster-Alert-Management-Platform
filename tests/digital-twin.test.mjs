import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import ts from "typescript";
function load(path,requires={}){
 const source=readFileSync(new URL(path,import.meta.url),"utf8");
 const out=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const module={exports:{}};
 new Function("require","module","exports",out)(name=>{if(!(name in requires))throw Error("Unexpected import "+name);return requires[name]},module,module.exports);
 return module.exports;
}
const response=load("../lib/response.ts");
const {simulate,defaults,HOURS}=load("../lib/digital-twin.ts",{"./response":response});
test("deterministic 25-frame exercise and no-response comparison",()=>{
 const a=simulate(defaults),b=simulate(defaults,false);
 assert.deepEqual(a,simulate(defaults));
 assert.equal(a.length,HOURS+1);
 assert.equal(a.at(-1).hour,24);
 for(let i=0;i<a.length;i++){
  assert.equal(a[i].reported,b[i].reported);
  assert.equal(a[i].reported,a[i].waiting+a[i].assigned+a[i].resolved);
  assert.equal(b[i].waiting,b[i].reported);
  assert.equal(b[i].resolved,0);
  assert.equal(b[i].delivered,0);
  assert.equal(a[i].districts.length,20);
  assert.ok(a[i].shortfall>=0);
 }
 assert.ok(a.at(-1).resolved>0);
});
test("all hazards, districts and boundary inputs preserve accounting",()=>{
 for(const district of response.districts)for(const hazard of ["Flood","Earthquake","Landslide","Snow"]){
  const frames=simulate({...defaults,district,hazard,intensity:100,reach:120,delay:12,teams:1,stock:25});
  for(const f of frames){
   assert.equal(f.reported,f.waiting+f.assigned+f.resolved);
   assert.ok(f.districts.every(d=>d.shortfall>=0&&d.people===d.waiting+d.assigned+d.resolved));
   assert.ok(f.transfers.every(m=>m.qty>0&&m.from!==m.to));
   if(f.hour<12){assert.equal(f.assigned,0);assert.equal(f.resolved,0);assert.equal(f.delivered,0);}
  }
 }
});
test("input validation and no mutation of scenario",()=>{
 const c={...defaults};
 simulate(c);
 assert.deepEqual(c,defaults);
 for(const patch of [{district:"Unknown"},{hazard:"Unknown"},{delay:-1},{teams:0},{stock:Infinity},{reach:0}])assert.throws(()=>simulate({...defaults,...patch}));
});

const {strategyCandidates,strategyCost,evaluateStrategy,rankStrategies,strategyDefaults}=load("../lib/digital-twin.ts",{"./response":response});
test("grid search respects resource and abstract budget constraints",()=>{
 const candidates=strategyCandidates(defaults,strategyDefaults);
 assert.ok(candidates.length>1);
 assert.equal(new Set(candidates.map(c=>JSON.stringify(c))).size,candidates.length);
 for(const c of candidates){assert.ok(c.teams<=12&&c.stock<=150&&c.delay>=0&&c.delay<=6&&strategyCost(c)<=24);assert.equal(c.district,defaults.district);assert.equal(c.hazard,defaults.hazard);assert.equal(c.intensity,defaults.intensity);assert.equal(c.reach,defaults.reach);}
 assert.deepEqual(strategyCandidates(defaults,{...strategyDefaults,budget:1}),[]);
 assert.throws(()=>strategyCandidates(defaults,{...strategyDefaults,minDelay:9,maxDelay:6}));
});
test("strategy outcomes match actual final frame and deterministic ranking",()=>{
 const candidates=strategyCandidates(defaults,{maxTeams:5,maxStock:75,minDelay:0,maxDelay:3,budget:20});
 const ranked=rankStrategies(candidates.map(evaluateStrategy));
 assert.ok(ranked.length>1&&ranked[0].pareto);
 assert.deepEqual(ranked,rankStrategies([...candidates].reverse().map(evaluateStrategy)));
 for(const s of ranked){const final=simulate(s.config)[HOURS];assert.equal(s.completed,final.resolved);assert.equal(s.unmet,final.shortfall);assert.equal(s.pending,final.waiting+final.assigned);assert.equal(s.completed+s.pending,s.reported);}
 for(const s of ranked){const dominated=ranked.some(a=>a.completed>=s.completed&&a.unmet<=s.unmet&&a.cost<=s.cost&&(a.completed>s.completed||a.unmet<s.unmet||a.cost<s.cost));assert.equal(s.pareto,!dominated);}
 for(let i=1;i<ranked.length;i++){const a=ranked[i-1],b=ranked[i];assert.ok(a.completed>b.completed||a.completed===b.completed&&(a.unmet<b.unmet||a.unmet===b.unmet&&a.cost<=b.cost));}
});
