import { FC, useState } from "react";

import { CheckIcon, X } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { useCancelActiveTraining } from "@/entities/training-active/useActiveTrainingCancel";
import { ROUTES } from "@/shared/model/routes";
import { Button } from "@/shared/ui/kit/button";
import { ModalDelete } from "@/shared/ui/kit/modalDelete";

type ActiveTrainingActionsProps = {
  finishTraining: () => void;
};

export const ActiveTrainingHeader: FC<{ name: string }> = ({ name }) => {
  return (
    <h1 className="text-center text-3xl font-bold text-balance text-foreground sm:text-4xl">
      {name}
    </h1>
  );
};

export const ActiveTrainingActions: FC<ActiveTrainingActionsProps> = ({
  finishTraining,
}) => {
  const navigate = useNavigate();
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);

  const { cancel } = useCancelActiveTraining();

  const handleCancel = async () => {
    await cancel();
    navigate(ROUTES.TRAINING);
  };

  const handleCancelClick = () => {
    setIsCancelModalOpen(true);
  };

  const handleConfirmCancel = async () => {
    await handleCancel();
  };

  const handleFinishClick = () => {
    setIsConfirmModalOpen(true);
  };

  const handleConfirmFinish = () => {
    finishTraining();
  };

  return (
    <div className="mt-8">
      <div className="mx-auto flex max-w-3xl gap-2">
        <Button
          onClick={handleCancelClick}
          variant="outline"
          className="h-12 flex-1 gap-2 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <X className="h-4 w-4" />
          Отменить
        </Button>
        <Button onClick={handleFinishClick} className="h-12 flex-1 gap-2">
          <CheckIcon className="h-4 w-4" />
          Завершить
        </Button>
      </div>
      <ModalDelete
        isOpen={isConfirmModalOpen}
        close={() => setIsConfirmModalOpen(false)}
        onConfirm={handleConfirmFinish}
        title="Подтверждение завершения"
        description="Вы уверены, что хотите завершить тренировку?"
        confirmText="Завершить"
      />
      <ModalDelete
        isOpen={isCancelModalOpen}
        close={() => setIsCancelModalOpen(false)}
        onConfirm={handleConfirmCancel}
        title="Подтверждение отмены"
        description="Вы уверены, что хотите отменить тренировку?"
        confirmText="Да"
        cancelText="Нет"
      />
    </div>
  );
};
