import { useEffect, useState } from "react";

import { PlusIcon } from "lucide-react";

import { EXERCISES_PAGE_SIZE } from "@/entities/exercises/exercises.store";
import { useExercisesFetchList } from "@/entities/exercises/use-exercises-fetch-list";
import { useOpen } from "@/shared/lib/useOpen";
import { Button } from "@/shared/ui/kit/button";

import {
  ExercisesListLayout,
  ExercisesListLayoutContent,
  ExercisesListLayoutHeader,
} from "./ui/exercises-list-layout";
import { ExercisesCreate } from "./ui/exercisesCreate";
import { ExerciseItem } from "./ui/Item";


const ExercisesPage = () => {
  const { close, isOpen, open } = useOpen();
  const [page, setPage] = useState(1);

  const exercisesQuery = useExercisesFetchList({
    page,
    limit: EXERCISES_PAGE_SIZE,
  });
  const reportedPages = exercisesQuery.meta?.pages;
  const [knownPages, setKnownPages] = useState(1);
  const totalPages = Math.max(1, reportedPages ?? knownPages);
  const hasPrevPage = page > 1;
  const hasNextPage = page < totalPages;

  useEffect(() => {
    if (!reportedPages || reportedPages < 1) return;
    setKnownPages(reportedPages);
    if (page > reportedPages) {
      setPage(reportedPages);
    }
  }, [page, reportedPages]);

  return (
    <div className="container mx-auto p-4 sm:p-6 animate-fade-in">
      <ExercisesListLayout
        header={
          <ExercisesListLayoutHeader
            title="Упражнения"
            description="Здесь вы можете просматривать и управлять своими упражнениями"
            actions={
              <Button onClick={open} className="hover-lift">
                <PlusIcon className="w-4 h-4 mr-2" />
                Создать упражнение
              </Button>
            }
          />
        }
      >
        <ExercisesListLayoutContent
          isEmpty={exercisesQuery.exercises.length === 0}
          isPending={exercisesQuery.isPending}
          emptyMessage={
            exercisesQuery.isUnavailable
              ? "Нет сети и нет сохранённых упражнений"
              : undefined
          }
          renderList={() =>
            exercisesQuery.exercises.map((exercises) => (
              <ExerciseItem key={exercises.id} exercises={exercises} />
            ))
          }
        />
        {totalPages > 1 ? (
          <div className="flex items-center justify-center gap-3 pt-2 sm:gap-4">
            <Button
              variant="outline"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={!hasPrevPage || exercisesQuery.isPending}
            >
              Назад
            </Button>
            <span className="min-w-36 text-center text-sm text-muted-foreground">
              Страница {Math.min(page, totalPages)} из {totalPages}
            </span>
            <Button
              variant="outline"
              onClick={() => setPage((current) => current + 1)}
              disabled={!hasNextPage || exercisesQuery.isPending}
            >
              Вперёд
            </Button>
          </div>
        ) : null}
        {isOpen ? (
          <ExercisesCreate
            close={close}
            onCreated={() => setPage(1)}
          />
        ) : null}
      </ExercisesListLayout>
    </div>
  );
};

export const Component = ExercisesPage;
