export async function waitForReportPages(stack) {
  if (!stack) throw new Error('Report preview is unavailable.');
  await document.fonts?.ready;
  for (let frame = 0; frame < 600; frame++) {
    const state = stack.dataset.paginationState;
    if (!stack.isConnected) throw new Error('Report preview was closed.');
    if (state === 'ready') {
      const pages = Array.from(stack.querySelectorAll('.report-paper'));
      await Promise.all(Array.from(stack.querySelectorAll('img'), image => image.decode()));
      if (stack.isConnected && stack.dataset.paginationState === 'ready' && pages.every(page => stack.contains(page))) return pages;
      continue;
    }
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
    if (!stack.isConnected || !stack.contains(sheet) || stack.dataset.paginationState !== 'ready') {
      throw new Error('Report layout changed during export. Please retry.');
    }
    const canvas = await html2canvas(sheet, {
      scale: REPORT_PDF_CAPTURE_SCALE,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
    });
    if (!canvas.width || !canvas.height) throw new Error('Report page capture is empty.');
    if (index > 0) pdf.addPage();
    // PNG avoids JPEG compression artifacts around small report text, barcodes,
    // signatures, and fine letterhead lines while keeping file size reasonable.
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, width, height, undefined, 'FAST');
    canvas.width = 0;
    canvas.height = 0;
  }
  return pdf.output('blob');
}
