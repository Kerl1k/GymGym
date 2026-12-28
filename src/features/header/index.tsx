import { useState, useEffect } from "react";

import {
  MoonIcon,
  SunIcon,
  MenuIcon,
  XIcon,
  CloudOffIcon,
  RefreshCwIcon,
} from "lucide-react";
import { Link } from "react-router-dom";

import { connectivityStore, syncEngine } from "@/entities/offline";
import { useSession } from "@/entities/session/session";
import { useMobxSelector } from "@/shared/lib/useMobxSelector";
import { ROUTES } from "@/shared/model/routes";
import { Badge } from "@/shared/ui/kit/badge";
import { Button } from "@/shared/ui/kit/button";

type AppHeaderProps = {
  darkMode: boolean;
  setDarkMode: (value: boolean) => void;
};

export function AppHeader({ darkMode, setDarkMode }: AppHeaderProps) {
  const { session, logout } = useSession();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const syncBadge = useMobxSelector(() => {
    if (!connectivityStore.isOnline) return "offline" as const;
    if (syncEngine.status === "syncing" || syncEngine.pendingCount > 0) {
      return "syncing" as const;
    }
    if (syncEngine.status === "error") return "error" as const;
    return null;
  });

  const toggleDarkMode = () => {
    setDarkMode(!darkMode);
  };

  const toggleMenu = () => {
    setIsMenuOpen(!isMenuOpen);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      const header = document.querySelector("header");
      const menuButton = document.querySelector(
        'button[aria-label="Close menu"]',
      ) as HTMLElement;

      if (
        isMenuOpen &&
        header &&
        !header.contains(target) &&
        menuButton &&
        !menuButton.contains(target)
      ) {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener("click", handleClickOutside);
    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, [isMenuOpen]);

  if (!session) {
    return null;
  }

  return (
    <header className="bg-background/80 backdrop-blur-sm border-b border-border/20 shadow-sm py-4 px-4 sm:px-6 mb-6 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Link to={ROUTES.HOME} className="shrink-0">
            <div className="whitespace-nowrap text-xl font-bold text-gradient animate-fade-in sm:text-2xl">
              ⛄ Gym Note ⛄
            </div>
          </Link>
          {syncBadge === "offline" && (
            <Badge
              variant="warning"
              className="max-w-full gap-1 whitespace-normal"
            >
              <CloudOffIcon className="h-3 w-3 shrink-0" />
              Оффлайн
            </Badge>
          )}
          {syncBadge === "syncing" && (
            <Badge
              variant="info"
              className="max-w-full gap-1 whitespace-normal"
            >
              <RefreshCwIcon className="h-3 w-3 shrink-0 animate-spin" />
              Синхронизация
            </Badge>
          )}
          {syncBadge === "error" && (
            <Badge
              variant="warning"
              className="max-w-full cursor-pointer gap-1 whitespace-normal"
              onClick={() => void syncEngine.flush({ force: true })}
            >
              <RefreshCwIcon className="h-3 w-3 shrink-0" />
              Ошибка синхронизации
            </Badge>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={toggleMenu}
          className="shrink-0 sm:hidden hover:bg-accent hover:text-accent-foreground transition-all"
          aria-label={isMenuOpen ? "Close menu" : "Open menu"}
        >
          {isMenuOpen ? (
            <XIcon className="h-5 w-5" />
          ) : (
            <MenuIcon className="h-5 w-5" />
          )}
        </Button>
        <nav
          className={`flex items-center gap-1 sm:gap-2 flex-wrap ${isMenuOpen ? "flex" : "hidden sm:flex"} ${isMenuOpen ? "absolute top-full left-0 w-full bg-background/95 backdrop-blur-sm border-b border-border/20 shadow-sm p-4 sm:static sm:w-auto sm:p-0 sm:border-none sm:shadow-none" : ""}`}
        >
          <Button
            variant="ghost"
            className="justify-start text-sm sm:text-base hover-lift"
            asChild
          >
            <Link to={ROUTES.HOME} onClick={() => setIsMenuOpen(false)}>
              Упражнения
            </Link>
          </Button>
          <Button
            variant="ghost"
            className="justify-start text-sm sm:text-base hover-lift"
            asChild
          >
            <Link
              to={ROUTES.ACTIVE_TRAINING}
              onClick={() => setIsMenuOpen(false)}
            >
              Активная тренировка
            </Link>
          </Button>
          <Button
            variant="ghost"
            className="justify-start text-sm sm:text-base hover-lift"
            asChild
          >
            <Link to={ROUTES.STATISTICS} onClick={() => setIsMenuOpen(false)}>
              Статистика
            </Link>
          </Button>
          <Button
            variant="ghost"
            className="justify-start text-sm sm:text-base hover-lift"
            asChild
          >
            <Link
              to={ROUTES.YEAR_REVIEW}
              onClick={() => setIsMenuOpen(false)}
            >
              Итоги 2026
            </Link>
          </Button>
          <Button
            variant="ghost"
            className="justify-start text-sm sm:text-base hover-lift"
            asChild
          >
            <Link to={ROUTES.TRAINING} onClick={() => setIsMenuOpen(false)}>
              Тренировки
            </Link>
          </Button>
          <Button
            variant="ghost"
            className="justify-start text-sm sm:text-base hover-lift"
            asChild
          >
            <Link to={ROUTES.USERS} onClick={() => setIsMenuOpen(false)}>
              Пользователи
            </Link>
          </Button>

          <div className="mt-3 flex w-full min-w-0 items-center gap-3 border-t border-border/20 pt-3 sm:hidden">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                toggleDarkMode();
                setIsMenuOpen(false);
              }}
              className="shrink-0 hover:bg-accent hover:text-accent-foreground transition-all"
              aria-label={
                darkMode ? "Switch to light mode" : "Switch to dark mode"
              }
            >
              {darkMode ? (
                <SunIcon className="h-5 w-5" />
              ) : (
                <MoonIcon className="h-5 w-5" />
              )}
            </Button>

            <Link
              to={ROUTES.PROFILE}
              onClick={() => setIsMenuOpen(false)}
              className="min-w-0 flex-1"
            >
              <span className="block truncate text-sm text-muted-foreground hover:text-foreground transition-colors">
                {session.email}
              </span>
            </Link>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                logout();
                setIsMenuOpen(false);
              }}
              className="shrink-0 hover:bg-destructive/10 border-destructive/20 hover:border-destructive/40 transition-all"
            >
              Выйти
            </Button>
          </div>
        </nav>
        <div className="hidden sm:flex items-center gap-3 sm:gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleDarkMode}
            className="hover:bg-accent hover:text-accent-foreground transition-all"
            aria-label={
              darkMode ? "Switch to light mode" : "Switch to dark mode"
            }
          >
            {darkMode ? (
              <SunIcon className="h-5 w-5" />
            ) : (
              <MoonIcon className="h-5 w-5" />
            )}
          </Button>
          <Link to={ROUTES.PROFILE}>
            <span className="text-sm sm:text-base text-muted-foreground hover:text-foreground transition-colors">
              {session.email}
            </span>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={() => logout()}
            className="hover:bg-destructive/10 border-destructive/20 hover:border-destructive/40 transition-all"
          >
            Выйти
          </Button>
        </div>
      </div>
    </header>
  );
}
