import React, { useMemo } from "react";
import { useTheme } from "@/contexts/theme-provider";
import { THEME_MODE } from "@/constants/theme";
import IntegrationCard from "@/v2/pages-shared/onboarding/IntegrationExplorer/components/IntegrationCard";
import IntegrationDetailsDialog from "@/v2/pages-shared/onboarding/IntegrationExplorer/components/IntegrationDetailsDialog";
import { useIntegrationExplorer } from "@/v2/pages-shared/onboarding/IntegrationExplorer/IntegrationExplorerContext";
import { getIntegrationsByCategory } from "@/constants/integrations";
import { cn } from "@/lib/utils";
type IntegrationGridProps = {
  className?: string;
};

const IntegrationGrid: React.FunctionComponent<IntegrationGridProps> = ({
  className,
}) => {
  const {
    activeTab,
    searchText,
    selectedIntegrationId,
    setSelectedIntegrationId,
    source,
  } = useIntegrationExplorer();
  const { themeMode } = useTheme();

  const integrations = getIntegrationsByCategory(activeTab);

  const filteredIntegrations = useMemo(() => {
    if (!searchText) return integrations;

    return integrations.filter((integration) => {
      const title = integration.title.toLowerCase();
      const description = (integration.description || "").toLowerCase();
      const query = searchText.toLowerCase();
      return title.includes(query) || description.includes(query);
    });
  }, [integrations, searchText]);

  const selectedIntegration = useMemo(
    () =>
      integrations.find(
        (integration) => integration.id === selectedIntegrationId,
      ),
    [integrations, selectedIntegrationId],
  );

  if (filteredIntegrations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <h3 className="comet-body-s mb-2 text-muted-slate">
          No search results
        </h3>
      </div>
    );
  }

  return (
    <>
      <div
        className={cn(
          "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4",
          className,
        )}
      >
        {filteredIntegrations.map((integration) => {
          const integrationIdPascalCase = integration.id
            .split("-")
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join("");

          return (
            <IntegrationCard
              key={integration.id}
              title={integration.title}
              description={integration.description}
              icon={
                <img
                  alt={integration.title}
                  src={
                    themeMode === THEME_MODE.DARK && integration.whiteIcon
                      ? integration.whiteIcon
                      : integration.icon
                  }
                  className="size-[40px] shrink-0"
                />
              }
              tag={integration.tag}
              onClick={() => setSelectedIntegrationId(integration.id)}
              id={`integration-card-${integration.id}${
                source ? `-${source}` : ""
              }`}
              data-fs-element={`IntegrationCard${integrationIdPascalCase}${
                source ? `-${source}` : ""
              }`}
            />
          );
        })}
      </div>

      <IntegrationDetailsDialog
        selectedIntegration={selectedIntegration}
        onClose={() => setSelectedIntegrationId(undefined)}
      />
    </>
  );
};

export default IntegrationGrid;
