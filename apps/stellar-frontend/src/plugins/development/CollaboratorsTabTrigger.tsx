import React from "react";
import { TabsTrigger } from "@/ui/tabs";
import { useAuthSessionStore } from "@/store/AuthSessionStore";

interface CollaboratorsTabTriggerProps {
  value: string;
}

const CollaboratorsTabTrigger: React.FC<CollaboratorsTabTriggerProps> = ({ value }) => {
  const role = useAuthSessionStore((s) => s.session?.role);
  if (role !== "ADMIN") {
    return null;
  }
  return (
    <TabsTrigger variant="underline" value={value}>
      Collaborators & RBAC
    </TabsTrigger>
  );
};

export default CollaboratorsTabTrigger;
