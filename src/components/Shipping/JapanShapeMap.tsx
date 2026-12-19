// Peta Jepang dengan batas prefektur asli untuk memilih tujuan; warna = ongkir dari prefektur asal.
// Bentuk prefektur: @svg-maps/japan oleh Victor Cazanave, lisensi CC BY 4.0 (atribusi tampil di bawah peta).
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import japan from "@svg-maps/japan";
import { priceShadeLevels } from "../../utils/priceShade";
import { fitMapLabels, pathLabelPoint } from "../../utils/svgPathLabel";
import { YAMATO_PREFECTURES, type YamatoPrefecture } from "../../utils/yamato";

type MapLocation = { id: string; name: string; path: string };
const MAP = japan as { viewBox: string; locations: MapLocation[] };
const KNOWN = new Set<string>(YAMATO_PREFECTURES);
// Hanya bentuk yang namanya ada di tabel tarif; sisanya digambar abu-abu dan tidak bisa dipilih.
const LOCATIONS = MAP.locations.map((location) => ({
  ...location,
  prefecture: KNOWN.has(location.name) ? (location.name as YamatoPrefecture) : null,
  label: pathLabelPoint(location.path),
}));

// Bagian peta yang ditampilkan: laut kosong di kiri dan bawah dipotong supaya daratan lebih besar.
const CONTENT = { x: 70, y: 0, width: 368, height: 486 };
const ZOOM_STEPS = [1, 1.6, 2.5, 4];
/** Tinggi huruf nama prefektur di layar (px); tetap sama di semua tingkat perbesaran. */
const LABEL_PX = 11;
const DRAG_THRESHOLD_PX = 5;

// Navy merek dari terang (termurah) ke gelap (termahal).
const NAVY = "#0B2545";
const SHADE_OPACITY = [0.1, 0.25, 0.45, 0.7, 1];
const ORANGE = "#F26522";
const ORIGIN_STROKE = "#10B981";

const yen = (value: number) => `¥${new Intl.NumberFormat("id-ID").format(value)}`;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function JapanShapeMap({
  origin,
  destination,
  priceFor,
  onSelect,
}: {
  origin: YamatoPrefecture;
  destination: YamatoPrefecture | "";
  /** Ongkir dari asal ke prefektur itu; null jika tarifnya tidak ada. */
  priceFor: (prefecture: YamatoPrefecture) => number | null;
  onSelect: (prefecture: YamatoPrefecture) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [zoomIndex, setZoomIndex] = useState(0);
  const [center, setCenter] = useState({ x: CONTENT.x + CONTENT.width / 2, y: CONTENT.y + CONTENT.height / 2 });
  const [hovered, setHovered] = useState<YamatoPrefecture | null>(null);
  const drag = useRef<{ pointerId: number; startX: number; startY: number; centerX: number; centerY: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const measure = () => setFrame({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Tampilan dasar: seluruh isi peta muat di bingkai; perbesaran mempersempitnya.
  const zoom = ZOOM_STEPS[zoomIndex];
  const frameRatio = frame.width > 0 && frame.height > 0 ? frame.width / frame.height : CONTENT.width / CONTENT.height;
  const baseWidth = Math.max(CONTENT.width, CONTENT.height * frameRatio);
  const baseHeight = baseWidth / frameRatio;
  const viewWidth = baseWidth / zoom;
  const viewHeight = baseHeight / zoom;
  const baseCenterX = CONTENT.x + CONTENT.width / 2;
  const baseCenterY = CONTENT.y + CONTENT.height / 2;
  const limitX = (baseWidth - viewWidth) / 2;
  const limitY = (baseHeight - viewHeight) / 2;
  const viewCenterX = clamp(center.x, baseCenterX - limitX, baseCenterX + limitX);
  const viewCenterY = clamp(center.y, baseCenterY - limitY, baseCenterY + limitY);
  const pxPerUnit = frame.width > 0 ? frame.width / viewWidth : 1;
  const fontSize = LABEL_PX / pxPerUnit;

  const prices = LOCATIONS.map((location) => (location.prefecture ? priceFor(location.prefecture) : null));
  const levels = priceShadeLevels(prices, SHADE_OPACITY.length);
  const known = prices.filter((price): price is number => price !== null);
  const focus = hovered ?? (destination || null);
  const focusPrice = focus ? priceFor(focus) : null;

  // Nama yang muat pada perbesaran ini; tujuan dan asal didahulukan, lalu prefektur terluas.
  const shownLabels = useMemo(() => {
    const labels = LOCATIONS.flatMap((location) =>
      location.prefecture && location.label
        ? [
            {
              id: location.id,
              text: location.prefecture,
              x: location.label.x,
              y: location.label.y,
              priority:
                (location.prefecture === destination ? 2e6 : location.prefecture === origin ? 1e6 : 0) +
                location.label.width * location.label.height,
            },
          ]
        : [],
    );
    return new Set(fitMapLabels(labels, fontSize));
  }, [fontSize, destination, origin]);
  const hiddenLabelCount = LOCATIONS.filter((location) => location.prefecture && !shownLabels.has(location.id)).length;

  // Asal dan tujuan digambar terakhir supaya garis tepinya tidak tertutup tetangganya.
  const order = LOCATIONS.map((_, index) => index).sort((a, b) => {
    const rank = (index: number) => (LOCATIONS[index].prefecture === destination ? 2 : LOCATIONS[index].prefecture === origin ? 1 : 0);
    return rank(a) - rank(b);
  });

  const changeZoom = (nextIndex: number) => {
    const next = clamp(nextIndex, 0, ZOOM_STEPS.length - 1);
    // Saat pertama memperbesar, arahkan ke tujuan yang dipilih (atau asal) supaya tidak perlu mencari lagi.
    if (zoomIndex === 0 && next > 0) {
      const target = LOCATIONS.find((location) => location.prefecture === (destination || origin))?.label;
      if (target) setCenter({ x: target.x, y: target.y });
    } else {
      setCenter({ x: viewCenterX, y: viewCenterY });
    }
    setZoomIndex(next);
  };

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    suppressClick.current = false;
    if (zoom === 1) return;
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, centerX: viewCenterX, centerY: viewCenterY, moved: false };
  };
  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (!state.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      state.moved = true;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setCenter({ x: state.centerX - dx / pxPerUnit, y: state.centerY - dy / pxPerUnit });
  };
  const handlePointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  };

  const choose = (prefecture: YamatoPrefecture) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    onSelect(prefecture);
  };

  const zoomButtonClass =
    "grid h-11 w-11 place-items-center rounded-xl border border-surface-border bg-white/95 text-brand-navy shadow-xs transition-colors hover:border-brand-navy/30 disabled:opacity-40";

  return (
    <div>
      <p aria-live="polite" className="mb-2 min-h-[20px] text-sm font-bold text-brand-navyDark">
        {focus ? (
          <>
            {origin} → {focus}
            {focusPrice !== null && <span className="ml-1.5 tabular-nums text-brand-orange">{yen(focusPrice)}</span>}
          </>
        ) : (
          <span className="font-semibold text-slate-400">Ketuk prefektur tujuan di peta.</span>
        )}
      </p>

      <div
        ref={frameRef}
        className="relative aspect-[4/5] max-h-[72vh] w-full overflow-hidden rounded-xl border border-surface-border bg-sky-50/60 sm:aspect-[5/6] lg:aspect-auto lg:h-[640px]"
      >
        <svg
          viewBox={`${viewCenterX - viewWidth / 2} ${viewCenterY - viewHeight / 2} ${viewWidth} ${viewHeight}`}
          preserveAspectRatio="xMidYMid meet"
          role="group"
          aria-label="Peta prefektur Jepang"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className={`block h-full w-full select-none ${zoom > 1 ? "cursor-grab touch-none active:cursor-grabbing" : "touch-pan-y"}`}
        >
          {order.map((index) => {
            const location = LOCATIONS[index];
            const { prefecture } = location;
            const price = prices[index];
            const level = levels[index];
            const isDestination = prefecture !== null && prefecture === destination;
            const isOrigin = prefecture === origin;
            if (!prefecture) {
              return <path key={location.id} d={location.path} fill="#E2E8F0" stroke="#fff" strokeWidth={0.6} />;
            }
            return (
              <path
                key={location.id}
                d={location.path}
                role="button"
                tabIndex={0}
                aria-pressed={isDestination}
                aria-label={`${prefecture}${isOrigin ? " (asal)" : ""}${price !== null ? `, ${yen(price)}` : ""}`}
                onClick={() => choose(prefecture)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(prefecture);
                  }
                }}
                onMouseEnter={() => setHovered(prefecture)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(prefecture)}
                onBlur={() => setHovered(null)}
                fill={isDestination ? ORANGE : level === null ? "#E2E8F0" : NAVY}
                fillOpacity={isDestination || level === null ? 1 : SHADE_OPACITY[level]}
                stroke={isOrigin ? ORIGIN_STROKE : "#fff"}
                strokeWidth={(isOrigin ? 2.2 : 0.8) / pxPerUnit}
                strokeLinejoin="round"
                className="cursor-pointer outline-none hover:brightness-125 focus-visible:brightness-125"
              >
                <title>{`${prefecture}${isOrigin ? " · asal" : ""}${price !== null ? ` · ${yen(price)}` : ""}`}</title>
              </path>
            );
          })}

          {/* Nama prefektur: ukuran huruf tetap di layar, jadi makin diperbesar makin banyak yang muat. */}
          <g aria-hidden="true" pointerEvents="none" fontSize={fontSize} fontWeight={800} textAnchor="middle">
            {LOCATIONS.map((location) =>
              location.prefecture && location.label && shownLabels.has(location.id) ? (
                <text
                  key={location.id}
                  x={location.label.x}
                  y={location.label.y}
                  dominantBaseline="central"
                  fill={NAVY}
                  stroke="#fff"
                  strokeWidth={fontSize * 0.28}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                >
                  {location.prefecture}
                </text>
              ) : null,
            )}
          </g>
        </svg>

        <div className="absolute right-2 top-2 flex flex-col gap-1.5">
          <button type="button" onClick={() => changeZoom(zoomIndex + 1)} disabled={zoomIndex === ZOOM_STEPS.length - 1} aria-label="Perbesar peta" title="Perbesar" className={zoomButtonClass}>
            <Plus size={18} />
          </button>
          <button type="button" onClick={() => changeZoom(zoomIndex - 1)} disabled={zoomIndex === 0} aria-label="Perkecil peta" title="Perkecil" className={zoomButtonClass}>
            <Minus size={18} />
          </button>
          <button type="button" onClick={() => changeZoom(0)} disabled={zoomIndex === 0} aria-label="Tampilkan seluruh Jepang" title="Seluruh Jepang" className={zoomButtonClass}>
            <RotateCcw size={16} />
          </button>
        </div>

        {hiddenLabelCount > 0 && (
          <p className="pointer-events-none absolute bottom-2 left-2 right-2 rounded-lg bg-white/90 px-2.5 py-1.5 text-[11px] font-semibold leading-snug text-slate-600">
            {hiddenLabelCount} nama belum muat. Tekan + untuk memperbesar{zoom > 1 ? ", lalu geser petanya" : ""}.
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] font-semibold text-slate-500">
        {known.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="tabular-nums">{yen(Math.min(...known))}</span>
            <span className="flex overflow-hidden rounded-full">
              {SHADE_OPACITY.map((opacity) => (
                <span key={opacity} className="h-2 w-4" style={{ backgroundColor: NAVY, opacity }} />
              ))}
            </span>
            <span className="tabular-nums">{yen(Math.max(...known))}</span>
          </span>
        )}
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full border-2 border-emerald-500" /> Asal</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-brand-orange" /> Tujuan</span>
        </span>
      </div>
      <p className="mt-2 text-[10px] text-slate-400">
        Bentuk peta:{" "}
        <a href="https://github.com/VictorCazanave/svg-maps" target="_blank" rel="noreferrer" className="underline hover:text-brand-navy">
          svg-maps
        </a>{" "}
        oleh Victor Cazanave, lisensi{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline hover:text-brand-navy">
          CC BY 4.0
        </a>
        .
      </p>
    </div>
  );
}
