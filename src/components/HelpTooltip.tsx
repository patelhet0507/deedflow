import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle } from 'lucide-react';

interface TooltipCoords {
  top: number;
  left: number;
  placement: 'top' | 'bottom';
  arrowLeft: number;
}

function useFloatingTooltip(delayMs = 80) {
  const anchorRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const id = useId();

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const show = useCallback(() => {
    clearTimer();
    timerRef.current = window.setTimeout(() => setOpen(true), delayMs);
  }, [delayMs]);

  const hide = useCallback(() => {
    clearTimer();
    setOpen(false);
  }, []);

  const toggle = useCallback(() => {
    clearTimer();
    setOpen((prev) => !prev);
  }, []);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    const tip = tipRef.current;
    if (!anchor || !tip) return;

    const aRect = anchor.getBoundingClientRect();
    const tRect = tip.getBoundingClientRect();
    const margin = 12;
    const gap = 8;

    const spaceAbove = aRect.top - margin;
    const spaceBelow = window.innerHeight - aRect.bottom - margin;
    const placement: 'top' | 'bottom' =
      spaceAbove >= tRect.height + gap || spaceAbove >= spaceBelow ? 'top' : 'bottom';

    let top =
      placement === 'top'
        ? aRect.top - tRect.height - gap
        : aRect.bottom + gap;
    top = Math.max(margin, Math.min(top, window.innerHeight - tRect.height - margin));

    const centerX = aRect.left + aRect.width / 2;
    let left = centerX - tRect.width / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - tRect.width - margin));

    const arrowLeft = Math.max(12, Math.min(centerX - left, tRect.width - 12));
    setCoords({ top, left, placement, arrowLeft });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  useEffect(() => () => clearTimer(), []);

  return { anchorRef, tipRef, open, coords, id, show, hide, toggle };
}

function TooltipBubble({
  tipRef,
  id,
  coords,
  text,
}: {
  tipRef: React.RefObject<HTMLDivElement | null>;
  id: string;
  coords: TooltipCoords | null;
  text: string;
}) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={tipRef}
      id={id}
      role="tooltip"
      style={{
        position: 'fixed',
        top: coords ? `${coords.top}px` : '-9999px',
        left: coords ? `${coords.left}px` : '-9999px',
        opacity: coords ? 1 : 0,
      }}
      className="pointer-events-none z-[120] max-w-[280px] rounded-md bg-[#0F172A] px-3 py-2 text-[11px] font-normal leading-relaxed text-white shadow-lg transition-opacity duration-150 normal-case tracking-normal text-left whitespace-normal"
    >
      {coords && (
        <span
          aria-hidden="true"
          style={{ left: `${coords.arrowLeft}px` }}
          className={`absolute h-2 w-2 -translate-x-1/2 rotate-45 bg-[#0F172A] ${
            coords.placement === 'top' ? '-bottom-1' : '-top-1'
          }`}
        />
      )}
      <span className="relative block">{text}</span>
    </div>,
    document.body
  );
}

/**
 * Small crisp "?" help icon placed right next to an important word, heading, tab, or column label.
 * Opens a plain-English explanation on hover, keyboard focus, or tap.
 */
export function InfoHint({
  tip,
  label = 'What does this mean?',
  className = '',
}: {
  tip: string;
  label?: string;
  className?: string;
}) {
  const { anchorRef, tipRef, open, coords, id, show, hide, toggle } = useFloatingTooltip(60);

  return (
    <>
      <span
        ref={(el) => {
          anchorRef.current = el;
        }}
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            toggle();
          }
        }}
        className={`inline-flex items-center justify-center align-middle text-slate-400 hover:text-[#1E3A5F] focus:text-[#1E3A5F] focus:outline-none transition-colors cursor-help shrink-0 ${className}`}
      >
        <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
      {open && <TooltipBubble tipRef={tipRef} id={id} coords={coords} text={tip} />}
    </>
  );
}

/**
 * Renders an important term with a subtle dotted underline and a "?" icon beside it.
 * Hovering over either the word OR the "?" icon shows the plain-English explanation.
 */
export function TermHelp({
  children,
  tip,
  underline = true,
  className = '',
}: {
  children: React.ReactNode;
  tip: string;
  underline?: boolean;
  className?: string;
}) {
  const { anchorRef, tipRef, open, coords, id, show, hide, toggle } = useFloatingTooltip(60);

  return (
    <>
      <span
        ref={(el) => {
          anchorRef.current = el;
        }}
        tabIndex={0}
        aria-describedby={open ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
        className={`inline-flex items-center gap-1 cursor-help focus:outline-none focus-visible:ring-1 focus-visible:ring-[#1E3A5F] rounded-sm ${className}`}
      >
        <span className={underline ? 'underline decoration-dotted decoration-slate-400 underline-offset-2' : ''}>
          {children}
        </span>
        <HelpCircle className="w-3 h-3 text-slate-400 hover:text-[#1E3A5F] shrink-0" aria-hidden="true" />
      </span>
      {open && <TooltipBubble tipRef={tipRef} id={id} coords={coords} text={tip} />}
    </>
  );
}

/**
 * Wraps any input, textarea, select, or placeholder-bearing field so hovering over it
 * shows a clear floating tooltip explaining what to type or select.
 */
export function FieldTip({
  tip,
  children,
  className = 'w-full',
}: {
  tip: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { anchorRef, tipRef, open, coords, id, show, hide } = useFloatingTooltip(80);

  return (
    <>
      <div
        ref={(el) => {
          anchorRef.current = el;
        }}
        title={tip}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className={`relative ${className}`}
      >
        {children}
      </div>
      {open && <TooltipBubble tipRef={tipRef} id={id} coords={coords} text={tip} />}
    </>
  );
}
