import { type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Coins, ArrowLeft, Menu, House, Search, FileCheck, CircleUserRound, Palette, Sun, Moon, LogOut, Plus, FolderOpen } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useState, useEffect } from "react";

interface BackToProps {
  label: string;
  path: string;
  position?: "top" | "bottom";
}

interface Props {
  children: ReactNode;
  showBackTo?: BackToProps;
}

export default function BhishiLayout({ children, showBackTo }: Props) {
  const navigate = useNavigate();
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    return (localStorage.getItem("theme") as "dark" | "light") || "dark";
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "light") {
      root.classList.add("light");
      root.classList.remove("dark");
    } else {
      root.classList.remove("light");
      root.classList.add("dark");
    }
    localStorage.setItem("theme", theme);
  }, [theme]);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-border/40 bg-background/90 backdrop-blur-md">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            className="inline-flex items-center gap-2 text-left"
            onClick={() => navigate("/")}
            aria-label="Go to home"
          >
            <div className="h-9 w-9 rounded-lg gradient-primary grid place-items-center shadow-lg shadow-primary/20">
              <Coins className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <p className="font-display font-semibold leading-none">Chitti Bhishi</p>
              <p className="text-xs text-muted-foreground">Smart chit management</p>
            </div>
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="icon" className="rounded-full" aria-label="Open menu">
                <Menu className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[180px]">
              <DropdownMenuLabel>Navigation</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate("/")}>
                <House className="mr-2 h-4 w-4" /> Home
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate("/bhishi")}>
                <FileCheck className="mr-2 h-4 w-4" /> Bhishi
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate("/profile")}>
                <CircleUserRound className="mr-2 h-4 w-4" /> Profile
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Palette className="mr-2 h-4 w-4" /> Theme
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem
                    onClick={() => setTheme("light")}
                    className={theme === "light" ? "bg-accent text-accent-foreground font-medium" : ""}
                  >
                    <Sun className="mr-2 h-4 w-4" /> Light
                    {theme === "light" && <span className="ml-auto text-xs">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setTheme("dark")}
                    className={theme === "dark" ? "bg-accent text-accent-foreground font-medium" : ""}
                  >
                    <Moon className="mr-2 h-4 w-4" /> Dark
                    {theme === "dark" && <span className="ml-auto text-xs">✓</span>}
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="p-4 max-w-2xl mx-auto min-h-[calc(100vh-72px)]">
        {showBackTo && showBackTo.position !== "bottom" && (
          <div className="flex justify-center mb-4">
            <Button
              variant="ghost"
              size="sm"
              className="gap-2 rounded-full px-4 border border-border/60 bg-secondary/35 text-foreground hover:bg-secondary/55"
              onClick={() => navigate(showBackTo.path)}
              aria-label={`Back to ${showBackTo.label}`}
              title={`Back to ${showBackTo.label}`}
            >
              <ArrowLeft className="w-4 h-4" /> {showBackTo.label}
            </Button>
          </div>
        )}
        {children}
        {showBackTo && showBackTo.position === "bottom" && (
          <div className="flex justify-center mt-4">
            <Button
              variant="ghost"
              size="sm"
              className="gap-2 rounded-full px-4 border border-border/60 bg-secondary/35 text-foreground hover:bg-secondary/55"
              onClick={() => navigate(showBackTo.path)}
              aria-label={`Back to ${showBackTo.label}`}
              title={`Back to ${showBackTo.label}`}
            >
              <ArrowLeft className="w-4 h-4" /> {showBackTo.label}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
