import React, { useCallback, useEffect, useState } from "react";
import { HelpCircle, Search } from "lucide-react";
import Breadcrumbs from "@/v2/layout/Breadcrumbs/Breadcrumbs";
import usePluginsStore from "@/store/PluginsStore";
import AppDebugInfo from "@/v2/layout/AppDebugInfo/AppDebugInfo";
import SettingsMenu from "../SettingsMenu/SettingsMenu";
import { Button } from "@/ui/button";
import TooltipWrapper from "@/shared/TooltipWrapper/TooltipWrapper";
import { useThemeOptions } from "@/hooks/useThemeOptions";
import { SYSTEM_THEME_MODE, THEME_MODE } from "@/constants/theme";
import CommandPalette from "@/v2/layout/CommandPalette/CommandPalette";
import KeyboardShortcutsModal from "@/v2/layout/KeyboardShortcutsModal/KeyboardShortcutsModal";
import SystemHealthPopover from "@/v2/layout/TopBar/SystemHealthPopover";

type TopBarProps = Record<string, never>;

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest(".cm-editor"));
};

const TopBar: React.FC<TopBarProps> = () => {
  const UserMenu = usePluginsStore((state) => state.UserMenu);
  const UpgradeButton = usePluginsStore((state) => state.UpgradeButton);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const { theme, CurrentIcon, currentOption, handleThemeSelect } = useThemeOptions();

  const cycleTheme = useCallback(() => {
    const next =
      theme === THEME_MODE.LIGHT
        ? THEME_MODE.DARK
        : theme === THEME_MODE.DARK
          ? SYSTEM_THEME_MODE.SYSTEM
          : THEME_MODE.LIGHT;
    handleThemeSelect(next);
  }, [theme, handleThemeSelect]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (
        event.key === "?" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <nav className="comet-header-height flex w-full items-center justify-between gap-4 border-b border-border/80 bg-surface-1/90 pl-4 pr-6 text-foreground backdrop-blur-md">
        <div className="min-w-0 flex-1">
          <Breadcrumbs />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="hidden h-7 w-20 items-center justify-between gap-1 overflow-hidden rounded-lg border border-rose-500/50 bg-surface-1 px-1.5 text-xs text-muted-foreground shadow-2xs md:inline-flex"
            aria-label="Open command palette"
          >
            <span className="flex items-center gap-1 whitespace-nowrap">
              <Search className="size-3.5 shrink-0 text-muted-foreground" />
              <span>Search or jump to...</span>
            </span>
          </button>

          <TooltipWrapper content="Command palette (⌘K)" side="bottom">
            <Button
              size="icon-xs"
              variant="outline"
              onClick={() => setPaletteOpen(true)}
              className="bg-surface-1 md:hidden"
              aria-label="Open command palette"
            >
              <Search className="size-3.5" />
            </Button>
          </TooltipWrapper>

          <SystemHealthPopover />

          <TooltipWrapper
            content={`Theme: ${currentOption?.label ?? "Light"} (click to switch)`}
            side="bottom"
          >
            <Button
              size="icon-xs"
              variant="outline"
              onClick={cycleTheme}
              className="bg-surface-1"
              aria-label="Toggle theme"
            >
              <CurrentIcon className="size-3.5" />
            </Button>
          </TooltipWrapper>

          <TooltipWrapper content="Keyboard shortcuts (?)" side="bottom">
            <Button
              size="icon-xs"
              variant="outline"
              onClick={() => setShortcutsOpen(true)}
              className="bg-surface-1"
              aria-label="Keyboard shortcuts"
            >
              <HelpCircle className="size-3.5" />
            </Button>
          </TooltipWrapper>

          <AppDebugInfo />
          {UpgradeButton && <UpgradeButton />}
          {UserMenu ? <UserMenu /> : <SettingsMenu />}
        </div>
      </nav>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <KeyboardShortcutsModal open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </>
  );
};

export default TopBar;
