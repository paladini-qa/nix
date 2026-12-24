import { useEffect } from "react";

// iOS Safari and Android Chrome may resize only the visual viewport for the keyboard.
export function useMobileVisualViewport(enabled: boolean) {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!enabled || !viewport) return;

    const root = document.documentElement;
    const clear = () => {
      root.removeAttribute("data-mobile-keyboard");
      root.style.removeProperty("--nix-mobile-viewport-height");
      root.style.removeProperty("--nix-mobile-viewport-top");
    };
    const update = () => {
      const active = document.activeElement;
      const editing = active instanceof HTMLElement && (
        active.matches('textarea, input:not([readonly], [disabled], [type="checkbox"], [type="radio"], [type="button"], [type="submit"])') || active.isContentEditable
      );
      const keyboard = viewport.scale < 1.05 && window.innerHeight - viewport.height > 100 && (
        editing || root.hasAttribute("data-mobile-keyboard")
      );
      if (keyboard) {
        root.setAttribute("data-mobile-keyboard", "");
        root.style.setProperty("--nix-mobile-viewport-height", `${viewport.height}px`);
        root.style.setProperty("--nix-mobile-viewport-top", `${viewport.offsetTop}px`);
      } else {
        clear();
      }
    };

    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    document.addEventListener("focusin", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      document.removeEventListener("focusin", update);
      clear();
    };
  }, [enabled]);
}
