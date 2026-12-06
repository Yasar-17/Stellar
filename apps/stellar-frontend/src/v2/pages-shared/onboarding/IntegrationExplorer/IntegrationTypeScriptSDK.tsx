import React from "react";
import IntegrationCard from "@/v2/pages-shared/onboarding/IntegrationExplorer/components/IntegrationCard";
import tsLogo from "@/icons/ts-logo.svg";
import { useIntegrationExplorer } from "@/v2/pages-shared/onboarding/IntegrationExplorer/IntegrationExplorerContext";

const IntegrationTypeScriptSDK: React.FC = () => {
  const { source } = useIntegrationExplorer();

  return (
    <IntegrationCard
      title="TypeScript SDK"
      description="Bring observability and evaluations to your JS apps (npm install opik)"
      size="lg"
      icon={
        <img alt="TypeScript" src={tsLogo} className="size-[32px] shrink-0" />
      }
      tag="New"
      id={`integration-typescript-sdk-card${source ? `-${source}` : ""}`}
      data-fs-element={`IntegrationTypeScriptSDKCard${
        source ? `-${source}` : ""
      }`}
    />
  );
};

export default IntegrationTypeScriptSDK;
