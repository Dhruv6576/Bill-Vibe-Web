import { renderToBuffer } from '@react-pdf/renderer';
import { expect, test } from 'vitest';
import { business, doc } from './fixtures';
import { StatementPdf } from './StatementPdf';

test('renders a statement PDF', async () => {
  const buf = await renderToBuffer(
    <StatementPdf business={business} party={doc.party} from="2026-04-01" to="2026-11-30" opening={10000} openingDate="2026-04-01"
      rows={[{ date: '2026-11-02', particulars: 'Invoice INV/2026-27/0001', items: 'SMPS 12V 2A × 10 pcs, Adapter 5V × 4 pcs', debit: 306800, credit: 0, balance: 316800 }]} closing={316800} />,
  );
  expect(buf.subarray(0, 4).toString()).toBe('%PDF');
  if (process.env.PDF_OUT) (await import('node:fs')).writeFileSync(`${process.env.PDF_OUT}/statement.pdf`, buf);
});
