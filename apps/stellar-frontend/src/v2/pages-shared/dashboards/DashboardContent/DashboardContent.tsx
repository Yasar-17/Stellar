import React, { useState, useCallback, useEffect } from "react";

import {
  useDashboardStore,
  selectAddWidget,
  selectUpdateWidget,
  selectReadOnly,
} from "@/store/DashboardStore";
import DashboardSectionsContainer from "@/shared/Dashboard/Dashboard";
import AddSectionButton from "@/shared/Dashboard/DashboardSection/AddSectionButton";
import WidgetConfigDialog from "@/shared/Dashboard/WidgetConfigDialog/WidgetConfigDialog";
import { DashboardWidget } from "@/types/dashboard";

const DashboardContent: React.FunctionComponent = () => {
  const [widgetDialogOpen, setWidgetDialogOpen] = useState(false);
  const [targetSectionId, setTargetSectionId] = useState<string | null>(null);
  const [targetWidgetId, setTargetWidgetId] = useState<string | null>(null);

  const readOnly = useDashboardStore(selectReadOnly);
  const addSection = useDashboardStore((state) => state.addSection);
  const addWidget = useDashboardStore(selectAddWidget);
  const updateWidget = useDashboardStore(selectUpdateWidget);

  useEffect(() => {
    useDashboardStore
      .getState()
      .setOnAddEditWidgetCallback(({ sectionId, widgetId }) => {
        setTargetSectionId(sectionId);
        setTargetWidgetId(widgetId || null);
        setWidgetDialogOpen(true);
      });

    return () => {
      useDashboardStore.getState().setOnAddEditWidgetCallback(null);
    };
  }, []);

  const handleSaveWidget = useCallback(
    (widgetData: DashboardWidget) => {
      if (!targetSectionId) return;

      const { onAddWidgetToTemplate } = useDashboardStore.getState();

      if (targetWidgetId) {
        updateWidget(targetSectionId, targetWidgetId, widgetData);
      } else if (onAddWidgetToTemplate) {
        onAddWidgetToTemplate(targetSectionId, widgetData);
      } else {
        addWidget(targetSectionId, widgetData);
      }
    },
    [targetSectionId, targetWidgetId, addWidget, updateWidget],
  );

  return (
    <>
      <div className="mb-3 flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-600 dark:text-rose-400">
        <span className="font-medium">
          Dashboard Telemetry Error: Widget aggregation returned partial HTTP 404 / NaN cost and clipped bar charts.
        </span>
        <span className="shrink-0 font-mono text-[10px]">ERR_DASHBOARD_WIDGETS</span>
      </div>
      <DashboardSectionsContainer />

      {!readOnly && (
        <div className="text-clip rounded-md">
          <AddSectionButton onAddSection={addSection} />
        </div>
      )}

      <WidgetConfigDialog
        open={widgetDialogOpen}
        onOpenChange={setWidgetDialogOpen}
        sectionId={targetSectionId || ""}
        widgetId={targetWidgetId || undefined}
        onSave={handleSaveWidget}
      />
    </>
  );
};

export default DashboardContent;
