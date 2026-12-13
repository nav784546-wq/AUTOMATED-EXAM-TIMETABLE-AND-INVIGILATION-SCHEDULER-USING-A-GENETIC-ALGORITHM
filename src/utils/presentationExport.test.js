import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESENTATION_SLIDES, PRESENTATION_META } from '../data/presentationDeck.js';
import {
  buildPresentationMarkdown,
  buildPresentationPDFDocument,
  buildStandaloneSlideshowHtml,
  escapeHtml,
} from './presentationExport.js';

test('PRESENTATION_SLIDES contains all 12 numbered slides with speaker notes', () => {
  assert.equal(PRESENTATION_SLIDES.length, 12);
  PRESENTATION_SLIDES.forEach((slide, idx) => {
    assert.equal(slide.number, idx + 1);
    assert.ok(slide.title.length > 0);
    assert.ok(slide.speakerNotes.length > 0);
  });
});

test('buildPresentationMarkdown generates complete Markdown deck with speaker notes', () => {
  const md = buildPresentationMarkdown(PRESENTATION_SLIDES, PRESENTATION_META);
  assert.match(md, /^# ExamGrid — Project Presentation \(12-Slide PPT Deck\)/);
  assert.match(md, /## Slide 1: ExamGrid — Automated Examination Management/);
  assert.match(md, /## Slide 7: Genetic Algorithm Engine & Hard Constraints/);
  assert.match(md, /1\. Batch-Wise Session Consistency:/);
  assert.match(md, /HOLIDAY – SUNDAY/);
  assert.match(md, /## Slide 11: Verification & Automated Testing Results/);
  assert.match(md, /114 \/ 114 JavaScript unit tests passing/);
  assert.match(md, /## Slide 12: Conclusion & Future Scope/);
  assert.match(md, /\*\*Thank You — Q&A\*\*/);
  assert.match(md, /\*\*Speaker Notes:\*\*/);
});

test('buildStandaloneSlideshowHtml renders self-contained HTML viewer with keyboard controls and safe escaping', () => {
  const customSlides = [
    ...PRESENTATION_SLIDES.slice(0, 11),
    {
      ...PRESENTATION_SLIDES[11],
      speakerNotes: '<script>alert("xss")</script> Safe notes',
    },
  ];
  const html = buildStandaloneSlideshowHtml(customSlides, PRESENTATION_META);
  assert.match(html, /^<!DOCTYPE html>/);
  assert.match(html, /1 \/ 12/);
  assert.match(html, /ArrowRight/);
  assert.match(html, /Speaker Notes/);
  assert.ok(!html.includes('<script>alert("xss")</script>'));
  assert.ok(html.includes(escapeHtml('<script>alert("xss")</script>')));
});

test('buildPresentationPDFDocument generates 12-page 16:9 widescreen PDF', () => {
  const result = buildPresentationPDFDocument(PRESENTATION_SLIDES, PRESENTATION_META);
  assert.equal(result.slideCount, 12);
  assert.equal(result.filename, 'examgrid_project_presentation.pdf');
  assert.equal(result.doc.getNumberOfPages(), 12);
});
