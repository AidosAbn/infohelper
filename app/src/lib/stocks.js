export const markets = [
  { name: 'США', companies: [
    { key: 'nasdaq-aapl', id: '6408', name: 'Apple · AAPL · NASDAQ', currency: 'USD', path: 'apple-computer-inc' },
    { key: 'nasdaq-msft', id: '252', name: 'Microsoft · MSFT · NASDAQ', currency: 'USD', path: 'microsoft-corp' },
  ] },
  { name: 'Казахстан', companies: [
    { key: 'kase-hsbk', id: '993133', name: 'Halyk Bank · HSBK · KASE', currency: 'KZT', path: 'halyk-bank-ao' },
    { key: 'kase-kzap', id: '1170107', name: 'Казатомпром · KZAP · KASE', currency: 'KZT', path: 'nak-kazatomprom-ao' },
  ] },
  { name: 'Китай — Шэньчжэнь', companies: [
    { key: 'szse-002594', id: '944073', name: 'BYD · 002594 · SZSE', currency: 'CNY', path: 'byd-a' },
    { key: 'szse-300750', id: '1088093', name: 'CATL · 300750 · SZSE', currency: 'CNY', path: 'amperex-tech-a' },
  ] },
  { name: 'Китай — Гонконг', companies: [
    { key: 'hkex-0700', id: '102047', name: 'Tencent · 0700 · HKEX', currency: 'HKD', path: 'tencent-holdings-hk' },
    { key: 'hkex-9988', id: '1155537', name: 'Alibaba · 9988 · HKEX', currency: 'HKD', path: 'alibaba-group-holding-hk' },
  ] },
]

export function chartUrl(company, width) {
  const url = new URL('https://ssltvc.investing.com/')
  url.search = new URLSearchParams({
    pair_ID: company.id, height: '480', width: String(width), interval: '86400',
    plotStyle: 'line', domain_ID: '7', lang_ID: '7', timezone_ID: '8',
  })
  return url.href
}
