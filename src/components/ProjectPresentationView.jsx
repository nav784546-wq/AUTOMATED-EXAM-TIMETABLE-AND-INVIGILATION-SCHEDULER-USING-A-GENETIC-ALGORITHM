import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileCode2,
  FileDown,
  FileText,
  LayoutGrid,
  Minimize2,
  MonitorPlay,
  Presentation,
  StickyNote,
} from 'lucide-react';
import { PRESENTATION_META, PRESENTATION_SLIDES } from '../data/presentationDeck.js';
import {
  downloadPresentationHtml,
  downloadPresentationMarkdown,
  downloadPresentationPDF,
} from '../utils/presentationExport.js';
import { PageHeader } from './ui/PageHeader.jsx';

function SlideCanvas({ slide, totalSlides, compact = false }) {
  if (!slide) return null;

  if (slide.layout === 'hero') {
    return (
      <div
        className={`w-full h-full bg-[#0F172A] text-white flex flex-col justify-between ${
          compact ? 'p-5' : 'p-6 sm:p-10 lg:p-14'
        }`}
      >
        <div className="flex items-center justify-between gap-4 text-xs text-blue-200 font-medium">
          <span>{slide.kicker || 'Project Presentation'}</span>
          <span className="font-mono tabular-nums text-slate-300">
            Slide {slide.number} / {totalSlides}
          </span>
        </div>

        <div className="my-auto py-4 space-y-4 max-w-4xl">
          <h3
            className={`font-display font-bold tracking-tight text-white [text-wrap:balance] ${
              compact ? 'text-base leading-snug' : 'text-2xl sm:text-3xl lg:text-4xl leading-tight'
            }`}
          >
            {slide.title}
          </h3>
          {slide.subtitle && (
            <p
              className={`text-slate-200 leading-relaxed max-w-3xl ${
                compact ? 'text-xs line-clamp-2' : 'text-sm sm:text-base lg:text-lg'
              }`}
            >
              {slide.subtitle}
            </p>
          )}
          {slide.tagline && !compact && (
            <p className="pt-2 font-mono text-xs sm:text-sm text-blue-300 leading-relaxed">
              {slide.tagline}
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>{PRESENTATION_META.author}</span>
          <span>Automated Examination Control Suite</span>
        </div>
      </div>
    );
  }

  const sections = Array.isArray(slide.sections) ? slide.sections : [];
  const highlights = Array.isArray(slide.highlights) ? slide.highlights : [];
  const gridColsClass =
    sections.length >= 4
      ? 'grid-cols-1 sm:grid-cols-2'
      : sections.length >= 2
      ? 'grid-cols-1 lg:grid-cols-2'
      : 'grid-cols-1';

  return (
    <div
      className={`w-full h-full bg-white text-slate-900 flex flex-col justify-between ${
        compact ? 'p-4 gap-3' : 'p-5 sm:p-8 lg:p-10 gap-5'
      }`}
    >
      <div className="space-y-4 flex-1 min-h-0 flex flex-col">
        {/* Slide Header */}
        <div className="pb-3 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-blue-700 mb-1">
              {slide.kicker || `Slide ${slide.number}`}
            </div>
            <h3
              className={`font-display font-bold text-slate-900 tracking-tight [text-wrap:balance] ${
                compact ? 'text-sm leading-snug line-clamp-2' : 'text-lg sm:text-2xl leading-snug'
              }`}
            >
              {slide.title}
            </h3>
          </div>
          <span className="font-mono tabular-nums text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0 pt-1">
            {slide.number} / {totalSlides}
          </span>
        </div>

        {/* Optional Highlights Strip */}
        {highlights.length > 0 && !compact && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {highlights.map((item) => (
              <div
                key={item.label}
                className="bg-slate-50 rounded-lg px-3.5 py-2.5 border border-slate-200"
              >
                <div className="text-[11px] font-medium text-slate-600">{item.label}</div>
                <div className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Section Content */}
        {!compact ? (
          <div className={`grid ${gridColsClass} gap-4 flex-1 min-h-0 overflow-y-auto pr-0.5`}>
            {sections.map((section) => (
              <div
                key={section.heading}
                className="bg-slate-50/90 rounded-xl p-4 sm:p-5 flex flex-col justify-start"
              >
                <h4 className="text-sm font-semibold text-[#1E3A8A] mb-2.5">{section.heading}</h4>
                {section.numbered ? (
                  <ol className="list-decimal pl-4 space-y-2 text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {(section.items || []).map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ol>
                ) : (
                  <ul className="list-disc pl-4 space-y-2 text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {(section.items || []).map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs text-slate-600 space-y-1.5 flex-1">
            {sections.slice(0, 2).map((sec) => (
              <div key={sec.heading} className="truncate">
                <span className="font-semibold text-slate-800">{sec.heading}:</span>{' '}
                <span>{sec.items?.[0] || ''}</span>
              </div>
            ))}
          </div>
        )}

        {slide.closingStatement && !compact && (
          <div className="rounded-xl bg-[#0F172A] text-white px-5 py-3 text-center text-sm sm:text-base font-semibold tracking-tight">
            {slide.closingStatement}
          </div>
        )}
      </div>

      {!compact && (
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span>ExamGrid · Automated Examination Scheduling Suite</span>
          <span className="font-mono tabular-nums">
            {slide.number} of {totalSlides}
          </span>
        </div>
      )}
    </div>
  );
}

export const ProjectPresentationView = ({
  slides = PRESENTATION_SLIDES,
  meta = PRESENTATION_META,
  onNavigate,
}) => {
  const totalSlides = slides.length;
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewMode, setViewMode] = useState('stage'); // 'stage' | 'grid'
  const [showNotes, setShowNotes] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exportStatus, setExportStatus] = useState(null);
  const stageContainerRef = useRef(null);

  const activeSlide = slides[currentIndex] || slides[0];

  const goToSlide = useCallback(
    (index) => {
      if (totalSlides === 0) return;
      const bounded = Math.max(0, Math.min(totalSlides - 1, index));
      setCurrentIndex(bounded);
    },
    [totalSlides]
  );

  const goNext = useCallback(() => {
    goToSlide(currentIndex + 1);
  }, [currentIndex, goToSlide]);

  const goPrev = useCallback(() => {
    goToSlide(currentIndex - 1);
  }, [currentIndex, goToSlide]);

  const enterFullscreen = useCallback(async () => {
    setIsFullscreen(true);
    try {
      const target = stageContainerRef.current || document.documentElement;
      if (target?.requestFullscreen && !document.fullscreenElement) {
        await target.requestFullscreen();
      }
    } catch {
      // Headless or sandboxed iframe may block OS fullscreen; overlay theater mode handles it cleanly
    }
  }, []);

  const exitFullscreen = useCallback(async () => {
    setIsFullscreen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, [isFullscreen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'Home') {
        e.preventDefault();
        goToSlide(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        goToSlide(totalSlides - 1);
      } else if (e.key === 'Escape' && isFullscreen) {
        e.preventDefault();
        exitFullscreen();
      } else if ((e.key === 'n' || e.key === 'N') && !e.metaKey && !e.ctrlKey) {
        setShowNotes((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goNext, goPrev, goToSlide, totalSlides, isFullscreen, exitFullscreen]);

  const handleDownloadMarkdown = () => {
    try {
      const res = downloadPresentationMarkdown(slides, meta);
      setExportStatus({
        type: 'success',
        message: `Downloaded ${res.filename} (${res.slideCount} slides in Markdown format).`,
      });
    } catch (err) {
      setExportStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Markdown export failed.',
      });
    }
  };

  const handleDownloadHtml = () => {
    try {
      const res = downloadPresentationHtml(slides, meta);
      setExportStatus({
        type: 'success',
        message: `Downloaded ${res.filename} (standalone interactive browser slideshow with ${res.slideCount} slides).`,
      });
    } catch (err) {
      setExportStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'HTML slideshow export failed.',
      });
    }
  };

  const handleDownloadPdf = () => {
    try {
      const res = downloadPresentationPDF(slides, meta);
      setExportStatus({
        type: 'success',
        message: `Downloaded ${res.filename} (${res.slideCount} widescreen 16:9 PDF slides).`,
      });
    } catch (err) {
      setExportStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'PDF deck export failed.',
      });
    }
  };

  return (
    <div data-testid="project-presentation-view" className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: 'ExamGrid', tabId: 'overview' },
          { label: 'Administration' },
          { label: 'Project Presentation' },
        ]}
        onNavigate={onNavigate}
        title="Project Presentation Viewer"
        description="Explore the 12-slide ExamGrid project deck interactively with speaker notes, or export it as Markdown (.md), a standalone offline HTML slideshow (.html), or a widescreen 16:9 PDF (.pdf)."
        actions={
          <>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                data-testid="presentation-mode-stage-btn"
                onClick={() => setViewMode('stage')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'stage'
                    ? 'bg-white text-blue-700 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Presentation className="w-3.5 h-3.5" />
                Stage View
              </button>
              <button
                type="button"
                data-testid="presentation-mode-grid-btn"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'grid'
                    ? 'bg-white text-blue-700 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Overview Grid
              </button>
            </div>

            <button
              type="button"
              data-testid="presentation-fullscreen-btn"
              onClick={enterFullscreen}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <MonitorPlay className="w-3.5 h-3.5" />
              Present Fullscreen
            </button>
          </>
        }
      />

      {/* Export & Controls Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="export-presentation-md-btn"
            onClick={handleDownloadMarkdown}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-slate-600" />
            Download Markdown (.md)
          </button>

          <button
            type="button"
            data-testid="export-presentation-html-btn"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileCode2 className="w-3.5 h-3.5 text-blue-700" />
            Download HTML Slideshow (.html)
          </button>

          <button
            type="button"
            data-testid="export-presentation-pdf-btn"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            Export 16:9 PDF (.pdf)
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="presentation-toggle-notes-btn"
            aria-pressed={showNotes}
            onClick={() => setShowNotes((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              showNotes
                ? 'bg-blue-50 border-blue-200 text-blue-800'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5" />
            {showNotes ? 'Hide Speaker Notes' : 'Show Speaker Notes'}
          </button>
        </div>

        {exportStatus && (
          <div
            role={exportStatus.type === 'error' ? 'alert' : 'status'}
            data-testid="presentation-export-status"
            className={`w-full rounded-lg border px-3 py-2 text-xs ${
              exportStatus.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            {exportStatus.message}
          </div>
        )}
      </div>

      {viewMode === 'grid' ? (
        <div
          data-testid="presentation-grid-view"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {slides.map((slide, idx) => {
            const isActive = idx === currentIndex;
            return (
              <button
                key={slide.id}
                type="button"
                data-testid={`presentation-grid-card-${slide.number}`}
                onClick={() => {
                  goToSlide(idx);
                  setViewMode('stage');
                }}
                className={`text-left rounded-xl overflow-hidden border transition-colors cursor-pointer flex flex-col bg-white ${
                  isActive
                    ? 'border-blue-600 ring-2 ring-blue-600/20'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="aspect-[16/9] w-full overflow-hidden border-b border-slate-200">
                  <SlideCanvas slide={slide} totalSlides={totalSlides} compact />
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2 bg-slate-50">
                  <span className="text-xs font-semibold text-slate-900 truncate">
                    Slide {slide.number} · {slide.kicker}
                  </span>
                  <span className="text-[11px] font-medium text-blue-700 shrink-0">
                    Open Slide
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Interactive Slide Stage */}
          <div
            data-testid="presentation-slide-stage"
            className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs"
          >
            <div className="min-h-[380px] sm:aspect-[16/9] w-full overflow-hidden">
              <SlideCanvas slide={activeSlide} totalSlides={totalSlides} />
            </div>

            {/* Stage Footer Controls */}
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="presentation-prev-btn"
                  onClick={goPrev}
                  disabled={currentIndex === 0}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>
                <span
                  data-testid="presentation-slide-counter"
                  className="px-2 font-mono tabular-nums text-xs font-semibold text-slate-700"
                >
                  Slide {currentIndex + 1} / {totalSlides}
                </span>
                <button
                  type="button"
                  data-testid="presentation-next-btn"
                  onClick={goNext}
                  disabled={currentIndex >= totalSlides - 1}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Slide Number Jump Strip */}
              <div
                data-testid="presentation-slide-strip"
                className="flex items-center gap-1 flex-wrap"
                role="navigation"
                aria-label="Jump to slide"
              >
                {slides.map((s, idx) => {
                  const selected = idx === currentIndex;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      data-testid={`presentation-jump-${s.number}`}
                      aria-label={`Slide ${s.number}: ${s.title}`}
                      aria-current={selected ? 'step' : undefined}
                      onClick={() => goToSlide(idx)}
                      className={`w-7 h-7 rounded-md font-mono tabular-nums text-xs font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#0F172A] text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {s.number}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Collapsible Speaker Notes Drawer */}
          {showNotes && (
            <section
              data-testid="presentation-speaker-notes"
              aria-label="Speaker Notes"
              className="bg-white border border-slate-200 rounded-xl px-5 py-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-900">
                <span>Speaker Notes — Slide {activeSlide?.number}</span>
                <span className="text-[11px] font-normal text-slate-500">
                  Tip: Use Left / Right arrow keys or N to toggle notes
                </span>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                {activeSlide?.speakerNotes || 'No speaker notes for this slide.'}
              </p>
            </section>
          )}
        </div>
      )}

      {/* Fullscreen Theater Presentation Overlay */}
      {isFullscreen && (
        <div
          ref={stageContainerRef}
          data-testid="presentation-fullscreen-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen Slideshow Viewer"
          className="fixed inset-0 z-50 bg-[#0B1324] text-white flex flex-col justify-between p-4 sm:p-6 gap-4"
        >
          <div className="flex items-center justify-between gap-3 max-w-6xl w-full mx-auto">
            <div className="text-xs sm:text-sm font-semibold text-slate-200 truncate">
              {meta?.shortTitle || 'ExamGrid Presentation'} · Slide {currentIndex + 1} / {totalSlides}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowNotes((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <StickyNote className="w-3.5 h-3.5" />
                Notes
              </button>
              <button
                type="button"
                data-testid="presentation-exit-fullscreen-btn"
                onClick={exitFullscreen}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-600 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Exit Fullscreen
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex items-center justify-center max-w-6xl w-full mx-auto">
            <div className="w-full max-h-full aspect-[16/9] rounded-2xl overflow-hidden border border-slate-700 shadow-2xl">
              <SlideCanvas slide={activeSlide} totalSlides={totalSlides} />
            </div>
          </div>

          <div className="max-w-6xl w-full mx-auto space-y-2.5">
            {showNotes && activeSlide?.speakerNotes && (
              <div className="bg-slate-900/90 border border-slate-800 rounded-lg px-4 py-2.5 text-xs text-slate-300 leading-relaxed">
                <strong className="text-white font-semibold">Speaker Notes: </strong>
                {activeSlide.speakerNotes}
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                data-testid="presentation-fs-prev-btn"
                onClick={goPrev}
                disabled={currentIndex === 0}
                className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-white bg-slate-800 border border-slate-700 hover:bg-slate-700 disabled:opacity-40 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>
              <span className="font-mono tabular-nums text-xs text-slate-300">
                {currentIndex + 1} / {totalSlides}
              </span>
              <button
                type="button"
                data-testid="presentation-fs-next-btn"
                onClick={goNext}
                disabled={currentIndex >= totalSlides - 1}
                className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-600 disabled:opacity-40 rounded-lg cursor-pointer whitespace-nowrap"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
