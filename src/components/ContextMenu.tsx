import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ForwardIcon } from "./WinIcons";

export type ContextMenuEntry =
  | {
      kind: "header";
      id: string;
      label: string;
      sublabel?: string;
    }
  | {
      kind: "separator";
      id: string;
    }
  | {
      kind: "action";
      id: string;
      label: string;
      icon?: ReactNode;
      hint?: string;
      danger?: boolean;
      disabled?: boolean;
      onSelect: () => void;
    }
  | {
      kind: "submenu";
      id: string;
      label: string;
      icon?: ReactNode;
      disabled?: boolean;
      children: ContextMenuEntry[];
    };

export interface ContextMenuState {
  x: number;
  y: number;
  entries: ContextMenuEntry[];
}

interface ContextMenuProps {
  menu: ContextMenuState | null;
  onClose: () => void;
}

export default function ContextMenu({ menu, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  const [openSubId, setOpenSubId] = useState<string | null>(null);
  const [flipSubLeft, setFlipSubLeft] = useState(false);

  useEffect(() => {
    setOpenSubId(null);
  }, [menu]);

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const pad = 8;
    const maxW = window.innerWidth;
    const maxH = window.innerHeight;

    let left = menu.x;
    let top = menu.y;

    if (left + rect.width + pad > maxW) {
      left = Math.max(pad, maxW - rect.width - pad);
    }
    if (top + rect.height + pad > maxH) {
      top = Math.max(pad, maxH - rect.height - pad);
    }

    setCoords({ left, top });
    setFlipSubLeft(left + rect.width + 215 > maxW);
  }, [menu]);

  useEffect(() => {
    if (!menu) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    const handleBlur = () => onClose();

    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleBlur);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const renderEntry = (entry: ContextMenuEntry, isSub = false) => {
    if (entry.kind === "separator") {
      return <div key={entry.id} className="nt-ctx-separator" role="separator" />;
    }

    if (entry.kind === "header") {
      return (
        <div key={entry.id} className="nt-ctx-header">
          <span className="nt-ctx-header-title">{entry.label}</span>
          {entry.sublabel && (
            <span className="nt-ctx-header-sub">{entry.sublabel}</span>
          )}
        </div>
      );
    }

    if (entry.kind === "submenu") {
      const isOpen = openSubId === entry.id;
      return (
        <div
          key={entry.id}
          className="nt-ctx-subwrap"
          onMouseEnter={() => {
            if (!entry.disabled) setOpenSubId(entry.id);
          }}
        >
          <button
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={isOpen}
            disabled={entry.disabled}
            className={`nt-ctx-item ${isOpen ? "is-open" : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              if (!entry.disabled) {
                setOpenSubId((cur) => (cur === entry.id ? null : entry.id));
              }
            }}
          >
            <span className="nt-ctx-item-left">
              {entry.icon && <span className="nt-ctx-icon">{entry.icon}</span>}
              <span>{entry.label}</span>
            </span>
            <ForwardIcon className="nt-ctx-chevron" />
          </button>

          {isOpen && (
            <div
              className={`nt-ctx-menu nt-ctx-submenu ${
                flipSubLeft ? "is-flip-left" : ""
              }`}
              role="menu"
            >
              {entry.children.map((child) => renderEntry(child, true))}
            </div>
          )}
        </div>
      );
    }

    return (
      <button
        key={entry.id}
        type="button"
        role="menuitem"
        disabled={entry.disabled}
        className={`nt-ctx-item ${entry.danger ? "is-danger" : ""}`}
        onMouseEnter={() => {
          if (!isSub) setOpenSubId(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (entry.disabled) return;
          onClose();
          entry.onSelect();
        }}
      >
        <span className="nt-ctx-item-left">
          {entry.icon && <span className="nt-ctx-icon">{entry.icon}</span>}
          <span>{entry.label}</span>
        </span>
        {entry.hint && <span className="nt-ctx-hint mono-sm">{entry.hint}</span>}
      </button>
    );
  };

  return (
    <div
      ref={menuRef}
      className="nt-ctx-menu"
      role="menu"
      style={{ left: coords.left, top: coords.top }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {menu.entries.map((entry) => renderEntry(entry))}
    </div>
  );
}
