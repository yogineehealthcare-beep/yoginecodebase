export interface DetectedProductCardBox {
  width: number;
  height: number;
  aspectRatio: number;
  recommendedWidth: number;
  recommendedHeight: number;
  viewportWidth: number;
  selector: string;
}

export interface DetectedProductCardMetrics {
  desktop: DetectedProductCardBox | null;
  mobile: DetectedProductCardBox | null;
  measuredAt: string;
}

function formatRatioLabel(width: number, height: number): string {
  if (!width || !height) return '—';
  return `${(width / height).toFixed(2)}:1`;
}

export function formatAspectRatio(width?: number | null, height?: number | null): string {
  if (!width || !height || width <= 0 || height <= 0) return '—';
  return formatRatioLabel(width, height);
}

function computeRecommendedDimensions(
  rectWidth: number,
  rectHeight: number,
  target: 'desktop' | 'mobile',
): { recommendedWidth: number; recommendedHeight: number } {
  const ratio = rectWidth / rectHeight;
  const baseWidth = target === 'desktop' ? (ratio >= 1 ? 1200 : 1000) : 900;
  return {
    recommendedWidth: baseWidth,
    recommendedHeight: Math.max(100, Math.round(baseWidth / ratio)),
  };
}

function measureCardInIframe(
  viewportWidth: number,
  viewportHeight: number,
  target: 'desktop' | 'mobile',
): Promise<DetectedProductCardBox | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '-9999px';
    iframe.style.width = `${viewportWidth}px`;
    iframe.style.height = `${viewportHeight}px`;
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    iframe.style.pointerEvents = 'none';

    let settled = false;
    const finish = (val: DetectedProductCardBox | null) => {
      if (settled) return;
      settled = true;
      window.setTimeout(() => {
        iframe.remove();
      }, 0);
      resolve(val);
    };

    const timeout = window.setTimeout(() => finish(null), 1500);

    iframe.onload = () => {
      try {
        const doc = iframe.contentDocument;
        if (!doc) {
          window.clearTimeout(timeout);
          finish(null);
          return;
        }

        const headNodes = document.querySelectorAll('link[rel="stylesheet"], style');
        const linkPromises: Promise<void>[] = [];
        headNodes.forEach((node) => {
          const clone = doc.importNode(node, true);
          if (clone instanceof HTMLLinkElement) {
            linkPromises.push(
              new Promise<void>((res) => {
                clone.addEventListener('load', () => res(), { once: true });
                clone.addEventListener('error', () => res(), { once: true });
                window.setTimeout(res, 600);
              }),
            );
          }
          doc.head.appendChild(clone);
        });

        // Build exact storefront homepage product card markup so media queries apply identically
        const wrapper = doc.createElement('div');
        wrapper.innerHTML = `
          <main>
            <section class="section homepage-featured" id="collection">
              <div class="container">
                <div class="homepage-featured-panel">
                  <div class="product-grid homepage-product-grid">
                    <article class="product-card">
                      <a href="#preview" class="product-image">
                        <span class="product-ribbon">Best Seller</span>
                        <div class="product-image-stage"></div>
                      </a>
                      <div class="product-caption">
                        <h3>Yoginee Bhringa Hair Oil (100 ml)</h3>
                      </div>
                    </article>
                  </div>
                </div>
              </div>
            </section>
          </main>
        `;
        doc.body.appendChild(wrapper);

        void Promise.all(linkPromises).then(() => {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              try {
                const frameEl = doc.querySelector('.product-image') as HTMLElement | null;
                const rect = frameEl?.getBoundingClientRect();
                if (!rect || rect.width <= 0 || rect.height <= 0) {
                  window.clearTimeout(timeout);
                  finish(null);
                  return;
                }
                const { recommendedWidth, recommendedHeight } = computeRecommendedDimensions(
                  rect.width,
                  rect.height,
                  target,
                );
                window.clearTimeout(timeout);
                finish({
                  width: Number(rect.width.toFixed(2)),
                  height: Number(rect.height.toFixed(2)),
                  aspectRatio: Number((rect.width / rect.height).toFixed(4)),
                  recommendedWidth,
                  recommendedHeight,
                  viewportWidth,
                  selector:
                    target === 'desktop'
                      ? '#collection .homepage-product-grid > .product-card .product-image'
                      : '@media (max-width: 700px) #collection .homepage-product-grid > .product-card .product-image',
                });
              } catch {
                window.clearTimeout(timeout);
                finish(null);
              }
            });
          });
        });
      } catch {
        window.clearTimeout(timeout);
        finish(null);
      }
    };

    document.body.appendChild(iframe);
  });
}

export async function detectProductCardContainers(): Promise<DetectedProductCardMetrics> {
  const [desktop, mobile] = await Promise.all([
    measureCardInIframe(1366, 768, 'desktop'),
    measureCardInIframe(390, 844, 'mobile'),
  ]);

  return {
    desktop,
    mobile,
    measuredAt: new Date().toISOString(),
  };
}
