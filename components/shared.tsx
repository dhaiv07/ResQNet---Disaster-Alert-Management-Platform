import {
  Waves,
  Activity,
  MountainSnow,
  HeartPulse,
  CloudSnow,
  Package,
  TriangleAlert,
  Users,
  CloudLightning,
  Boxes,
  MapPin,
} from "lucide-react";
import type { Category, Level } from "../lib/response";
export const hazardIcons = {
  Flood: Waves,
  Earthquake: Activity,
  Landslide: MountainSnow,
  Medical: HeartPulse,
  Snow: CloudSnow,
  Supply: Package,
};
export const statIcons = {
  incidents: TriangleAlert,
  teams: Users,
  stock: Boxes,
  weather: CloudLightning,
};
export function Hazard({ kind, size = 19 }: { kind: Category; size?: number }) {
  const I = hazardIcons[kind];
  return <I size={size} strokeWidth={1.85} />;
}
export function Badge({ level }: { level: Level }) {
  return (
    <span className={"badge " + level.toLowerCase()}>
      <i />
      {level}
    </span>
  );
}
export function Place({ district }: { district: string }) {
  return (
    <span className="place">
      <MapPin size={13} />
      {district}
    </span>
  );
}
export function age(at: number, now: number) {
  const mins = Math.max(0, Math.floor((now - at) / 60000));
  return mins < 1
    ? "Just now"
    : mins < 60
      ? mins + " min ago"
      : mins < 1440
        ? Math.floor(mins / 60) + " hr ago"
        : Math.floor(mins / 1440) + " days ago";
}
export function dateTime(at: number) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(at);
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}
