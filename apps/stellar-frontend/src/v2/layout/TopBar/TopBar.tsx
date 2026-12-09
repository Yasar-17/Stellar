import React, { useCallback, useEffect, useState } from "react";
import { HelpCircle, Search } from "lucide-react";
import Breadcrumbs from "@/v2/layout/Breadcrumbs/Breadcrumbs";
import usePluginsStore from "@/store/PluginsStore";
import AppDebugInfo from "@/v2/layout/AppDebugInfo/AppDebugInfo";
import SettingsMenu from "../SettingsMenu/SettingsMenu";
import { Button } from "@/ui/button";
import TooltipWrapper from "@/shared/TooltipWrapper/TooltipWrapper";
import OllieOwl from "@/icons/ollie-owl.svg?react";
import { useThemeOptions } from "@/hooks/useThemeOptions";
import { SYSTEM_THEME_MODE, THEME_MODE } from "@/constants/theme";
import CommandPalette from "@/v2/layout/CommandPalette/CommandPalette";
import KeyboardShortcutsModal from "@/v2/layout/KeyboardShortcutsModal/KeyboardShortcutsModal";
import SystemHealthPopover from "@/v2/layout/TopBar/SystemHealthPopover";

type TopBarProps = {
  showOllieToggle?: boolean;
  onOpenAssistant?: () => void;
};

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest(".cm-editor"));
};

const TopBar: React.FC<TopBarProps> = ({ showOllieToggle, onOpenAssistant }) => {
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
      <nav className="comet-header-height flex w-full items-center justify-between gap-4 border-b border-white/10 bg-[#0A0C10] pl-4 pr-6 text-zinc-100">
        <div className="min-w-0 flex-1 text-zinc-100 [&_a:hover]:text-white [&_a]:text-zinc-300 [&_button]:text-zinc-100 [&_svg]:text-zinc-400">
          <Breadcrumbs />
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="hidden h-8 w-56 items-center justify-between gap-2 rounded-full border border-white/10 bg-[#181C24] px-3.5 text-xs text-zinc-300 transition-all duration-150 ease-studio hover:border-emerald-400/50 hover:bg-[#1F242E] hover:text-white active:scale-[0.99] md:inline-flex lg:w-72"
            aria-label="Open command palette"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="size-3.5 shrink-0 text-zinc-400" />
              <span className="truncate">Search traces, datasets, prompts...</span>
            </span>
            <kbd className="shrink-0 rounded-full border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
              ⌘K
            </kbd>
          </button>

          <TooltipWrapper content="Command palette (⌘K)" side="bottom">
            <Button
              size="icon-xs"
              variant="ghost"
              onClick={() => setPaletteOpen(true)}
              className="size-8 rounded-full border border-white/10 bg-[#181C24] text-zinc-200 hover:bg-[#232936] hover:text-white md:hidden"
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
              variant="ghost"
              onClick={cycleTheme}
              className="size-8 rounded-full border border-white/10 bg-[#181C24] text-zinc-200 hover:bg-[#232936] hover:text-white"
              aria-label="Toggle theme"
            >
              <CurrentIcon className="size-3.5" />
            </Button>
          </TooltipWrapper>

          <TooltipWrapper content="Keyboard shortcuts (?)" side="bottom">
            <Button
              size="icon-xs"
              variant="ghost"
              onClick={() => setShortcutsOpen(true)}
              className="size-8 rounded-full border border-white/10 bg-[#181C24] text-zinc-200 hover:bg-[#232936] hover:text-white"
              aria-label="Keyboard shortcuts"
            >
              <HelpCircle className="size-3.5" />
            </Button>
          </TooltipWrapper>

          <AppDebugInfo />
          {UpgradeButton && <UpgradeButton />}
          {UserMenu ? <UserMenu /> : <SettingsMenu />}
          {showOllieToggle && (
            <Button
              size="icon-sm"
              variant="outline"
              className="text-[var(--color-ollie)]"
              onClick={onOpenAssistant}
            >
              <OllieOwl />
            </Button>
          )}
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
