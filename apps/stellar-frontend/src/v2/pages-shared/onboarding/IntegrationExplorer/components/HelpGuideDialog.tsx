import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogAutoScrollBody,
} from "@/ui/dialog";
import usePluginsStore from "@/store/PluginsStore";
import HelpLinks from "./HelpLinks";

type HelpGuideDialogProps = {
  open: boolean;
  setOpen: (open: boolean) => void;
};

const HelpGuideDialog: React.FunctionComponent<HelpGuideDialogProps> = ({
  open,
  setOpen,
}) => {
  const InviteUsersForm = usePluginsStore((state) => state.InviteUsersForm);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-[640px] gap-2">
        <DialogHeader>
          <DialogTitle>Help guide</DialogTitle>
        </DialogHeader>

        <DialogAutoScrollBody>
          {InviteUsersForm ? <InviteUsersForm /> : null}

          <HelpLinks
            onCloseParentDialog={() => setOpen(false)}
            title="Explore Stellar"
            description="Explore Stellar by testing things out in the playground or browsing our Demo project. No setup required."
          >
            <HelpLinks.Playground />
            <HelpLinks.DemoProject />
          </HelpLinks>
        </DialogAutoScrollBody>
      </DialogContent>
    </Dialog>
  );
};

export default HelpGuideDialog;
