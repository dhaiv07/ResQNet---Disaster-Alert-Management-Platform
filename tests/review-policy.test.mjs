import {test} from "node:test";
import assert from "node:assert/strict";
import {mayWrite,roleFromAppMetadata,validOutcome,summarizeHistory} from "../lib/review-policy.ts";
test("live operational changes require server-managed coordinator role",()=>{
 for(const action of ["assign","resolve","alert","stock","team","transfer","transfer-all","review-incident"]) {
  assert.equal(mayWrite("live",action,"citizen"),false);
  assert.equal(mayWrite("live",action,"coordinator"),true);
  assert.equal(mayWrite("demo",action,"citizen"),true);
 }
 assert.equal(mayWrite("live","report","citizen"),true);
 assert.equal(mayWrite("live","weather","citizen"),true);
 assert.equal(roleFromAppMetadata(undefined),"citizen");
 assert.equal(roleFromAppMetadata("admin"),"citizen");
 assert.equal(roleFromAppMetadata("coordinator"),"coordinator");
});
test("history counts only same-account other reports and separates unknown outcomes",()=>{
 const current={id:"4",reporterId:"a"};
 const rows=[current,{id:"1",reporterId:"a",review:{outcome:"Corroborated"}},{id:"2",reporterId:"a",review:{outcome:"Contradicted"}},{id:"3",reporterId:"a"},{id:"5",reporterId:"b"}];
 assert.deepEqual(summarizeHistory(rows,current),{total:3,corroborated:1,contradicted:1,unverified:1});
 assert.equal(summarizeHistory(rows,{id:"legacy"}),null);
 assert.equal(validOutcome("Fake"),false);
 assert.equal(validOutcome("Unverified"),true);
});
