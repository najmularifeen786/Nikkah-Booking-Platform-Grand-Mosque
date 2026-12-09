import PDFDocument from 'pdfkit';

export function streamPaymentReceipt(res, application, payment) {
  const filename = `Receipt-${application.applicationCode}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  const document = new PDFDocument({ size: 'A4', margin: 56 });
  document.pipe(res);
  document.fontSize(18).text('Nikah Booking Payment Receipt', { align: 'center' });
  document.moveDown(1.5);
  document.fontSize(11);
  document.text(`Application: ${application.applicationCode}`);
  document.text(`Amount: PKR ${payment.amountPkr.toLocaleString('en-PK')}`);
  document.text(`Payment method: ${payment.method || 'Recorded by mosque staff'}`);
  document.text(`Transaction reference: ${payment.transactionReference || 'Recorded by mosque staff'}`);
  document.text(`Verified at: ${payment.reviewedAt ? payment.reviewedAt.toISOString() : '—'}`);
  document.moveDown();
  document.text('This receipt confirms that the mosque manually verified the payment proof.');
  document.end();
}
