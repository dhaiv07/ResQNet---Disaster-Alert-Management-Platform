type Tree={left:number[];right:number[];feature:number[];threshold:number[];count:number[]};
export type District={lat:number;lon:number;trees:Tree[];max_samples:number;offset:number;train_rows:number;test_rows:number;test_anomaly_rate:number;recent_rows:number;recent_anomaly_rate:number};
export type Model={districts:Record<string,District>};
function c(n:number){return n<=1?0:n===2?1:2*(Math.log(n-1)+0.5772156649)-2*(n-1)/n}
export function score(d:District,x:number[]){
 const depth=d.trees.reduce((sum,t)=>{let i=0,h=0;while(t.left[i]!==-1){i=Math.fround(x[t.feature[i]])<=t.threshold[i]?t.left[i]:t.right[i];h++}return sum+h+c(t.count[i])},0)/d.trees.length;
 return Math.pow(2,-depth/c(d.max_samples));
}
