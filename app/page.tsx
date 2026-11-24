import HomeGate from "@/components/HomeGate";
import SignedInHome from "@/components/SignedInHome";
import { currentUser } from "@/lib/auth/actions";
import { listWorkspacesFor } from "@/lib/workspaces/scope";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await currentUser();
  if (!user) return <HomeGate />;

  const workspaces = await listWorkspacesFor(user.accountId, user.workspaceId);
  return <SignedInHome user={user} workspaces={workspaces} />;
}
