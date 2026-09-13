import React, { useRef, useState, useEffect, useMemo, forwardRef, useImperativeHandle } from 'react';
import jsPDF from 'jspdf';
import { toPng } from 'html-to-image';
import { QrCode, Printer, Download, Share2, ZoomIn, ZoomOut } from 'lucide-react';
import { Invoice, Business } from '../../types';
import { ModernTemplate } from '../templates/ModernTemplate';
import { Button } from '../../components/common/Button';
import { useNotification } from '../../context/NotificationContext';
import { generateUPIPaymentString } from '../../utils/upiHelper';
import { formatINR, formatDate } from '../../utils/currency';
import { makeWhiteTransparent } from '../../utils/imageCompressor';

export interface InvoicePreviewProps {
  invoice: Invoice;
  business: Business;
  onShareWhatsApp?: () => void;
}

export interface InvoicePreviewHandle {
  downloadPDF: () => Promise<void>;
  shareWithPDF: () => Promise<void>;
  print: () => void;
}

// 1x1 transparent PNG data URI as fallback for broken / CORS-blocked images
const TRANSPARENT_PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

const snapshotOptions = {
  skipFonts: true,
  pixelRatio: 2,
  backgroundColor: '#ffffff',
  imagePlaceholder: TRANSPARENT_PIXEL,
  onImageErrorHandler: (event: any) => {
    console.warn('Image resource failed to load during snapshot; continuing with transparent placeholder.', event);
  },
};

const BASE_WIDTH = 794; // Standard A4 pixel width at 96 DPI (210mm)

/**
 * Prepares all <img> elements inside the printable container before snapshotting:
 * 1. Waits for decoding so no incomplete/broken images exist.
 * 2. Draws images to canvas and runs makeWhiteTransparent so logos and signatures
 *    have 100% transparent backgrounds in the generated PDF.
 * 3. Inlines them as base64 data URLs to prevent CORS / foreignObject network blocks.
 */
const prepareImagesForSnapshot = async (container: HTMLElement): Promise<void> => {
  const imgElements = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgElements.map(async (img) => {
      try {
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          });
        }
        if (img.decode) {
          await img.decode().catch(() => {});
        }

        const naturalW = img.naturalWidth || img.width;
        const naturalH = img.naturalHeight || img.height;
        if (naturalW > 0 && naturalH > 0) {
          const canvas = document.createElement('canvas');
          canvas.width = naturalW;
          canvas.height = naturalH;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.clearRect(0, 0, naturalW, naturalH);
            ctx.drawImage(img, 0, 0, naturalW, naturalH);
            // Remove white background on logos and signatures
            const isLogoOrSig =
              img.alt?.toLowerCase().includes('logo') ||
              img.alt?.toLowerCase().includes('sign') ||
              img.className.includes('object-contain');
            if (isLogoOrSig) {
              makeWhiteTransparent(ctx, naturalW, naturalH, 225);
            }
            const cleanDataUri = canvas.toDataURL('image/png');
            img.src = cleanDataUri;
          }
        }
      } catch (err) {
        console.warn('Image snapshot preprocessing notice:', err);
      }
    })
  );
};

export const InvoicePreview = forwardRef<InvoicePreviewHandle, InvoicePreviewProps>(({
  invoice,
  business,
  onShareWhatsApp,
}, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const { showToast } = useNotification();
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);

  // Responsive scaling state
  const [containerWidth, setContainerWidth] = useState<number>(800);
  const [contentHeight, setContentHeight] = useState<number>(1123);
  const [isAutoFit, setIsAutoFit] = useState(true);
  const [zoom, setZoom] = useState<number>(1);

  // Measure container width responsively
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerWidth(entry.contentRect.width);
        }
      }
    });
    observer.observe(containerRef.current);
    setContainerWidth(containerRef.current.clientWidth || 800);
    return () => observer.disconnect();
  }, []);

  // Measure content height whenever invoice items or template change
  useEffect(() => {
    if (!previewRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.height > 0) {
          setContentHeight(entry.contentRect.height);
        }
      }
    });
    observer.observe(previewRef.current);
    setContentHeight(previewRef.current.offsetHeight || 1123);
    return () => observer.disconnect();
  }, [invoice]);

  // Compute scale to fit available container width without cutting off edges
  const autoScale = useMemo(() => {
    // 32px padding inside container
    const availableWidth = Math.max(280, containerWidth - 32);
    return Math.min(1, Math.round((availableWidth / BASE_WIDTH) * 1000) / 1000);
  }, [containerWidth]);

  const effectiveScale = isAutoFit ? autoScale : zoom;

  const handleZoomIn = () => {
    setIsAutoFit(false);
    setZoom((prev) => Math.min(1.5, Math.round((prev + 0.1) * 10) / 10));
  };

  const handleZoomOut = () => {
    setIsAutoFit(false);
    setZoom((prev) => Math.max(0.4, Math.round((prev - 0.1) * 10) / 10));
  };

  const handleToggleFit = () => {
    if (isAutoFit) {
      setIsAutoFit(false);
      setZoom(1);
    } else {
      setIsAutoFit(true);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = async () => {
    if (!previewRef.current) return;
    setIsGeneratingPDF(true);

    try {
      showToast({ type: 'info', title: 'Generating PDF...', message: 'Rendering vector A4 layout.' });

      // Ensure all images (logo, qr, signature) are inlined with transparent backgrounds
      await prepareImagesForSnapshot(previewRef.current);

      // 1. Generate high-resolution PNG snapshot strictly of the 794px A4 sheet
      const unscaledHeight = previewRef.current.scrollHeight || 1123;
      const imgData = await toPng(previewRef.current, {
        ...snapshotOptions,
        width: BASE_WIDTH,
        height: unscaledHeight,
      });

      // 2. Compute exact A4 dimensions
      const img = new Image();
      img.src = imgData;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const pdf = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (img.height * pdfWidth) / img.width;

      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);

      // Embed universal HTTPS clickable link over the QR code area
      if (business.upi_id) {
        const upiUrl = generateUPIPaymentString({
          upiId: business.upi_id,
          payeeName: business.name,
          amount: invoice.balance_due,
          transactionNote: `Bill ${invoice.invoice_number}`,
        });

        const qrContainer = previewRef.current.querySelector('a[title*="UPI"]') || previewRef.current.querySelector('img[alt="UPI Payment QR"]');
        if (qrContainer) {
          const containerRect = previewRef.current.getBoundingClientRect();
          const qrRect = qrContainer.getBoundingClientRect();
          const xMm = Math.max(0, ((qrRect.left - containerRect.left) / containerRect.width) * pdfWidth - 1);
          const yMm = Math.max(0, ((qrRect.top - containerRect.top) / containerRect.height) * pdfHeight - 1);
          const wMm = (qrRect.width / containerRect.width) * pdfWidth + 2;
          const hMm = (qrRect.height / containerRect.height) * pdfHeight + 2;

          pdf.link(xMm, yMm, wMm, hMm, { url: upiUrl });
        }
      }

      // Clean filename and guarantee .pdf extension
      const rawNum = invoice.invoice_number || 'Invoice';
      const cleanNum = rawNum.replace(/[/\\?%*:|"<>]/g, '_').trim();
      const fileName = `${cleanNum}.pdf`;

      // Save directly as PDF file to user's device
      pdf.save(fileName);

      showToast({
        type: 'success',
        title: 'PDF Downloaded',
        message: `${fileName} saved to your device.`,
      });
    } catch (err: any) {
      console.error('PDF generation error:', err);
      showToast({
        type: 'error',
        title: 'PDF Export Failed',
        message: err?.message || 'Could not generate PDF download.',
      });
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const handleShareWithPDF = async () => {
    if (!previewRef.current) return;
    setIsGeneratingPDF(true);

    try {
      showToast({ type: 'info', title: 'Preparing PDF for WhatsApp...', message: 'Optimizing PDF attachment.' });

      // Ensure all images (logo, qr, signature) are inlined with transparent backgrounds
      await prepareImagesForSnapshot(previewRef.current);

      const unscaledHeight = previewRef.current.scrollHeight || 1123;
      const imgData = await toPng(previewRef.current, {
        ...snapshotOptions,
        width: BASE_WIDTH,
        height: unscaledHeight,
      });

      const img = new Image();
      img.src = imgData;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const pdf = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (img.height * pdfWidth) / img.width;
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);

      if (business.upi_id) {
        const upiUrl = generateUPIPaymentString({
          upiId: business.upi_id,
          payeeName: business.name,
          amount: invoice.balance_due,
          transactionNote: `Bill ${invoice.invoice_number}`,
        });

        const qrContainer = previewRef.current.querySelector('a[title*="UPI"]') || previewRef.current.querySelector('img[alt="UPI Payment QR"]');
        if (qrContainer) {
          const containerRect = previewRef.current.getBoundingClientRect();
          const qrRect = qrContainer.getBoundingClientRect();
          const xMm = Math.max(0, ((qrRect.left - containerRect.left) / containerRect.width) * pdfWidth - 1);
          const yMm = Math.max(0, ((qrRect.top - containerRect.top) / containerRect.height) * pdfHeight - 1);
          const wMm = (qrRect.width / containerRect.width) * pdfWidth + 2;
          const hMm = (qrRect.height / containerRect.height) * pdfHeight + 2;

          pdf.link(xMm, yMm, wMm, hMm, { url: upiUrl });
        }
      }

      const rawNum = invoice.invoice_number || 'Invoice';
      const cleanNum = rawNum.replace(/[/\\?%*:|"<>]/g, '_').trim();
      const fileName = `${cleanNum}.pdf`;

      const pdfBlob = pdf.output('blob');
      const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });

      const partyGreeting = invoice.party_name ? `Dear ${invoice.party_name},` : 'Hello,';
      const shareText = `${partyGreeting}\n\nPlease find your tax invoice *${invoice.invoice_number}* for *${formatINR(
        invoice.grand_total
      )}* from *${business.name}* attached.\n\nBalance Due: *${formatINR(
        invoice.balance_due
      )}*\nDue Date: *${formatDate(invoice.due_date)}*\n\nThank you for your business!`;

      // 1. Mobile & supported desktop Web Share API: Native file sharing
      if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({
          files: [pdfFile],
          title: `Invoice ${invoice.invoice_number}`,
          text: shareText,
        });
        showToast({ type: 'success', title: 'Shared Successfully', message: 'Invoice PDF shared.' });
        return;
      }

      // 2. Desktop Browser: Always download the PDF file and open WhatsApp
      pdf.save(fileName);

      const cleanPhone = (invoice.party_phone || '').replace(/[^0-9]/g, '');
      const encodedText = encodeURIComponent(shareText);
      const waUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encodedText}` : `https://wa.me/?text=${encodedText}`;

      showToast({
        type: 'success',
        title: 'PDF Downloaded & WhatsApp Ready',
        message: `${fileName} downloaded. Attach the file in your WhatsApp chat.`,
      });

      window.open(waUrl, '_blank');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error('Share error:', err);
        showToast({ type: 'error', title: 'Share Failed', message: 'Could not complete sharing.' });
      }
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  useImperativeHandle(ref, () => ({
    downloadPDF: handleDownloadPDF,
    shareWithPDF: handleShareWithPDF,
    print: handlePrint,
  }));

  return (
    <div className="space-y-4">
      {/* Top Action Toolbar (Hidden during print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 hidden sm:inline">
            Live A4 Invoice Preview
          </span>
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700 text-xs">
            <button
              type="button"
              onClick={handleZoomOut}
              className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded text-slate-600 dark:text-slate-300 disabled:opacity-30 transition-colors"
              title="Zoom Out (-10%)"
              disabled={zoom <= 0.4 && !isAutoFit}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleToggleFit}
              className={`px-2 py-0.5 rounded text-[11px] font-mono font-medium transition-colors ${
                isAutoFit
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
              }`}
              title={isAutoFit ? 'Auto-fit width (Click for 100%)' : 'Click to Auto-Fit'}
            >
              {isAutoFit ? `Fit (${Math.round(autoScale * 100)}%)` : `${Math.round(zoom * 100)}%`}
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded text-slate-600 dark:text-slate-300 disabled:opacity-30 transition-colors"
              title="Zoom In (+10%)"
              disabled={zoom >= 1.5 && !isAutoFit}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {business.upi_id && invoice.balance_due > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="text-indigo-600 border-indigo-200 hover:bg-indigo-50 dark:border-indigo-800 dark:hover:bg-indigo-950/50"
              onClick={() => {
                const upi = generateUPIPaymentString({
                  upiId: business.upi_id || '',
                  payeeName: business.name,
                  amount: invoice.balance_due,
                  transactionNote: `Bill ${invoice.invoice_number}`,
                });
                if (upi) {
                  window.location.href = upi;
                }
              }}
              leftIcon={<QrCode className="w-3.5 h-3.5 text-indigo-600" />}
            >
              Pay via UPI
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleShareWithPDF}
            isLoading={isGeneratingPDF}
            leftIcon={<Share2 className="w-3.5 h-3.5 text-emerald-600" />}
          >
            Share PDF
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint} leftIcon={<Printer className="w-3.5 h-3.5" />}>
            Print
          </Button>
          <Button
            size="sm"
            onClick={handleDownloadPDF}
            isLoading={isGeneratingPDF}
            leftIcon={<Download className="w-3.5 h-3.5" />}
          >
            Download PDF
          </Button>
        </div>
      </div>

      {/* Printable Invoice Container */}
      <div
        ref={containerRef}
        className="invoice-print-container bg-slate-100 dark:bg-slate-900/60 p-2 sm:p-4 rounded-2xl overflow-x-auto w-full max-w-full flex justify-center items-start"
      >
        <div
          className="invoice-scale-wrapper transition-all duration-100 flex justify-center mx-auto"
          style={{
            width: `${Math.ceil(BASE_WIDTH * effectiveScale)}px`,
            height: `${Math.ceil(contentHeight * effectiveScale)}px`,
            position: 'relative',
          }}
        >
          <div
            className="invoice-scale-inner"
            style={{
              transform: `scale(${effectiveScale})`,
              transformOrigin: 'top left',
              width: `${BASE_WIDTH}px`,
              minWidth: `${BASE_WIDTH}px`,
              position: 'absolute',
              top: 0,
              left: 0,
            }}
          >
            <div
              ref={previewRef}
              id="invoice-printable-area"
              className="bg-white shadow-sm print:shadow-none box-border shrink-0"
              style={{ width: `${BASE_WIDTH}px`, minWidth: `${BASE_WIDTH}px` }}
            >
              <ModernTemplate invoice={invoice} business={business} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

InvoicePreview.displayName = 'InvoicePreview';
