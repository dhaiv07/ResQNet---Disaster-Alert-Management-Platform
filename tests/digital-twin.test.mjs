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
