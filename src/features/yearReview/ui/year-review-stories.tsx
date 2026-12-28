import { useCallback, useEffect, useRef, useState } from "react";

import { XIcon } from "lucide-react";
import { createPortal } from "react-dom";

import { Button } from "@/shared/ui/kit/button";

import {
  buildYearReviewSlides,
  type YearReviewSlide,
} from "../model/year-review-slides";
import { YEAR_REVIEW_YEAR, type YearReviewStats } from "../model/year-review-stats";

import styles from "./year-review-stories.module.scss";

type YearReviewStoriesProps = {
  stats: YearReviewStats;
  onFinish: () => void;
};

export function YearReviewStories({ stats, onFinish }: YearReviewStoriesProps) {
  const slides = buildYearReviewSlides(stats);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const holdTimerRef = useRef<number | null>(null);
  const skipClickRef = useRef(false);

  const current = slides[index] ?? slides[0];
  const isLast = index >= slides.length - 1;

  const goNext = useCallback(() => {
    setIndex((currentIndex) => {
      if (currentIndex >= slides.length - 1) {
        onFinish();
        return currentIndex;
      }
      return currentIndex + 1;
    });
  }, [onFinish, slides.length]);

  const goPrev = useCallback(() => {
    setIndex((currentIndex) => Math.max(0, currentIndex - 1));
  }, []);

  const clearHoldTimer = () => {
    if (holdTimerRef.current != null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handleHoldStart = () => {
    clearHoldTimer();
    holdTimerRef.current = window.setTimeout(() => {
      skipClickRef.current = true;
      setPaused(true);
    }, 180);
  };

  const handleHoldEnd = () => {
    clearHoldTimer();
    setPaused(false);
  };

  const handleTap = (action: () => void) => {
    if (skipClickRef.current) {
      skipClickRef.current = false;
      return;
    }
    action();
  };

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onFinish();
        return;
      }
      if (event.key === "ArrowRight" || event.key === " ") {
        event.preventDefault();
        goNext();
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, onFinish]);

  return createPortal(
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={`Итоги ${YEAR_REVIEW_YEAR}`}
    >
      <div className={styles.bars}>
        {slides.map((slide, slideIndex) => (
          <div key={slide.id} className={styles.bar}>
            <div
              key={
                slideIndex === index
                  ? `active-${index}`
                  : slideIndex < index
                    ? "done"
                    : "wait"
              }
              className={[
                styles.barFill,
                slideIndex < index ? styles.barFillDone : "",
                slideIndex === index ? styles.barFillActive : "",
                slideIndex === index && paused ? styles.barFillPaused : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onAnimationEnd={
                slideIndex === index && !paused ? goNext : undefined
              }
            />
          </div>
        ))}
      </div>

      <div className={styles.top}>
        <span className={styles.yearLabel}>{YEAR_REVIEW_YEAR}</span>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Пропустить"
          onClick={onFinish}
        >
          <XIcon className="h-5 w-5" />
        </Button>
      </div>

      <div className={styles.body}>
        <button
          type="button"
          className={styles.hitLeft}
          aria-label="Предыдущий слайд"
          onClick={() => handleTap(goPrev)}
          onPointerDown={handleHoldStart}
          onPointerUp={handleHoldEnd}
          onPointerCancel={handleHoldEnd}
        />
        <button
          type="button"
          className={styles.hitRight}
          aria-label={isLast ? "Открыть сводку" : "Следующий слайд"}
          onClick={() => handleTap(goNext)}
          onPointerDown={handleHoldStart}
          onPointerUp={handleHoldEnd}
          onPointerCancel={handleHoldEnd}
        />
        {current ? <StorySlide slide={current} onFinish={onFinish} /> : null}
      </div>
    </div>,
    document.body,
  );
}

type StorySlideProps = {
  slide: YearReviewSlide;
  onFinish: () => void;
};

function StorySlide({ slide, onFinish }: StorySlideProps) {
  return (
    <div className={styles.slide}>
      <div className={styles.eyebrow}>{slide.eyebrow}</div>
      {slide.value ? <div className={styles.value}>{slide.value}</div> : null}
      <h2 className={styles.title}>{slide.title}</h2>
      {slide.caption ? (
        <p className={styles.caption}>{slide.caption}</p>
      ) : null}
      {slide.finale ? (
        <Button className={styles.finaleButton} onClick={onFinish}>
          Смотреть цифры
        </Button>
      ) : null}
    </div>
  );
}
