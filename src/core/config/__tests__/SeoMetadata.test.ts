import { describe, it, expect } from 'vitest';
import indexHtml from '../../../../index.html?raw';
import sitemapXml from '../../../../public/sitemap.xml?raw';
import appSrc from '../../../App.tsx?raw';

const SITE_URL = 'https://katsu2013.github.io/sakura-editor-web/';
const OGP_IMAGE_URL = `${SITE_URL}ogp.png`;

describe('SEO metadata & unofficial attribution', () => {
  it('defines descriptive title, meta description, robots, canonical, OGP, and Twitter Card in index.html', () => {
    expect(indexHtml).toMatch(/<title>[^<]*Sakura Editor Web（非公式）[^<]*<\/title>/);
    expect(indexHtml).toMatch(/<meta\s+name="description"\s+content="[^"]*非公式[^"]*文字コード変換[^"]*Grep[^"]*マクロ[^"]*印刷プレビュー[^"]*"/s);
    expect(indexHtml).toContain('<meta name="robots" content="index, follow" />');
    expect(indexHtml).toContain(`<link rel="canonical" href="${SITE_URL}" />`);

    expect(indexHtml).toContain('<meta property="og:type" content="website" />');
    expect(indexHtml).toContain(`<meta property="og:url" content="${SITE_URL}" />`);
    expect(indexHtml).toContain('<meta property="og:locale" content="ja_JP" />');
    expect(indexHtml).toContain(`<meta property="og:image" content="${OGP_IMAGE_URL}" />`);
    expect(indexHtml).toMatch(/<meta\s+property="og:title"/);
    expect(indexHtml).toMatch(/<meta\s+property="og:description"/);

    expect(indexHtml).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(indexHtml).toContain(`<meta name="twitter:image" content="${OGP_IMAGE_URL}" />`);
  });

  it('embeds valid WebApplication JSON-LD with unofficial disclaimer and free offer', () => {
    const match = indexHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(match).not.toBeNull();
    const jsonLd = JSON.parse(match![1]);
    expect(jsonLd['@context']).toBe('https://schema.org');
    expect(jsonLd['@type']).toBe('WebApplication');
    expect(jsonLd.url).toBe(SITE_URL);
    expect(jsonLd.image).toBe(OGP_IMAGE_URL);
    expect(jsonLd.description).toContain('非公式');
    expect(jsonLd.applicationCategory).toBe('UtilitiesApplication');
    expect(jsonLd.offers).toMatchObject({ '@type': 'Offer', price: '0', priceCurrency: 'JPY' });
  });

  it('provides public/sitemap.xml listing the canonical top-page URL', () => {
    expect(sitemapXml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(sitemapXml).toContain(`<loc>${SITE_URL}</loc>`);
  });

  it('retains (非公式) in the default dynamic document.title format while preserving custom format strings', () => {
    expect(appSrc).toContain('サクラエディタ Web (非公式) 2.4.3.7173');
    expect(appSrc).toContain('document.title = formattedWindowTitle;');
  });
});
