import { UnprocessableEntityException } from '@nestjs/common';
import { HtmlTextExtractor } from './html-text-extractor.js';

describe('HtmlTextExtractor', () => {
  let extractor: HtmlTextExtractor;

  beforeEach(() => {
    extractor = new HtmlTextExtractor();
  });

  it('extracts semantic content and removes navigation and scripts', () => {
    const html = `
      <html>
        <body>
          <nav>Navigation must not appear</nav>
          <script>secretScript()</script>
          <main>
            <h1>Demande de passeport</h1>
            <p>Présentez les documents requis.</p>
            <p>يمكن تقديم الطلب.</p>
          </main>
          <footer>Footer must not appear</footer>
        </body>
      </html>
    `;

    const result = extractor.extract(Buffer.from(html, 'utf8'), 'text/html', 'utf-8');

    expect(result).toContain('Demande de passeport');
    expect(result).toContain('Présentez les documents requis.');
    expect(result).toContain('يمكن تقديم الطلب');
    expect(result).not.toContain('Navigation');
    expect(result).not.toContain('secretScript');
    expect(result).not.toContain('Footer');
  });

  it('extracts UTF-8 plain text', () => {
    const result = extractor.extract(
      Buffer.from('إجراءات الحالة المدنية\nDémarches administratives', 'utf8'),
      'text/plain',
    );

    expect(result).toContain('إجراءات الحالة المدنية');
    expect(result).toContain('Démarches administratives');
  });

  it('respects the declared HTTP charset', () => {
    const html = '<main><p>Présentation administrative</p></main>';
    const body = Buffer.from(html, 'latin1');

    const result = extractor.extract(body, 'text/html', 'windows-1252');

    expect(result).toContain('Présentation administrative');
  });
  it('rejects empty content', () => {
    expect(() => extractor.extract(Buffer.from('<html><body></body></html>'), 'text/html')).toThrow(
      UnprocessableEntityException,
    );
  });

  it('rejects unsupported media types', () => {
    expect(() => extractor.extract(Buffer.from('data'), 'application/pdf')).toThrow(
      UnprocessableEntityException,
    );
  });
});
