import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {score} from "../../app/anomaly/inference.ts";
const model=JSON.parse(readFileSync("public/anomaly-model.json","utf8"));
const cases=JSON.parse(readFileSync("ml/anomaly/parity-cases.json","utf8"));
assert.equal(Object.keys(model.districts).length,20);
assert.equal(cases.length,460);
let maxError=0;
for(const c of cases){
 const d=model.districts[c.district];
 const s=score(d,c.inputs);
 const error=Math.abs(s-c.score);
 maxError=Math.max(maxError,error);
 assert.ok(error<1e-9,JSON.stringify({district:c.district,inputs:c.inputs,actual:s,expected:c.score}));
 assert.equal(s> -d.offset,c.anomaly);
}
console.log("PASS: "+cases.length+" cases; maximum score error "+maxError);
