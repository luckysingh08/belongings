import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronUp, Volume2, VolumeX } from 'lucide-react';
import { CinematicWorld, ExperienceUIState } from './scene/CinematicWorld';
import { EXPERIENCE_CONFIG } from './config/experienceConfig';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<CinematicWorld | null>(null);

  const [audioOn, setAudioOn] = useState(false);
  const [ui, setUi] = useState<ExperienceUIState>({
    scene: 1,
    isTransitioning: false,
    showMountainText: false,
    showGoBeyond: false,
    showDesertText: false,
    showZoomHint: false,
    showPanHint: true,
    webglError: null,
  });

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const world = new CinematicWorld(mount, (nextState) => {
      setUi(nextState);
    });
    worldRef.current = world;

    return () => {
      world.dispose();
      worldRef.current = null;
    };
  }, []);

  // Keyboard navigation matching on-screen arrows (<, >, ^)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const world = worldRef.current;
      if (!world) return;
      if (e.key === 'ArrowRight') {
        world.navigateNext();
      } else if (e.key === 'ArrowLeft') {
        world.navigatePrev();
      } else if (e.key === 'ArrowUp') {
        if (ui.scene === 3 && ui.showGoBeyond) {
          world.goBeyondMountains();
        } else if (ui.scene === 2) {
          world.startMountainJourney();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ui.scene, ui.showGoBeyond]);

  const handleToggleAudio = () => {
    if (!worldRef.current) return;
    setAudioOn(worldRef.current.toggleAudio());
  };

  const canGoLeft = !ui.isTransitioning && ui.scene > 1;
  const canGoRight = !ui.isTransitioning && (ui.scene === 1 || ui.scene === 2);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0e1116]">
      {/* Dedicated isolated WebGL canvas container (zero sibling re-mount interference) */}
      <div
        ref={canvasMountRef}
        className={`absolute inset-0 w-full h-full select-none touch-none ${
          ui.isTransitioning ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        }`}
        aria-label="Interactive 3D cinematic landscape"
      />

      {/* Graceful WebGL fallback for unsupported devices */}
      {ui.webglError && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center px-8 text-center bg-gradient-to-b from-[#2b3c58] via-[#7c695b] to-[#2e3828]">
          <p className="font-editorial text-3xl sm:text-4xl font-light text-stone-100 max-w-xl leading-snug">
            Beyond the Horizon
          </p>
          <p className="mt-4 text-sm text-stone-200/80 max-w-md leading-relaxed">
            {ui.webglError}
          </p>
        </div>
      )}

      {/* Subtle cinema-grade edge vignette (pure radial alpha, no backdrop-filter) */}
      <div
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0,0,0,0) 62%, rgba(8,10,14,0.34) 100%)',
        }}
      />

      {/* =================================================================== */}
      {/* SCENE 3 TOP NAVIGATION: ^ "Go Beyond the Mountains"                 */}
      {/* Appears strictly after the mountain scene has fully expanded.        */}
      {/* =================================================================== */}
      <div
        className={`fixed top-7 left-1/2 -translate-x-1/2 z-20 transition-all duration-1000 ease-out ${
          ui.scene === 3 && ui.showGoBeyond && !ui.isTransitioning
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 -translate-y-4 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={() => worldRef.current?.goBeyondMountains()}
          aria-label={EXPERIENCE_CONFIG.texts.goBeyondLabel}
          className="group flex flex-col items-center gap-1.5 px-5 py-2.5 text-stone-100/85 hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white/50 rounded-md transition-opacity duration-300 cursor-pointer"
        >
          <ChevronUp
            className="w-6 h-6 stroke-[1.35] animate-gentle-float opacity-85 group-hover:opacity-100 transition-transform duration-300 group-hover:-translate-y-1"
            aria-hidden="true"
          />
          <span
            className="font-editorial text-lg sm:text-xl font-normal tracking-[0.14em] whitespace-nowrap"
            style={{ textShadow: '0 2px 16px rgba(10, 12, 18, 0.72)' }}
          >
            {EXPERIENCE_CONFIG.texts.goBeyondLabel}
          </span>
        </button>
      </div>

      {/* =================================================================== */}
      {/* MINIMAL LEFT & RIGHT ATMOSPHERIC NAVIGATION ARROWS (< and >)        */}
      {/* =================================================================== */}
      <button
        type="button"
        onClick={() => worldRef.current?.navigatePrev()}
        disabled={!canGoLeft}
        aria-label="Previous scene"
        className={`fixed left-4 sm:left-7 top-1/2 -translate-y-1/2 z-20 flex items-center justify-center w-12 h-16 sm:w-14 sm:h-20 text-white/60 hover:text-white/95 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/50 rounded transition-all duration-500 ${
          canGoLeft
            ? 'opacity-100 cursor-pointer hover:-translate-x-0.5'
            : 'opacity-0 pointer-events-none'
        }`}
        style={{ filter: 'drop-shadow(0 2px 10px rgba(0, 0, 0, 0.42))' }}
      >
        <ChevronLeft className="w-8 h-8 sm:w-9 sm:h-9 stroke-[1.15]" />
      </button>

      <button
        type="button"
        onClick={() => worldRef.current?.navigateNext()}
        disabled={!canGoRight}
        aria-label={
          ui.scene === 1
            ? 'Travel to the sunrise and mountains'
            : 'Journey toward the mountains'
        }
        className={`fixed right-4 sm:right-7 top-1/2 -translate-y-1/2 z-20 flex items-center justify-center w-12 h-16 sm:w-14 sm:h-20 text-white/65 hover:text-white/95 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/50 rounded transition-all duration-500 ${
          canGoRight
            ? 'opacity-100 cursor-pointer hover:translate-x-0.5'
            : 'opacity-0 pointer-events-none'
        }`}
        style={{ filter: 'drop-shadow(0 2px 10px rgba(0, 0, 0, 0.42))' }}
      >
        <ChevronRight className="w-8 h-8 sm:w-9 sm:h-9 stroke-[1.15]" />
      </button>

      {/* =================================================================== */}
      {/* SCENE 1 WHISPER-QUIET SIDEWAYS EXPLORATION CUE                      */}
      {/* =================================================================== */}
      <div
        className={`pointer-events-none fixed bottom-8 left-1/2 -translate-x-1/2 z-20 transition-all duration-1000 ${
          ui.scene === 1 && ui.showPanHint && !ui.isTransitioning
            ? 'opacity-75 translate-y-0'
            : 'opacity-0 translate-y-2'
        }`}
      >
        <p
          className="font-sans-clean text-xs sm:text-sm font-light tracking-[0.22em] text-stone-100/90 whitespace-nowrap"
          style={{ textShadow: '0 2px 12px rgba(0, 0, 0, 0.55)' }}
        >
          {EXPERIENCE_CONFIG.texts.panHint}
        </p>
      </div>

      {/* =================================================================== */}
      {/* SCENE 2 WHISPER-QUIET ZOOM CUE                                      */}
      {/* =================================================================== */}
      <div
        className={`pointer-events-none fixed bottom-8 left-1/2 -translate-x-1/2 z-20 transition-all duration-1000 ${
          ui.scene === 2 && ui.showZoomHint && !ui.isTransitioning
            ? 'opacity-75 translate-y-0'
            : 'opacity-0 translate-y-2'
        }`}
      >
        <p
          className="font-sans-clean text-xs sm:text-sm font-light tracking-[0.22em] text-stone-100/90 whitespace-nowrap"
          style={{ textShadow: '0 2px 12px rgba(0, 0, 0, 0.55)' }}
        >
          {EXPERIENCE_CONFIG.texts.zoomHint}
        </p>
      </div>

      {/* =================================================================== */}
      {/* SCENE 3 MOUNTAIN TEXT OVERLAY                                       */}
      {/* =================================================================== */}
      <div
        className={`pointer-events-none fixed inset-0 z-15 flex items-center justify-center px-5 sm:px-10 pt-24 pb-10 transition-all duration-[1800ms] ease-out ${
          ui.scene === 3 && ui.showMountainText && !ui.isTransitioning
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-5'
        }`}
      >
        <div
          className="max-w-2xl md:max-w-3xl text-center px-6 sm:px-10 py-7 sm:py-9 rounded-2xl space-y-4 sm:space-y-5"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(14, 16, 28, 0.56) 0%, rgba(14, 16, 28, 0.32) 52%, rgba(14, 16, 28, 0) 80%)',
          }}
        >
          <h2
            className="font-editorial text-2xl sm:text-3xl md:text-4xl font-semibold text-amber-50 tracking-[0.03em] leading-snug"
            style={{ textShadow: '0 3px 22px rgba(8, 10, 18, 0.85)' }}
          >
            {EXPERIENCE_CONFIG.texts.mountainHeading}
          </h2>

          {EXPERIENCE_CONFIG.texts.mountainParagraphs.map((paragraph, idx) => {
            const isClosing =
              idx === EXPERIENCE_CONFIG.texts.mountainParagraphs.length - 1;
            return (
              <p
                key={idx}
                className={
                  isClosing
                    ? 'font-editorial italic text-xl sm:text-2xl md:text-[1.7rem] font-medium text-amber-100 tracking-[0.02em] leading-[1.5] pt-1 whitespace-pre-line'
                    : 'font-editorial text-lg sm:text-xl md:text-[1.42rem] font-normal text-stone-100/95 tracking-[0.015em] leading-[1.65] whitespace-pre-line'
                }
                style={{ textShadow: '0 2px 18px rgba(8, 10, 18, 0.85)' }}
              >
                {paragraph}
              </p>
            );
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* SCENE 4 FINAL HORIZON RISING TEXT ANIMATION                         */}
      {/* =================================================================== */}
      {ui.scene === 4 && ui.showDesertText && !ui.isTransitioning && (
        <div className="pointer-events-none fixed inset-x-0 top-[8%] sm:top-[10%] z-15 flex justify-center px-5 sm:px-10">
          <div
            className="max-w-2xl md:max-w-3xl text-center px-6 sm:px-10 py-6 sm:py-7 rounded-2xl space-y-3.5 sm:space-y-4 animate-horizon-rise"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(28, 18, 12, 0.52) 0%, rgba(28, 18, 12, 0.28) 54%, rgba(28, 18, 12, 0) 80%)',
            }}
          >
            {EXPERIENCE_CONFIG.texts.desertFinalParagraphs.map((paragraph, idx) => {
              const isClosing =
                idx === EXPERIENCE_CONFIG.texts.desertFinalParagraphs.length - 1;
              return (
                <p
                  key={idx}
                  className={
                    isClosing
                      ? 'font-editorial italic text-xl sm:text-2xl md:text-[1.6rem] font-medium text-amber-100 tracking-[0.02em] leading-[1.5] pt-0.5 whitespace-pre-line'
                      : 'font-editorial text-lg sm:text-xl md:text-[1.4rem] font-normal text-amber-50/95 tracking-[0.015em] leading-[1.6] whitespace-pre-line'
                  }
                  style={{ textShadow: '0 3px 20px rgba(22, 14, 8, 0.85)' }}
                >
                  {paragraph}
                </p>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* DISCREET AMBIENT AUDIO TOGGLE (Bottom-Right Corner)                 */}
      {/* =================================================================== */}
      <button
        type="button"
        onClick={handleToggleAudio}
        aria-label={audioOn ? 'Mute ambient sound' : 'Play ambient sound'}
        className="fixed bottom-5 right-5 z-20 flex items-center justify-center w-10 h-10 text-stone-100/50 hover:text-stone-100/90 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 rounded-full transition-opacity duration-300 cursor-pointer"
        style={{ filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.45))' }}
      >
        {audioOn ? (
          <Volume2 className="w-4 h-4 stroke-[1.5]" />
        ) : (
          <VolumeX className="w-4 h-4 stroke-[1.5]" />
        )}
      </button>
    </main>
  );
}
