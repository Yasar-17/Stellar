import React, { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useIsFetching } from "@tanstack/react-query";
import { cn } from "@/lib/utils";

/**
 * Sleek 2px top progress bar that activates smoothly during route transitions
 * or active background query fetches, avoiding jarring full-screen spinners.
 */
const TopProgressBar: React.FC = () => {
  const isRouteLoading = useRouterState({
    select: (state) => state.isLoading,
  });
  const fetchingCount = useIsFetching();
  const isActive = isRouteLoading || fetchingCount > 0;

  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isActive) {
      const showTimer = setTimeout(() => setVisible(true), 120);
      return () => clearTimeout(showTimer);
    }
    const hideTimer = setTimeout(() => setVisible(false), 180);
    return () => clearTimeout(hideTimer);
  }, [isActive]);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] overflow-hidden transition-opacity duration-200",
        visible ? "opacity-100" : "opacity-0",
      )}
    >
      <div className="h-full w-1/3 animate-progress-indeterminate rounded-full bg-gradient-to-r from-primary/20 via-primary to-accent-magenta shadow-[0_0_10px_hsl(var(--primary)/0.65)]" />
    </div>
  );
};

export default TopProgressBar;
