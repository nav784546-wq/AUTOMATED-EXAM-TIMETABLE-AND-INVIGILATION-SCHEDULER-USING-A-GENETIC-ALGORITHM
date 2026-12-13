import { jsPDF } from 'jspdf';
import { PRESENTATION_META, PRESENTATION_SLIDES } from '../data/presentationDeck.js';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPresentationMarkdown(
  slides = PRESENTATION_SLIDES,
  meta = PRESENTATION_META
) {
  const list = Array.isArray(slides) ? slides : [];
  const lines = [`# ${meta?.title || 'ExamGrid — Project Presentation'}`, ''];

  list.forEach((slide, index) => {
    const slideNum = slide.number ?? index + 1;
    lines.push('---', '', `## Slide ${slideNum}: ${slide.title}`);

    if (index === 0) {
      lines.push(`**Title:** ${slide.title}  `);
      if (slide.subtitle) {
        lines.push(`**Subtitle:** ${slide.subtitle}  `);
      }
      if (slide.tagline) {
        lines.push(`**Tech Stack Tagline:** ${slide.tagline}  `);
      }
      lines.push('');
    } else {
      if (slide.subtitle) {
        lines.push(`**Subtitle:** ${slide.subtitle}`, '');
      }
      if (Array.isArray(slide.sections)) {
        slide.sections.forEach((section) => {
          lines.push(`**${section.heading}:**`);
          (section.items || []).forEach((item, itemIdx) => {
            lines.push(section.numbered ? `${itemIdx + 1}. ${item}` : `- ${item}`);
          });
          lines.push('');
        });
      }
      if (slide.closingStatement) {
        lines.push(`**${slide.closingStatement}**`, '');
      }
    }

    if (slide.speakerNotes) {
      lines.push('**Speaker Notes:**  ', slide.speakerNotes, '');
    }
  });

  return lines.join('\n').trimEnd() + '\n';
}

function renderStandaloneSlideBodyHtml(slide) {
  if (slide.layout === 'hero') {
    return `
      <div class="hero-card">
        <div class="kicker">${escapeHtml(slide.kicker || `Slide ${slide.number}`)}</div>
        <h1>${escapeHtml(slide.title)}</h1>
        ${slide.subtitle ? `<p class="hero-sub">${escapeHtml(slide.subtitle)}</p>` : ''}
        ${slide.tagline ? `<div class="hero-tag">${escapeHtml(slide.tagline)}</div>` : ''}
      </div>
    `;
  }

  const highlightsHtml =
    Array.isArray(slide.highlights) && slide.highlights.length > 0
      ? `<div class="highlights-grid">
          ${slide.highlights
            .map(
              (h) => `
            <div class="highlight-box">
              <div class="highlight-label">${escapeHtml(h.label)}</div>
              <div class="highlight-value">${escapeHtml(h.value)}</div>
            </div>`
            )
            .join('')}
        </div>`
      : '';

  const sectionsHtml = (slide.sections || [])
    .map((sec) => {
      const tag = sec.numbered ? 'ol' : 'ul';
      const itemsHtml = (sec.items || [])
        .map((item) => `<li>${escapeHtml(item)}</li>`)
        .join('');
      return `
        <div class="section-card">
          <h3>${escapeHtml(sec.heading)}</h3>
          <${tag}>${itemsHtml}</${tag}>
        </div>`;
    })
    .join('');

  const closingHtml = slide.closingStatement
    ? `<div class="closing-banner">${escapeHtml(slide.closingStatement)}</div>`
    : '';

  return `
    <div class="content-slide">
      <div class="slide-header">
        <div class="kicker">${escapeHtml(slide.kicker || `Slide ${slide.number}`)}</div>
        <h2>${escapeHtml(slide.title)}</h2>
      </div>
      ${highlightsHtml}
      <div class="sections-grid ${
        (slide.sections || []).length >= 3 ? 'sections-grid-multi' : ''
      }">
        ${sectionsHtml}
      </div>
      ${closingHtml}
    </div>
  `;
}

export function buildStandaloneSlideshowHtml(
  slides = PRESENTATION_SLIDES,
  meta = PRESENTATION_META
) {
  const list = Array.isArray(slides) ? slides : [];
  const docTitle = escapeHtml(meta?.shortTitle || meta?.title || 'ExamGrid Presentation');

  const slideElements = list
    .map(
      (slide, idx) => `
      <section
        class="slide ${idx === 0 ? 'is-active' : ''}"
        data-slide-index="${idx}"
        data-notes="${escapeHtml(slide.speakerNotes || '')}"
        aria-hidden="${idx === 0 ? 'false' : 'true'}"
      >
        ${renderStandaloneSlideBodyHtml(slide)}
      </section>`
    )
    .join('\n');

  const slideButtons = list
    .map(
      (slide, idx) =>
        `<button type="button" class="nav-pill ${idx === 0 ? 'is-active' : ''}" data-jump="${idx}" title="${escapeHtml(
          slide.title
        )}">${slide.number ?? idx + 1}</button>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${docTitle}</title>
  <style>
    :root {
      --navy-950: #0b1324;
      --navy-900: #0f172a;
      --navy-800: #1e3a8a;
      --blue-700: #1d4ed8;
      --slate-50: #f8fafc;
      --slate-100: #f1f5f9;
      --slate-200: #e2e8f0;
      --slate-600: #475569;
      --slate-700: #334155;
      --slate-900: #0f172a;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: var(--navy-950);
      color: #ffffff;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 12px 24px;
      background: rgba(15, 23, 42, 0.96);
      border-bottom: 1px solid rgba(148, 163, 184, 0.2);
    }
    .brand { font-size: 14px; font-weight: 700; letter-spacing: -0.01em; }
    .controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    button {
      font: inherit;
      cursor: pointer;
      border-radius: 8px;
      border: 1px solid rgba(148, 163, 184, 0.3);
      background: #1e293b;
      color: #f8fafc;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
    }
    button:hover { background: #334155; }
    button.primary { background: var(--blue-700); border-color: var(--blue-700); }
    button.primary:hover { background: #1e40af; }
    button:disabled { opacity: 0.45; cursor: not-allowed; }
    .stage-wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px;
      gap: 16px;
    }
    .stage {
      width: 100%;
      max-width: 1120px;
      aspect-ratio: 16 / 9;
      background: #ffffff;
      color: var(--slate-900);
      border-radius: 16px;
      overflow: hidden;
      border: 1px solid rgba(226, 232, 240, 0.2);
      position: relative;
      display: flex;
    }
    .slide {
      display: none;
      width: 100%;
      height: 100%;
      overflow-y: auto;
    }
    .slide.is-active { display: flex; flex-direction: column; }
    .hero-card {
      flex: 1;
      background: linear-gradient(135deg, #0b1324 0%, #0f172a 55%, #1e3a8a 100%);
      color: #ffffff;
      padding: 56px 64px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 20px;
    }
    .hero-card h1 { margin: 0; font-size: clamp(24px, 3vw, 40px); line-height: 1.2; max-width: 24ch; }
    .hero-sub { margin: 0; font-size: 18px; color: #cbd5e1; max-width: 58ch; line-height: 1.5; }
    .hero-tag {
      margin-top: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      color: #93c5fd;
    }
    .content-slide {
      flex: 1;
      padding: 36px 44px;
      display: flex;
      flex-direction: column;
      gap: 20px;
      background: #ffffff;
    }
    .kicker {
      font-size: 12px;
      font-weight: 700;
      color: var(--blue-700);
      margin-bottom: 4px;
    }
    .hero-card .kicker { color: #93c5fd; }
    .slide-header { border-bottom: 1px solid var(--slate-200); padding-bottom: 14px; }
    .slide-header h2 { margin: 0; font-size: clamp(20px, 2.3vw, 28px); color: var(--navy-900); }
    .highlights-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    .highlight-box {
      background: var(--slate-50);
      border: 1px solid var(--slate-200);
      border-radius: 10px;
      padding: 12px 14px;
    }
    .highlight-label { font-size: 11px; color: var(--slate-600); font-weight: 600; }
    .highlight-value { font-size: 15px; font-weight: 700; color: var(--navy-900); margin-top: 4px; font-variant-numeric: tabular-nums; }
    .sections-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 16px;
      flex: 1;
    }
    .section-card {
      background: var(--slate-50);
      border: 1px solid var(--slate-200);
      border-radius: 12px;
      padding: 18px 20px;
    }
    .section-card h3 { margin: 0 0 10px; font-size: 15px; color: var(--navy-800); }
    .section-card ul, .section-card ol {
      margin: 0;
      padding-left: 18px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-size: 13.5px;
      line-height: 1.48;
      color: var(--slate-700);
    }
    .closing-banner {
      padding: 14px 20px;
      border-radius: 10px;
      background: var(--navy-900);
      color: #ffffff;
      text-align: center;
      font-weight: 700;
      font-size: 16px;
    }
    .notes-panel {
      width: 100%;
      max-width: 1120px;
      background: #0f172a;
      border: 1px solid rgba(148, 163, 184, 0.24);
      border-radius: 12px;
      padding: 14px 18px;
      font-size: 13px;
      line-height: 1.5;
      color: #cbd5e1;
      display: none;
    }
    .notes-panel.is-open { display: block; }
    .notes-panel strong { color: #ffffff; display: block; margin-bottom: 4px; font-size: 12px; }
    .bottom-strip {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      justify-content: center;
    }
    .nav-pill.is-active { background: var(--blue-700); border-color: #60a5fa; color: #ffffff; }
    @media (max-width: 768px) {
      .stage { aspect-ratio: auto; min-height: 420px; }
      .content-slide { padding: 20px; }
      .hero-card { padding: 28px 24px; }
      .highlights-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">${docTitle}</div>
    <div class="controls">
      <span id="counter" style="font-size:12px;color:#cbd5e1;font-variant-numeric:tabular-nums;">1 / ${list.length}</span>
      <button type="button" id="prevBtn">Previous</button>
      <button type="button" id="nextBtn" class="primary">Next</button>
      <button type="button" id="notesBtn">Speaker Notes</button>
      <button type="button" id="fsBtn">Fullscreen</button>
    </div>
  </header>

  <main class="stage-wrap">
    <div class="stage">${slideElements}</div>
    <div id="notesPanel" class="notes-panel">
      <strong>Speaker Notes</strong>
      <span id="notesText"></span>
    </div>
    <div class="bottom-strip">${slideButtons}</div>
  </main>

  <script>
    (function () {
      var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
      var pills = Array.prototype.slice.call(document.querySelectorAll('.nav-pill'));
      var prevBtn = document.getElementById('prevBtn');
      var nextBtn = document.getElementById('nextBtn');
      var notesBtn = document.getElementById('notesBtn');
      var fsBtn = document.getElementById('fsBtn');
      var counter = document.getElementById('counter');
      var notesPanel = document.getElementById('notesPanel');
      var notesText = document.getElementById('notesText');
      var current = 0;

      function go(idx) {
        if (!slides.length) return;
        current = Math.max(0, Math.min(slides.length - 1, idx));
        slides.forEach(function (el, i) {
          var active = i === current;
          el.classList.toggle('is-active', active);
          el.setAttribute('aria-hidden', active ? 'false' : 'true');
        });
        pills.forEach(function (btn, i) {
          btn.classList.toggle('is-active', i === current);
        });
        counter.textContent = (current + 1) + ' / ' + slides.length;
        prevBtn.disabled = current === 0;
        nextBtn.disabled = current === slides.length - 1;
        notesText.textContent = slides[current].getAttribute('data-notes') || 'No speaker notes for this slide.';
      }

      prevBtn.addEventListener('click', function () { go(current - 1); });
      nextBtn.addEventListener('click', function () { go(current + 1); });
      pills.forEach(function (btn) {
        btn.addEventListener('click', function () {
          go(Number(btn.getAttribute('data-jump') || 0));
        });
      });
      notesBtn.addEventListener('click', function () {
        notesPanel.classList.toggle('is-open');
      });
      fsBtn.addEventListener('click', function () {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(function () {});
        } else if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(function () {});
        }
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
          e.preventDefault();
          go(current + 1);
        } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          go(current - 1);
        } else if (e.key === 'Home') {
          go(0);
        } else if (e.key === 'End') {
          go(slides.length - 1);
        } else if (e.key === 'n' || e.key === 'N') {
          notesPanel.classList.toggle('is-open');
        }
      });

      go(0);
    })();
  </script>
</body>
</html>
`;
}

export function buildPresentationPDFDocument(
  slides = PRESENTATION_SLIDES,
  meta = PRESENTATION_META
) {
  const list = Array.isArray(slides) ? slides : [];
  if (list.length === 0) {
    throw new Error('Cannot generate presentation PDF: no slides available.');
  }

  // 16:9 widescreen PDF canvas in points (960 x 540 pt)
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [960, 540] });
  const pageWidth = 960;
  const pageHeight = 540;
  const marginX = 48;

  list.forEach((slide, idx) => {
    if (idx > 0) doc.addPage([960, 540], 'landscape');
    const slideNum = slide.number ?? idx + 1;

    if (slide.layout === 'hero') {
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageWidth, pageHeight, 'F');
      doc.setFillColor(30, 58, 138);
      doc.rect(0, 0, pageWidth, 12, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(147, 197, 253);
      doc.text(String(slide.kicker || 'Project Presentation'), marginX, 118);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(28);
      doc.setTextColor(255, 255, 255);
      const titleLines = doc.splitTextToSize(slide.title, pageWidth - marginX * 2);
      doc.text(titleLines, marginX, 160);

      let y = 160 + titleLines.length * 36 + 12;
      if (slide.subtitle) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(14);
        doc.setTextColor(203, 213, 225);
        const subLines = doc.splitTextToSize(slide.subtitle, pageWidth - marginX * 2);
        doc.text(subLines, marginX, y);
        y += subLines.length * 20 + 18;
      }

      if (slide.tagline) {
        doc.setFont('courier', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(147, 197, 253);
        doc.text(slide.tagline, marginX, y);
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(148, 163, 184);
      doc.text(meta?.author || 'ExamGrid', marginX, pageHeight - 28);
      doc.text(`Slide ${slideNum} of ${list.length}`, pageWidth - marginX, pageHeight - 28, {
        align: 'right',
      });
      return;
    }

    // Standard content slide
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(29, 78, 216);
    doc.text(String(slide.kicker || `Slide ${slideNum}`), marginX, 44);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(15, 23, 42);
    doc.text(slide.title, marginX, 72);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(1);
    doc.line(marginX, 88, pageWidth - marginX, 88);

    let cursorY = 108;

    if (Array.isArray(slide.highlights) && slide.highlights.length > 0) {
      const boxGap = 14;
      const boxWidth = (pageWidth - marginX * 2 - boxGap * (slide.highlights.length - 1)) / slide.highlights.length;
      slide.highlights.forEach((h, hIdx) => {
        const bx = marginX + hIdx * (boxWidth + boxGap);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(bx, cursorY, boxWidth, 56, 6, 6, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        doc.text(String(h.label || ''), bx + 10, cursorY + 19);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(15, 23, 42);
        const valLines = doc.splitTextToSize(String(h.value || ''), boxWidth - 20);
        doc.text(valLines, bx + 10, cursorY + 37);
      });
      cursorY += 74;
    }

    const sections = Array.isArray(slide.sections) ? slide.sections : [];
    const colCount = sections.length >= 2 ? 2 : 1;
    const colGap = 20;
    const colWidth = (pageWidth - marginX * 2 - (colCount === 2 ? colGap : 0)) / colCount;
    const colY = [cursorY, cursorY];

    sections.forEach((sec, sIdx) => {
      const col = colCount === 2 ? sIdx % 2 : 0;
      const sx = marginX + col * (colWidth + colGap);
      let sy = colY[col];

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(30, 58, 138);
      doc.text(String(sec.heading || ''), sx, sy);
      sy += 18;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(51, 65, 85);

      (sec.items || []).forEach((item, itemIdx) => {
        const prefix = sec.numbered ? `${itemIdx + 1}. ` : '• ';
        const wrapped = doc.splitTextToSize(`${prefix}${item}`, colWidth - 8);
        doc.text(wrapped, sx, sy);
        sy += wrapped.length * 14 + 6;
      });

      colY[col] = sy + 12;
    });

    if (slide.closingStatement) {
      const bannerY = Math.max(colY[0], colY[1], 360);
      doc.setFillColor(15, 23, 42);
      doc.roundedRect(marginX, bannerY, pageWidth - marginX * 2, 40, 6, 6, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(255, 255, 255);
      doc.text(slide.closingStatement, pageWidth / 2, bannerY + 25, { align: 'center' });
    }

    // Speaker note & page footer
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 46, pageWidth - marginX, pageHeight - 46);
    if (slide.speakerNotes) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      const noteText = doc.splitTextToSize(`Notes: ${slide.speakerNotes}`, pageWidth - marginX * 2 - 90);
      doc.text(noteText[0] || '', marginX, pageHeight - 28);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`Slide ${slideNum} / ${list.length}`, pageWidth - marginX, pageHeight - 28, {
      align: 'right',
    });
  });

  return {
    doc,
    slideCount: list.length,
    filename: 'examgrid_project_presentation.pdf',
  };
}

export function triggerTextFileDownload(content, filename, mimeType = 'text/plain;charset=utf-8;') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    return false;
  }
  const blob = new Blob([content], { type: mimeType });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export function downloadPresentationMarkdown(slides = PRESENTATION_SLIDES, meta = PRESENTATION_META) {
  const markdown = buildPresentationMarkdown(slides, meta);
  const filename = 'examgrid_project_presentation.md';
  triggerTextFileDownload(markdown, filename, 'text/markdown;charset=utf-8;');
  return { filename, slideCount: slides.length, byteLength: markdown.length };
}

export function downloadPresentationHtml(slides = PRESENTATION_SLIDES, meta = PRESENTATION_META) {
  const html = buildStandaloneSlideshowHtml(slides, meta);
  const filename = 'examgrid_interactive_slideshow.html';
  triggerTextFileDownload(html, filename, 'text/html;charset=utf-8;');
  return { filename, slideCount: slides.length, byteLength: html.length };
}

export function downloadPresentationPDF(slides = PRESENTATION_SLIDES, meta = PRESENTATION_META) {
  const { doc, slideCount, filename } = buildPresentationPDFDocument(slides, meta);
  doc.save(filename);
  return { filename, slideCount };
}
