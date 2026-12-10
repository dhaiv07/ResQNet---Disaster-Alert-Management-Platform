export type ReviewRole = "coordinator" | "citizen";
export const roleFromAppMetadata = (value: unknown): ReviewRole => value === "coordinator" ? "coordinator" : "citizen";
export function mayWrite(mode: string, action: unknown, role: ReviewRole): boolean {
  if (mode === "demo") return true;
  if (action === "report" || action === "weather") return true;
  return role === "coordinator";
}
export const outcomes = ["Corroborated", "Unverified", "Contradicted"] as const;
export type ReviewOutcome = typeof outcomes[number];
export function validOutcome(value: unknown): value is ReviewOutcome {
  return outcomes.some(o => o === value);
}
export type ReportHistory = { total: number; corroborated: number; contradicted: number; unverified: number };
export function summarizeHistory<T extends {id:string; reporterId?:string; review?:{outcome:ReviewOutcome}}>(incidents:T[], current:T): ReportHistory | null {
  if (!current.reporterId) return null;
  const previous = incidents.filter(i => i.id !== current.id && i.reporterId === current.reporterId);
  return {total:previous.length, corroborated:previous.filter(i=>i.review?.outcome==="Corroborated").length, contradicted:previous.filter(i=>i.review?.outcome==="Contradicted").length, unverified:previous.filter(i=>!i.review || i.review.outcome==="Unverified").length};
}
