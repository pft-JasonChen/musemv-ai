import { MvAgentView } from "@/components/mvAgent/MvAgentView";
import { AuthGuard } from "@/components/auth/AuthGuard";

/** The MV Agent chat room (Figma 6822:44401). */
export default function MvAgentPage() {
  return (
    <AuthGuard>
      <MvAgentView />
    </AuthGuard>
  );
}
