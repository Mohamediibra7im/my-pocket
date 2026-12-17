import { escapeHtml, reportHtml } from './reportPdf';

const base = {
  period: '17 Dec – 16 Jan',
  generatedOn: '17 Dec 2026',
  report: {
    spent: 115000,
    income: 1300000,
    byAccount: [{ key: 'personal' as const, spent: 100000 }],
    topPlaces: [{ name: 'Netflix', spent: 20000, count: 1 }],
  },
  changePercent: 20,
  names: { personal: 'Personal' },
  colors: { personal: '#C795BF' },
};

test('escapes text that came from messages', () => {
  expect(escapeHtml(`<img src=x onerror="a">&'`)).toBe('&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
});

test('a place name can never inject markup into the PDF', () => {
  const html = reportHtml({
    ...base,
    report: { ...base.report, topPlaces: [{ name: '<script>x</script>', spent: 1, count: 1 }] },
  });
  expect(html).not.toContain('<script>x</script>');
  expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
});

test('shows the brand, period, totals and the change from last month', () => {
  const html = reportHtml(base);
  expect(html).toContain('My Pocket');
  expect(html).toContain('17 Dec – 16 Jan');
  expect(html).toContain('1,150');
  expect(html).toContain('13,000');
  expect(html).toContain('20% more than last month');
  expect(html).toContain('Netflix');
  expect(html).toContain('Biggest spending');
  expect(html).toContain('1 payment');
});

test('first month has nothing to compare with', () => {
  expect(reportHtml({ ...base, changePercent: null })).toContain('First month');
});
