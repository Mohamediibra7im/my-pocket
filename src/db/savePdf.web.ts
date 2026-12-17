/** Web: draws the report page in a hidden A4 frame and downloads it as a PDF file. */
export async function savePdf(html: string, name: string): Promise<boolean> {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas')]);
  const frame = document.createElement('iframe');
  // 794×1123 px is A4 at 96 dpi; kept off-screen but laid out at full size.
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0';
  document.body.appendChild(frame);
  try {
    await new Promise<void>((done) => {
      frame.onload = () => done();
      frame.srcdoc = html;
    });
    const doc = frame.contentDocument!;
    await doc.fonts.ready;
    const canvas = await html2canvas(doc.body.firstElementChild as HTMLElement, {
      scale: 2,
      backgroundColor: '#F5EDE1',
    });
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);
    pdf.save(name);
    return true;
  } finally {
    frame.remove();
  }
}
