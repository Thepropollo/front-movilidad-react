import axe from 'axe-core';

// Panel de diagnóstico exclusivo del servidor vite.audit.config.ts.
const panel = document.createElement('aside');
panel.id = 'qa-audit-panel';
panel.setAttribute('aria-label', 'Herramienta de revisión local');
panel.style.cssText = 'position:fixed;bottom:6px;right:6px;z-index:2147483647;background:#fff;color:#111;border:2px solid #111;padding:6px;max-width:90vw;font:12px Arial';
const button = document.createElement('button');
button.textContent = 'Revisar accesibilidad';
button.style.cssText = 'background:#172b4d;color:white;padding:8px;border:0;border-radius:4px';
const result = document.createElement('pre');
result.dataset.testid = 'accessibility-result';
result.style.cssText = 'max-height:180px;max-width:600px;overflow:auto;display:none';
button.onclick = async () => {
  button.disabled = true;
  result.textContent = 'Revisando…';
  try {
    const report = await axe.run({ exclude: [['#qa-audit-panel']] }, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    });
    const pack = (items: typeof report.violations) => items.map(r => ({ id: r.id, impact: r.impact, help: r.help, url: r.helpUrl, nodes: r.nodes.map(n => ({ target: n.target, html: n.html, summary: n.failureSummary })) }));
    const body = document.documentElement;
    const overflow = [...document.querySelectorAll('main *')].filter(e => {
      const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
      return r.width > 0 && s.position !== 'absolute' && (r.right > innerWidth + 2 || r.left < -2);
    }).slice(0,12).map(e => ({ tag:e.tagName, class:e.className, text:e.textContent?.trim().slice(0,70) }));
    result.textContent = JSON.stringify({ url:location.pathname, width:innerWidth, documentWidth:body.scrollWidth, time:new Date().toISOString(), engine:axe.version, passes:report.passes.map(r=>r.id), violations:pack(report.violations), incomplete:pack(report.incomplete), overflow },null,2);
    result.style.display = 'block';
  } catch(error) { result.textContent = String(error); result.style.display = 'block'; }
  finally { button.disabled = false; }
};
const hide = document.createElement('button');
hide.textContent = 'Ocultar diagnóstico';
hide.style.cssText = 'padding:8px;background:white;color:#111;border:1px solid #555;margin-left:4px';
hide.onclick = () => { result.style.display = 'none'; };
panel.append(button,hide,result);document.body.append(panel);
