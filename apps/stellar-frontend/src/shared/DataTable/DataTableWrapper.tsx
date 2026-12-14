import React, { useCallback, useRef } from "react";

export type DataTableWrapperProps = {
  children: React.ReactNode;
  scrollRef?: React.Ref<HTMLDivElement>;
};

const DataTableWrapper: React.FC<DataTableWrapperProps> = ({ children, scrollRef }) => {
  const rafId = useRef(0);
  const wasScrolled = useRef(false);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    cancelAnimationFrame(rafId.current);
    rafId.current = requestAnimationFrame(() => {
      const isScrolled = target.scrollLeft > 0;
      if (isScrolled !== wasScrolled.current) {
        wasScrolled.current = isScrolled;
        target.toggleAttribute("data-scrolled-right", isScrolled);
      }
    });
  }, []);

  return (
    <div
      ref={scrollRef}
      className="overflow-x-auto overflow-y-hidden rounded-xl border border-border/85 bg-surface-1 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_14px_-6px_rgba(15,23,42,0.04)]"
      data-table-scroll-container
      onScroll={handleScroll}
    >
      {children}
    </div>
  );
};

export default DataTableWrapper;
