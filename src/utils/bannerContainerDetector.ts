import type { BannerPlacement } from '../types';

export interface DetectedContainerDimensions {
  placement: BannerPlacement;
  viewport: 'desktop' | 'mobile';
  breakpointLabel: string;
  viewportWidth: number;
  viewportHeight: number;
  renderedWidth: number;
  renderedHeight: number;
  aspectRatio: number;
  recommendedWidth: number;
  recommendedHeight: number;
  objectFit: string;
  objectPosition: string;
  orientation: 'landscape' | 'portrait' | 'square';
}

export type DetectedBannerSpecMap = Record<
  BannerPlacement,
  {
    desktop: DetectedContainerDimensions;
    mobile: DetectedContainerDimensions;
  }
>;

function detectResponsiveBreakpointsFromStylesheets(): {
  mobileMaxWidth: number;
} {
  let smallestMax = 0;

  try {
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList | undefined;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      if (!rules) continue;

      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSMediaRule) {
          const text = rule.conditionText || rule.media.mediaText || '';
          const match = text.match(/max-width:\s*(\d+)px/i);
          if (!match) continue;
          const maxPx = Number(match[1]);
          // Check whether this @media block actually styles banner elements
          const touchesBanner = Array.from(rule.cssRules).some((inner) => {
            if (inner instanceof CSSStyleRule) {
              return /\.(hero|promo-slide)\b/.test(inner.selectorText);
            }
            return false;
          });
          if (touchesBanner && maxPx > 0) {
            smallestMax = smallestMax === 0 ? maxPx : Math.min(smallestMax, maxPx);
          }
        }
      }
    }
  } catch {
    // Cross-origin or empty stylesheets fallback safely
  }

  return {
    mobileMaxWidth: smallestMax > 0 ? smallestMax : 700,
  };
}

function collectDocumentStyleTagsHtml(): string {
  const tags: string[] = [];
  for (const el of Array.from(document.head.querySelectorAll('link[rel="stylesheet"], style'))) {
    if (el.tagName.toLowerCase() === 'link') {
      const href = (el as HTMLLinkElement).href;
      if (href) {
        tags.push(`<link rel="stylesheet" href="${href}">`);
      }
    } else if (el.textContent) {
      tags.push(`<style>${el.textContent}</style>`);
    }
  }
  return tags.join('\n');
}

function measureProbeInIframe(
  vpWidth: number,
  vpHeight: number,
  viewport: 'desktop' | 'mobile',
  breakpointLabel: string,
): Promise<{ hero: DetectedContainerDimensions; promo: DetectedContainerDimensions }> {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.style.position = 'fixed';
    iframe.style.left = '-20000px';
    iframe.style.top = '0';
    iframe.style.width = `${vpWidth}px`;
    iframe.style.height = `${vpHeight}px`;
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    iframe.style.pointerEvents = 'none';

    const stylesHtml = collectDocumentStyleTagsHtml();
    const tinySvg =
      'data:image/svg+xml;utf8,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"></svg>');

    iframe.srcdoc = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<base href="${window.location.origin}/">
${stylesHtml}
</head>
<body style="margin:0;padding:0;overflow:hidden;">
<div class="horizons-storefront" style="min-height:auto;">
  <main>
    <div class="hero-frame">
      <section class="hero hero-slider">
        <div class="hero-slides-stack">
          <div class="hero-slide is-active">
            <a class="hero-media-link" href="#">
              <picture><img src="${tinySvg}" alt=""></picture>
            </a>
          </div>
        </div>
      </section>
    </div>
    <section class="promo-slider-section promo-slider" id="promotions">
      <div class="slider-container">
        <div class="slider-track">
          <div class="slider-slide">
            <div class="promo-slide">
              <a class="promo-media-link" href="#">
                <picture><img src="${tinySvg}" alt=""></picture>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>
</div>
</body>
</html>`;

    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Banner container measurement timed out'));
    }, 6000);

    const cleanup = () => {
      window.clearTimeout(timeout);
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    iframe.onload = () => {
      // Wait 2 animation frames so external CSS finishes layout calculation
      const win = iframe.contentWindow;
      const doc = iframe.contentDocument;
      if (!win || !doc) {
        cleanup();
        reject(new Error('Missing probe iframe document'));
        return;
      }

      const readBoxes = () => {
        const heroEl = doc.querySelector('.hero');
        const heroImgEl = doc.querySelector('.hero-slide img');
        const promoEl = doc.querySelector('.promo-slide');
        const promoImgEl = doc.querySelector('.promo-slide img');

        if (!heroEl || !promoEl) {
          cleanup();
          reject(new Error('Banner probe DOM missing'));
          return;
        }

        const buildSpec = (
          placement: BannerPlacement,
          boxEl: Element,
          imgEl: Element | null,
        ): DetectedContainerDimensions => {
          const rect = boxEl.getBoundingClientRect();
          const w = Math.max(1, Number(rect.width.toFixed(2)));
          const h = Math.max(1, Number(rect.height.toFixed(2)));
          const ratio = w / h;
          const imgStyle = imgEl ? win.getComputedStyle(imgEl) : null;
          // 2x Retina pixel target for mobile viewports (< 700px wide), 1x crisp on desktop
          const pixelScale = vpWidth < 700 ? 2 : 1;
          const recW = Math.round(w * pixelScale);
          const recH = Math.round(h * pixelScale);
          const orientation: 'landscape' | 'portrait' | 'square' =
            Math.abs(ratio - 1) < 0.05 ? 'square' : ratio > 1 ? 'landscape' : 'portrait';

          return {
            placement,
            viewport,
            breakpointLabel,
            viewportWidth: vpWidth,
            viewportHeight: vpHeight,
            renderedWidth: w,
            renderedHeight: h,
            aspectRatio: ratio,
            recommendedWidth: recW,
            recommendedHeight: recH,
            objectFit: imgStyle?.objectFit || 'cover',
            objectPosition: imgStyle?.objectPosition || '50% 50%',
            orientation,
          };
        };

        const result = {
          hero: buildSpec('banner_1', heroEl, heroImgEl),
          promo: buildSpec('banner_2', promoEl, promoImgEl),
        };
        cleanup();
        resolve(result);
      };

      // Give browser two ticks + stylesheet readiness check
      win.requestAnimationFrame(() => {
        win.requestAnimationFrame(() => {
          readBoxes();
        });
      });
    };

    document.body.appendChild(iframe);
  });
}

/**
 * Dynamically inspects actual live `.hero` and `.promo-slide` DOM containers
 * across the desktop & mobile CSS breakpoints without hardcoding dimensions.
 */
export async function detectLiveBannerContainerSpecs(): Promise<DetectedBannerSpecMap> {
  const { mobileMaxWidth } = detectResponsiveBreakpointsFromStylesheets();
  const desktopVpW = Math.max(window.innerWidth >= 1200 ? window.innerWidth : 1440, mobileMaxWidth + 200);
  const desktopVpH = window.innerWidth >= 1200 && window.innerHeight >= 720 ? window.innerHeight : 900;
  const mobileVpW = Math.min(390, mobileMaxWidth);
  const mobileVpH = 844;

  const [desktopBoxes, mobileBoxes] = await Promise.all([
    measureProbeInIframe(desktopVpW, desktopVpH, 'desktop', `> ${mobileMaxWidth}px`),
    measureProbeInIframe(mobileVpW, mobileVpH, 'mobile', `<= ${mobileMaxWidth}px`),
  ]);

  return {
    banner_1: {
      desktop: desktopBoxes.hero,
      mobile: mobileBoxes.hero,
    },
    banner_2: {
      desktop: desktopBoxes.promo,
      mobile: mobileBoxes.promo,
    },
  };
}
