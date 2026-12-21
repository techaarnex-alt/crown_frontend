export async function waitForReportPages(stack) {
  if (!stack) throw new Error('Report preview is unavailable.');
  await document.fonts?.ready;
  for (let frame = 0; frame < 120; frame++) {
    const state = stack.dataset.paginationState;
    if (state === 'ready') return Array.from(stack.querySelectorAll('.report-paper'));
    if (state === 'overflow') throw new Error('A report row exceeds the available page space.');
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  throw new Error('Report pagination did not finish.');
}

const REPORT_PDF_CAPTURE_SCALE = 3; // A4 at roughly 300 DPI for sharp print/PDF output.

export async function createReportPdf(stack) {
  const sheets = await waitForReportPages(stack);
  if (!sheets.length) throw new Error('The report has no pages.');
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  for (const [index, sheet] of sheets.entries()) {
    const canvas = await html2canvas(sheet, {
      scale: REPORT_PDF_CAPTURE_SCALE,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
    });
    if (!canvas.width || !canvas.height) throw new Error('Report page capture is empty.');
    if (index > 0) pdf.addPage();
    // PNG avoids JPEG compression artifacts around small report text, barcodes,
    // signatures, and fine letterhead lines.
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, width, height, undefined, 'NONE');
    canvas.width = 0;
    canvas.height = 0;
  }
  return pdf.output('blob');
}
