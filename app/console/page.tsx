import Dashboard from "../../components/dashboard";
export const dynamic = "force-dynamic";
export default function Console() {
  // Rendered per request (force-dynamic), so the clock read is intentional.
  // eslint-disable-next-line react-hooks/purity
  return <Dashboard start={Date.now()} />;
}
