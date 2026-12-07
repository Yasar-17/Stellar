import React from "react";
import { Keyboard } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/ui/dialog";

type ShortcutRow = {
  label: string;
  keys: string[];
};

type ShortcutGroup = {
  title: string;
  items: ShortcutRow[];
};

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "Global Navigation",
    items: [
      { label: "Open Command Palette", keys: ["⌘ / Ctrl", "K"] },
      { label: "Open Keyboard Shortcuts", keys: ["?"] },
      { label: "Close Active Panel / Modal", keys: ["Esc"] },
    ],
  },
  {
    title: "Logs & Trace Triage",
    items: [
      { label: "Select Next / Previous Trace", keys: ["J", "K"] },
      { label: "Focus Search / Filters", keys: ["/"] },
      { label: "Close Trace Details Drawer", keys: ["Esc"] },
    ],
  },
  {
    title: "Prompt Playground",
    items: [
      { label: "Run Prompt Variants", keys: ["⌘ / Ctrl", "Enter"] },
      { label: "Cancel Running Generation", keys: ["Esc"] },
    ],
  },
  {
    title: "SME Annotation Flow",
    items: [
      { label: "Rate Feedback Score", keys: ["1", "–", "5"] },
      { label: "Submit & Advance to Next Item", keys: ["⌘ / Ctrl", "Enter"] },
      { label: "Navigate Previous / Next Item", keys: ["←", "→"] },
    ],
  },
];

type KeyboardShortcutsModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({ open, onOpenChange }) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="studio-glass max-w-2xl rounded-xl border border-border/80 p-6 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Keyboard className="size-4" />
            </span>
            Keyboard Shortcuts
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Navigate projects, inspect traces, run prompts, and annotate faster.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {SHORTCUT_GROUPS.map((group) => (
            <div
              key={group.title}
              className="rounded-lg border border-border/80 bg-surface-1/80 p-3.5"
            >
              <h3 className="comet-body-xs-accented mb-2.5 text-muted-foreground">{group.title}</h3>
              <div className="space-y-2">
                {group.items.map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-foreground">{item.label}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      {item.keys.map((k, idx) => (
                        <kbd
                          key={`${item.label}-${idx}`}
                          className="rounded border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default KeyboardShortcutsModal;
