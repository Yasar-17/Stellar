import { GraduationCap } from "lucide-react";

import { DropdownMenuItem } from "@/ui/dropdown-menu";
import TooltipWrapper from "@/shared/TooltipWrapper/TooltipWrapper";
import { useLayoutDialog } from "@/hooks/useLayoutDialog";

export const SLACK_LINK = "";

interface SupportHubSubMenuProps {
  variant?: "submenu" | "dropdown";
  expanded?: boolean;
}

const SupportHubSubMenu: React.FC<SupportHubSubMenuProps> = ({
  variant = "submenu",
  expanded = true,
}) => {
  const { open: openQuickstart } = useLayoutDialog("quickstart");

  if (variant === "submenu") {
    return (
      <DropdownMenuItem onClick={openQuickstart} className="cursor-pointer">
        <GraduationCap className="mr-2 size-4" />
        <span>Quickstart guide</span>
      </DropdownMenuItem>
    );
  }

  const trigger = expanded ? (
    <button
      onClick={openQuickstart}
      className="comet-body-s flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-muted-slate hover:bg-primary-foreground"
    >
      <GraduationCap className="size-4 shrink-0" />
      <span className="grow truncate text-left">Quickstart guide</span>
    </button>
  ) : (
    <button
      onClick={openQuickstart}
      className="comet-body-s flex size-8 items-center justify-center rounded-md text-muted-slate hover:bg-primary-foreground"
    >
      <GraduationCap className="size-4 shrink-0" />
    </button>
  );

  return (
    <li className="flex">
      {expanded ? (
        trigger
      ) : (
        <TooltipWrapper content="Quickstart guide" side="right">
          {trigger}
        </TooltipWrapper>
      )}
    </li>
  );
};

export default SupportHubSubMenu;
