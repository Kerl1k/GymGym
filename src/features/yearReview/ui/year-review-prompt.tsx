import { useEffect, useState } from "react";

import { useNavigate } from "react-router-dom";

import { useSession } from "@/entities/session/session";
import { ROUTES } from "@/shared/model/routes";
import { Button } from "@/shared/ui/kit/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/kit/dialog";

import { YEAR_REVIEW_YEAR } from "../model/year-review-stats";
import {
  YEAR_REVIEW_PROMPT_KEY,
  readLocalFlag,
  writeLocalFlag,
} from "../model/year-review-storage";

export function YearReviewPrompt() {
  const { session } = useSession();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!session) return;
    if (readLocalFlag(YEAR_REVIEW_PROMPT_KEY)) return;
    setOpen(true);
  }, [session]);

  const dismiss = () => {
    writeLocalFlag(YEAR_REVIEW_PROMPT_KEY);
    setOpen(false);
  };

  const openReview = () => {
    dismiss();
    navigate(ROUTES.YEAR_REVIEW);
  };

  if (!session) {
    return null;
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) dismiss();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Итоги {YEAR_REVIEW_YEAR}</DialogTitle>
          <DialogDescription>
            Короткий рассказ о годе в зале уже готов. В конце откроется полная
            сводка.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={dismiss}>
            Позже
          </Button>
          <Button onClick={openReview}>Смотреть</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
