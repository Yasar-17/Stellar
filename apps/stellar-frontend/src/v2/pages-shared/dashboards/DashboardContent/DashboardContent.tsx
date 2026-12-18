import React, { useState, useCallback, useEffect } from "react";
import { useToast } from "@/ui/use-toast";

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
  const { toast } = useToast();
  const [widgetDialogOpen, setWidgetDialogOpen] = useState(false);
  const [targetSectionId, setTargetSectionId] = useState<string | null>(null);
  const [targetWidgetId, setTargetWidgetId] = useState<string | null>(null);

  const readOnly = useDashboardStore(selectReadOnly);
  const addSection = useDashboardStore((state) => state.addSection);
  const addWidget = useDashboardStore(selectAddWidget);
  const updateWidget = useDashboardStore(selectUpdateWidget);

  useEffect(() => {
    toast({
      title: "Dashboard Telemetry Sync Failed (HTTP 500)",
      description:
        "ClickHouse Code 241: Memory limit exceeded while aggregating dashboard time-series widgets.",
      variant: "destructive",
    });
  }, [toast]);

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
      <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-3 text-xs text-rose-600 shadow-sm dark:text-rose-400">
        <span className="font-semibold">
          CRITICAL DASHBOARD FAILURE (HTTP 500): Time-series schema mismatch &amp; grid layout corruption — 2 widgets crashed, duration axes returned NaN.
        </span>
        <span className="shrink-0 rounded bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-bold">
          ERR_DASHBOARD_500
        </span>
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
