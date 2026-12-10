import assert from "node:assert/strict";
import {test} from "node:test";
import {incidentEvidence, requiresEvidenceReview, validReviewNote} from "../lib/incident-verification.ts";
const now=Date.parse("2026-12-08T10:00:00Z");
const incident={id:"A",title:"Flood near river",details:"Water on road",district:"Jammu",kind:"Flood",source:"Citizen report",at:now,status:"Open",severity:"High",people:5};
const state={incidents:[incident],warnings:[],weatherAt:now,weatherStatus:"Connected to NDMA SACHET"};
const warning={district:"Jammu",title:"Heavy rainfall",issued:now-1000,expires:now+1000};
test("no warning is not rejection and missing location is not suspicious",()=>{
 const rows=incidentEvidence(incident,state,now);
 assert.equal(rows[0].status,"No match");assert.equal(rows[1].status,"Not provided");
 assert.match(rows[0].detail,/does not disprove/);
});
test("relevant fresh district warning is context only",()=>{
 const rows=incidentEvidence(incident,{...state,warnings:[warning]},now);
 assert.equal(rows[0].status,"Supporting context");assert.match(rows[0].detail,/not proof/);
 for(const w of [{...warning,district:"Srinagar"},{...warning,expires:now},{...warning,title:"Fog"}])
  assert.equal(incidentEvidence(incident,{...state,warnings:[w]},now)[0].status,"No match");
 assert.equal(incidentEvidence(incident,{...state,weatherAt:now-900001,warnings:[warning]},now)[0].status,"Unavailable");
 assert.equal(incidentEvidence(incident,{...state,weatherStatus:"Feed unavailable",warnings:[warning]},now)[0].status,"Unavailable");
});
test("duplicate reports flagged for review, not rejected",()=>{
 const other={...incident,id:"B",title:"FLOOD near river!",at:now-1000};
 assert.equal(incidentEvidence(incident,{...state,incidents:[incident,other]},now).at(-1).status,"Review needed");
 assert.equal(incidentEvidence(incident,{...state,incidents:[incident,{...other,at:now-90000000}]},now).at(-1).status,"No match");
});
test("earthquake evidence only within time and district",()=>{
 const eq={...incident,kind:"Earthquake"};
 const s={...state,seismicStatus:"Connected to the USGS earthquake catalogue.",earthquakes:[{district:"Jammu",at:now-1000}]};
 assert.equal(incidentEvidence(eq,s,now)[0].status,"Supporting context");
 assert.equal(incidentEvidence(eq,{...s,earthquakes:[{district:"Jammu",at:now-7*3600000}]},now)[0].status,"No match");
});
test("live citizen assignment needs review rationale, exercise does not",()=>{
 assert.equal(requiresEvidenceReview(incident,"live"),true);assert.equal(requiresEvidenceReview(incident,"demo"),false);
 assert.equal(validReviewNote(" "),false);assert.equal(validReviewNote("x".repeat(601)),false);
 assert.equal(validReviewNote("Urgent response pending corroboration"),true);
});
