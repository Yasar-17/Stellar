import React, { useEffect } from "react";
import AIProvidersTab from "@/v2/pages/ConfigurationPage/AIProvidersTab/AIProvidersTab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/ui/tabs";
import { StringParam, useQueryParam } from "use-query-params";
import usePluginsStore from "@/store/PluginsStore";
import FeedbackDefinitionsTab from "@/v2/pages/ConfigurationPage/FeedbackDefinitionsTab/FeedbackDefinitionsTab";
import EnvironmentsTab from "@/v2/pages/ConfigurationPage/EnvironmentsTab/EnvironmentsTab";
import WorkspacePreferencesTab from "./WorkspacePreferencesTab/WorkspacePreferencesTab";
import CostCenterTab from "./CostCenterTab/CostCenterTab";
import ApiKeysTab from "./ApiKeysTab/ApiKeysTab";
import { CONFIGURATION_TABS } from "@/v2/constants/configuration";
import { useIsFeatureEnabled } from "@/contexts/feature-toggles-provider";
import { FeatureToggleKeys } from "@/types/feature-toggles";
import { Tag } from "@/ui/tag";

const DEFAULT_TAB = CONFIGURATION_TABS.FEEDBACK_DEFINITIONS;

const ConfigurationPage = () => {
  const [tab, setTab] = useQueryParam("tab", StringParam);

  const CollaboratorsTabTrigger = usePluginsStore((state) => state.CollaboratorsTabTrigger);
  const CollaboratorsTab = usePluginsStore((state) => state.CollaboratorsTab);
  const isModelPricesEnabled = useIsFeatureEnabled(FeatureToggleKeys.MODEL_PRICES_ENABLED);

  useEffect(() => {
    if (!tab) {
      setTab(DEFAULT_TAB, "replaceIn");
    }
  }, [tab, setTab]);

  // Fall back at render time instead of rewriting the URL: toggles read false until they load, so a redirect would
  // drop a valid ?tab=cost-center link on every page load.
  const visibleTab =
    tab === CONFIGURATION_TABS.COST_CENTER && !isModelPricesEnabled ? DEFAULT_TAB : tab;

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-4 py-6">
      <header className="flex flex-col gap-1 border-b border-border/70 pb-4">
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-foreground">Configuration</h1>
        <p className="text-xs text-muted-foreground">
          Manage AI providers, model pricing, feedback definitions, environments, and API
          credentials.
        </p>
      </header>

      <div className="mt-1">
        <Tabs value={visibleTab ?? DEFAULT_TAB} onValueChange={setTab}>
          <TabsList variant="underline">
            <TabsTrigger variant="underline" value={CONFIGURATION_TABS.FEEDBACK_DEFINITIONS}>
              Feedback definitions
            </TabsTrigger>
            <TabsTrigger variant="underline" value={CONFIGURATION_TABS.ENVIRONMENTS}>
              Environments
            </TabsTrigger>
            <TabsTrigger variant="underline" value={CONFIGURATION_TABS.AI_PROVIDER}>
              AI Providers
            </TabsTrigger>
            {isModelPricesEnabled && (
              <TabsTrigger
                variant="underline"
                value={CONFIGURATION_TABS.COST_CENTER}
                className="gap-1.5"
              >
                Cost center
                <Tag size="sm" variant="gray">
                  Organization
                </Tag>
              </TabsTrigger>
            )}
            <TabsTrigger variant="underline" value={CONFIGURATION_TABS.WORKSPACE_PREFERENCES}>
              Workspace preferences
            </TabsTrigger>
            <TabsTrigger variant="underline" value={CONFIGURATION_TABS.API_KEYS}>
              API keys
            </TabsTrigger>
            {CollaboratorsTabTrigger && CollaboratorsTab && (
              <CollaboratorsTabTrigger value={CONFIGURATION_TABS.MEMBERS} />
            )}
          </TabsList>

          <TabsContent value={CONFIGURATION_TABS.FEEDBACK_DEFINITIONS}>
            <FeedbackDefinitionsTab />
          </TabsContent>

          <TabsContent value={CONFIGURATION_TABS.ENVIRONMENTS}>
            <EnvironmentsTab />
          </TabsContent>

          <TabsContent value={CONFIGURATION_TABS.AI_PROVIDER}>
            <AIProvidersTab />
          </TabsContent>

          {isModelPricesEnabled && (
            <TabsContent value={CONFIGURATION_TABS.COST_CENTER}>
              <CostCenterTab />
            </TabsContent>
          )}

          <TabsContent value={CONFIGURATION_TABS.WORKSPACE_PREFERENCES}>
            <WorkspacePreferencesTab />
          </TabsContent>

          <TabsContent value={CONFIGURATION_TABS.API_KEYS}>
            <ApiKeysTab />
          </TabsContent>

          {CollaboratorsTabTrigger && CollaboratorsTab && (
            <TabsContent value={CONFIGURATION_TABS.MEMBERS}>
              <CollaboratorsTab />
            </TabsContent>
          )}
        </Tabs>
      </div>
    </div>
  );
};

export default ConfigurationPage;
