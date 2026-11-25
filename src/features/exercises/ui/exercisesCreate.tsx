import { FC, useEffect, useLayoutEffect, useRef, useState } from "react";

import { ChevronDownIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { createPortal } from "react-dom";

import { useCreateExercises } from "@/entities/exercises/use-create-exercises";
import { useChangeExercises } from "@/entities/exercises/use-exercises-change";
import { normalizeRestTime } from "@/shared/lib/rest-time";
import { usePhoneSheet } from "@/shared/lib/use-phone-sheet";
import { ApiSchemas } from "@/shared/schema";
import { Badge } from "@/shared/ui/kit/badge";
import { Button } from "@/shared/ui/kit/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/kit/card";
import { Input } from "@/shared/ui/kit/input";
import { Label } from "@/shared/ui/kit/label";
import { ToggleAddFavorite } from "@/shared/ui/kit/toggleAddFavorite";

type ExercisesCreateProps = {
  close: () => void;
  exercises?: ApiSchemas["ExerciseType"];
  onCreated?: () => void;
};

/** Подсказки для поля «единица измерения» (можно ввести любой текст). */
const GYM_UNIT_PRESETS = [
  "кг",
  "lb",
  "раз",
  "подход",
  "сек",
  "мин",
  "м",
  "см",
  "RPE",
  "% от 1ПМ",
  // Частые варианты ввода/алиасы
  "кг.",
  "сек.",
  "мин.",
  "повт",
  "kg",
  "reps",
  "sets",
  "%",
] as const;

const MAX_UNITS = 5;

type UnitRow = { id: string; value: string };

function newUnitRow(value = ""): UnitRow {
  return { id: crypto.randomUUID(), value };
}

function defaultUnitRows(): UnitRow[] {
  return [newUnitRow("кг"), newUnitRow("раз")];
}

function normalizeUnits(rows: UnitRow[]) {
  return rows.map((r) => r.value.trim()).filter(Boolean);
}

type GymUnitComboProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

function GymUnitCombo({ value, onChange, placeholder }: GymUnitComboProps) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [menuBox, setMenuBox] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const normalizedValue = value.trim().toLowerCase();
  const filtered = GYM_UNIT_PRESETS.filter((unit) =>
    unit.toLowerCase().includes(normalizedValue),
  );

  const syncMenuPosition = () => {
    const el = anchorRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const next = {
      top: r.bottom + 4,
      left: r.left,
      width: r.width,
    };
    setMenuBox((prev) =>
      prev &&
      prev.top === next.top &&
      prev.left === next.left &&
      prev.width === next.width
        ? prev
        : next,
    );
  };

  useLayoutEffect(() => {
    if (!open) {
      setMenuBox(null);
      return;
    }
    syncMenuPosition();
    const onMove = () => syncMenuPosition();
    window.addEventListener("resize", onMove);
    const anchor = anchorRef.current;
    const scrollParent = anchor?.closest('[data-slot="card-content"]') as
      | HTMLElement
      | null
      | undefined;
    scrollParent?.addEventListener("scroll", onMove, { passive: true });
    return () => {
      window.removeEventListener("resize", onMove);
      scrollParent?.removeEventListener("scroll", onMove);
    };
  }, [open, value]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (anchorRef.current?.contains(t)) return;
      if (listRef.current?.contains(t)) return;
      setOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const list =
    open && filtered.length > 0 && menuBox ? (
      <ul
        role="listbox"
        ref={listRef}
        style={{
          position: "fixed",
          top: menuBox.top,
          left: menuBox.left,
          width: menuBox.width,
          zIndex: 200000,
          pointerEvents: "auto",
        }}
        className="max-h-48 overflow-auto rounded-md border border-input bg-popover text-popover-foreground shadow-md"
      >
        {filtered.map((u) => (
          <li key={u}>
            <button
              type="button"
              className="hover:bg-accent w-full px-3 py-2 text-left text-sm"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onChange(u);
                setOpen(false);
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {u}
            </button>
          </li>
        ))}
      </ul>
    ) : null;

  return (
    <div ref={anchorRef} className="relative w-full min-w-0">
      <Input
        ref={inputRef}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        className="h-11 w-full min-w-0 pr-10"
      />
      <button
        type="button"
        aria-label="Открыть список единиц"
        className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 flex w-10 items-center justify-center"
        onMouseDown={(e) => {
          e.preventDefault();
          setOpen((prev) => !prev);
          inputRef.current?.focus();
        }}
      >
        <ChevronDownIcon className="h-4 w-4" />
      </button>
      {list ? createPortal(list, document.body) : null}
    </div>
  );
}

export const ExercisesCreate: FC<ExercisesCreateProps> = ({
  close,
  exercises,
  onCreated,
}) => {
  const [form, setForm] = useState<ApiSchemas["ExerciseTypeCreateBody"]>({
    name: "",
    muscleGroups: ["strength"],
    description: "",
    favorite: false,
    restTime: 0,
  });

  const { overlayStyle, contentRef } = usePhoneSheet(close);
  const [selectedMuscles, setSelectedMuscles] = useState<string[]>([]);
  const [unitRows, setUnitRows] = useState<UnitRow[]>(() => defaultUnitRows());
  const { create, isPending } = useCreateExercises();
  const { change } = useChangeExercises();

  const muscleGroups = [
    "Грудь",
    "Спина",
    "Плечи",
    "Бицепс",
    "Трицепс",
    "Пресс",
    "Ноги",
    "Ягодицы",
    "Икры",
    "Бицепс бедра",
    "Трапеции",
    "Предплечья",
  ];

  const handleChange = (field: string, value: string | string[] | boolean) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const toggleMuscle = (muscle: string) => {
    setSelectedMuscles((prev) =>
      prev.includes(muscle)
        ? prev.filter((m) => m !== muscle)
        : [...prev, muscle],
    );
  };

  const addExercise = () => {
    if (!form.name || isPending) return;

    create({
      ...form,
      muscleGroups: selectedMuscles,
      units:
        normalizeUnits(unitRows).length > 0
          ? normalizeUnits(unitRows)
          : normalizeUnits(defaultUnitRows()),
    });

    onCreated?.();
    close();
  };

  const changeExercises = () => {
    if (!form.name || isPending || !exercises) return;
    change({
      ...form,
      id: exercises.id,
      muscleGroups: selectedMuscles,
      units:
        normalizeUnits(unitRows).length > 0
          ? normalizeUnits(unitRows)
          : normalizeUnits(defaultUnitRows()),
    });
    close();
  };

  useEffect(() => {
    if (exercises) {
      setForm({
        ...exercises,
        restTime: normalizeRestTime(exercises.restTime),
      });
      setSelectedMuscles(exercises.muscleGroups);
      const fromApi = exercises.units?.filter((u) => u.trim());
      setUnitRows(
        fromApi?.length
          ? fromApi.slice(0, MAX_UNITS).map((u) => newUnitRow(u))
          : defaultUnitRows(),
      );
    } else {
      setUnitRows(defaultUnitRows());
    }
  }, [exercises]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 max-md:items-stretch max-md:p-0"
      style={overlayStyle}
    >
      <Card
        role="dialog"
        aria-modal="true"
        aria-labelledby="exercise-create-title"
        className="flex min-h-0 w-full max-w-2xl max-h-[90vh] flex-col gap-0 overflow-hidden py-0 max-md:h-full max-md:max-h-none max-md:max-w-none max-md:rounded-none"
      >
        <CardHeader className="shrink-0 gap-0 border-b px-5! py-3! max-md:px-3! max-md:pt-[max(0.5rem,env(safe-area-inset-top))]! max-md:pb-2!">
          <div className="flex items-center justify-between gap-2">
            <CardTitle
              id="exercise-create-title"
              className="min-w-0 flex-1 truncate text-base sm:text-xl"
            >
              {exercises ? "Редактирование упражнения" : "Создание упражнения"}
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={close}
              className="h-8 w-8 shrink-0 p-0"
            >
              <XIcon className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>

        <CardContent
          ref={contentRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 max-md:px-3"
        >
          <div className="space-y-4 py-3 max-md:space-y-3 max-md:py-2">
            <div className="space-y-4">
              <div className="space-y-3">
                <div>
                  <Label htmlFor="name" className="mb-2 block">
                    Название упражнения *
                  </Label>
                  <Input
                    id="name"
                    placeholder="Например: Жим штанги лежа"
                    value={form.name}
                    onChange={(e) => handleChange("name", e.target.value)}
                    className="w-full h-12 text-lg"
                  />
                </div>

                <div>
                  <Label className="mb-2 block">Мышечные группы</Label>
                  <div className="flex flex-wrap gap-2">
                    {muscleGroups.map((muscle) => (
                      <Badge
                        key={muscle}
                        variant={
                          selectedMuscles.includes(muscle)
                            ? "default"
                            : "outline"
                        }
                        className="cursor-pointer transition-all hover:scale-105"
                        onClick={() => toggleMuscle(muscle)}
                      >
                        {muscle}
                        {selectedMuscles.includes(muscle) && (
                          <XIcon className="ml-1 h-3 w-3" />
                        )}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div>
                  <Label className="mb-2 block">Единицы измерения</Label>
                  <p className="text-muted-foreground text-sm mb-2">
                    Выберите из списка или введите свою; можно указать несколько
                    значений.
                  </p>
                  <div className="space-y-2">
                    {unitRows.map((row, index) => (
                      <div key={row.id} className="flex gap-2 items-center">
                        <div className="min-w-0 flex-1">
                          <GymUnitCombo
                            placeholder="Например: кг"
                            value={row.value}
                            onChange={(v) =>
                              setUnitRows((prev) =>
                                prev.map((r, i) =>
                                  i === index ? { ...r, value: v } : r,
                                ),
                              )
                            }
                          />
                        </div>
                        {unitRows.length > 1 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-11 w-11 shrink-0"
                            onClick={() =>
                              setUnitRows((prev) =>
                                prev.filter((_, i) => i !== index),
                              )
                            }
                            aria-label="Удалить единицу"
                          >
                            <Trash2Icon className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      disabled={unitRows.length >= MAX_UNITS}
                      onClick={() =>
                        setUnitRows((prev) =>
                          prev.length >= MAX_UNITS
                            ? prev
                            : [...prev, newUnitRow()],
                        )
                      }
                    >
                      <PlusIcon className="h-4 w-4" />
                      Добавить единицу
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            <ToggleAddFavorite
              favorite={form.favorite || false}
              handleChange={() => handleChange("favorite", !form.favorite)}
              description="Добавляет упражнение в избранное"
            />
          </div>
        </CardContent>

        <div className="bg-muted shrink-0 border-t px-5 py-3 max-md:px-3 max-md:pt-2 max-md:pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-end gap-2 max-md:flex-col max-md:items-stretch">
            <Button
              variant="ghost"
              onClick={close}
              disabled={isPending}
              className="max-md:h-auto max-md:w-full max-md:whitespace-normal"
            >
              Отмена
            </Button>

            {!exercises ? (
              <Button
                onClick={addExercise}
                disabled={!form.name || isPending}
                className="gap-2 max-md:h-auto max-md:w-full max-md:whitespace-normal"
              >
                {isPending ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    Создание...
                  </>
                ) : (
                  <>
                    <PlusIcon className="h-5 w-5" />
                    Создать упражнение
                  </>
                )}
              </Button>
            ) : (
              <Button
                onClick={changeExercises}
                disabled={!form.name || isPending}
                className="gap-2 max-md:h-auto max-md:w-full max-md:whitespace-normal"
              >
                {" "}
                Сохранить изменения
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>,
    document.body,
  );
};
