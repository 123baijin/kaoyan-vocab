import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { WallpaperItem } from '../types';

interface WallpaperLayerProps {
  enabled: boolean;
  wallpaper: WallpaperItem | null;
  quoteStyle: 'poster' | 'pill' | 'off';
  dark: boolean;
  focusMode?: boolean;
}

export function WallpaperLayer({
  enabled,
  wallpaper,
  quoteStyle,
  dark,
  focusMode = false,
}: WallpaperLayerProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [displayed, setDisplayed] = useState<WallpaperItem | null>(() =>
    enabled ? wallpaper : null
  );
  const [prevUrl, setPrevUrl] = useState<string | null>(null);
  const [transitionId, setTransitionId] = useState(0);
  const loadedUrlRef = useRef<string | null>(enabled && wallpaper ? wallpaper.url : null);

  useEffect(() => {
    if (!enabled || !wallpaper) {
      loadedUrlRef.current = null;
      setDisplayed(null);
      setPrevUrl(null);
      setTransitionId(0);
      return;
    }

    if (!loadedUrlRef.current) {
      loadedUrlRef.current = wallpaper.url;
      setDisplayed(wallpaper);
      setPrevUrl(null);
      setTransitionId(0);
      return;
    }

    if (wallpaper.url === loadedUrlRef.current) {
      setDisplayed(wallpaper);
      return;
    }

    let cancelled = false;
    const preload = new Image();
    preload.src = wallpaper.url;

    const performSwap = () => {
      if (cancelled) return;
      const oldUrl = loadedUrlRef.current;
      loadedUrlRef.current = wallpaper.url;
      setPrevUrl(oldUrl);
      setDisplayed(wallpaper);
      setTransitionId((n) => n + 1);
    };

    if (preload.complete) {
      performSwap();
    } else {
      preload.onload = performSwap;
      preload.onerror = performSwap;
    }

    return () => {
      cancelled = true;
    };
  }, [enabled, wallpaper?.id, wallpaper?.url]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!prevUrl) return;
    const timer = setTimeout(() => setPrevUrl(null), 750);
    return () => clearTimeout(timer);
  }, [prevUrl]);

  const activeTarget = displayed ?? wallpaper;
  if (!enabled || !activeTarget) return null;

  return (
    <>
      <div className="fixed inset-0 -z-20 pointer-events-none overflow-hidden">
        {prevUrl && (
          <img
            src={prevUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-100"
          />
        )}
        <img
          key={transitionId > 0 ? `${activeTarget.url}-${transitionId}` : activeTarget.url}
          src={activeTarget.url}
          alt={activeTarget.title}
          className={`absolute inset-0 w-full h-full object-cover ${
            transitionId > 0 ? 'wallpaper-fade-in' : 'opacity-100'
          }`}
        />
        <div
          className={`absolute inset-0 transition-colors duration-500 ${
            dark
              ? 'bg-gradient-to-b from-black/55 via-black/45 to-black/72'
              : 'bg-gradient-to-b from-[#faf7f2]/38 via-[#faf7f2]/18 to-[#1f1a17]/32'
          }`}
        />
      </div>

      {quoteStyle === 'poster' && activeTarget.quote && (
        <div
          className={`hidden md:flex fixed bottom-4 z-10 pointer-events-none ${
            focusMode ? 'left-6' : 'left-68'
          }`}
        >
          {collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-black/50 hover:bg-black/65 text-white/95 backdrop-blur-md border border-white/15 shadow-sm cursor-pointer transition-colors"
            >
              <span>☀ 展开上岸寄语</span>
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          ) : (
            <div className="pointer-events-auto max-w-md px-4 py-3 rounded-2xl bg-black/48 backdrop-blur-md border border-white/15 text-white shadow-lg space-y-1">
              <div className="flex items-center justify-between gap-3">
                <div className="text-[11px] uppercase tracking-widest text-amber-300/95 font-semibold">
                  ☀ {activeTarget.title} · 每日上岸寄语
                </div>
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  title="暂时收起寄语卡片"
                  className="inline-flex items-center gap-0.5 text-[11px] text-white/70 hover:text-white cursor-pointer"
                >
                  <span>收起</span>
                  <ChevronDown className="w-3 h-3" />
                </button>
              </div>
              <div className="font-serif-word text-base lg:text-lg font-bold leading-snug tracking-wide">
                “{activeTarget.quote}”
              </div>
              {activeTarget.subQuote && (
                <div className="text-xs text-white/80 italic font-serif-word">
                  {activeTarget.subQuote}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {quoteStyle === 'pill' && activeTarget.quote && (
        <div
          className={`hidden lg:flex fixed bottom-4 z-20 pointer-events-none ${
            focusMode ? 'left-6' : 'left-68'
          }`}
        >
          <div className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-black/45 text-white/95 backdrop-blur-md shadow-sm">
            ☀ {activeTarget.title} · {activeTarget.quote}
          </div>
        </div>
      )}
    </>
  );
}
