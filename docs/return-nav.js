(() => {
  'use strict';
  const id = 'page-return-navigation';
  if (document.getElementById(id)) return;
  const host = document.createElement('div');
  host.id = id;
  // Isolate the control from each application's button styles and event delegation.
  const shadow = host.attachShadow({mode: 'open'});
  shadow.innerHTML = `<style>
    :host {position:fixed!important;inset:auto max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) auto!important;z-index:20;pointer-events:none}
    button {box-sizing:border-box;min-height:44px;min-width:48px;padding:0 9px;
      color:var(--return-ink);background:var(--return-bg);border:1px solid currentColor;
      border-radius:12px;font:650 12px/1.2 system-ui,sans-serif;
      text-shadow:0 0 2px var(--return-halo);pointer-events:auto;cursor:pointer}
    button:focus-visible {outline:3px solid currentColor;outline-offset:2px}
    button[hidden] {display:none}
  </style><button type="button" hidden></button>`;
  document.body.append(host);
  const button = shadow.querySelector('button');
  const root = document.scrollingElement;
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const activeLayer = 'dialog[open],[aria-modal="true"],.modal-overlay,.modal-backdrop,.modal-layer,.drawer-wrap,#exam-submit:not(:disabled),#timerFace,#flashcard,.cardface,.quiz-card,.review-card,[data-act="mode"].active';
  const controls = 'button,a[href],input,textarea,select,summary,[role="button"],[contenteditable="true"]';
  let region = root, frame = 0;
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function update() {
    frame = 0;
    if (!region.isConnected || !visible(region)) region = root;
    const target = document.getElementById('dailyOpsTitle');
    const steps = target && visible(target);
    const editing = document.activeElement?.matches('input:not([type=button]):not([type=checkbox]),textarea,select,[contenteditable="true"]');
    if (editing || Array.from(document.querySelectorAll(activeLayer)).some(visible)
        || (!steps && region.scrollTop < 8 && root.scrollTop < 8)
        || (steps && target.getBoundingClientRect().top >= 0 && target.getBoundingClientRect().bottom < innerHeight)) {
      button.hidden = true;
      return;
    }
    const label = steps ? '↑ 手順へ' : '↑ TOP';
    if (button.textContent !== label) {
      button.textContent = label;
      button.setAttribute('aria-label', steps ? '今日の運用手順へ戻る' : '現在の画面の先頭へ戻る');
    }
    button.hidden = false;
    const theme = getComputedStyle(document.body);
    const rgb = theme.color.match(/[\d.]+/g)?.map(Number) || [0,0,0];
    const lightInk = rgb[0]*.21 + rgb[1]*.72 + rgb[2]*.07 > 145;
    host.style.setProperty('--return-ink',theme.color);
    host.style.setProperty('--return-halo',lightInk ? '#101820' : '#fff');
    host.style.setProperty('--return-bg',lightInk ? 'rgba(12,20,28,.65)' : 'rgba(255,255,255,.65)');
    // Probe the full hit area, including fixed footers and underlying actions.
    host.style.transform = 'none';
    const base = button.getBoundingClientRect();
    let bottom = base.bottom;
    for (let attempt = 0; attempt < 20; attempt++) {
      let limit = bottom;
      for (const x of [base.left+1,(base.left+base.right)/2,base.right-1]) {
        for (const y of [bottom-1,bottom-base.height/2,bottom-base.height+1]) {
          const hit = document.elementsFromPoint(x,y).find(el => el !== host);
          let obstacle = hit?.closest(controls);
          for (let el=hit; el && el!==document.body; el=el.parentElement) {
            const pos = getComputedStyle(el).position;
            if ((pos==='fixed'||pos==='sticky') && el.getBoundingClientRect().height < innerHeight*.65) obstacle=el;
          }
          if (obstacle) limit=Math.min(limit,obstacle.getBoundingClientRect().top-6);
        }
      }
      if (limit===bottom) break;
      bottom=limit;
      if (bottom < base.height+6) {button.hidden=true;return}
    }
    host.style.transform='translateY('+Math.round(bottom-base.bottom)+'px)';
  }
  document.addEventListener('scroll', event => {
    if (event.target===document) region=root;
    else if (event.target instanceof Element && event.target.scrollHeight>event.target.clientHeight) region=event.target;
    schedule();
  }, {capture:true,passive:true});
  button.addEventListener('click', event => {
    event.stopPropagation();
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    const target=document.getElementById('dailyOpsTitle');
    if (target && visible(target)) target.scrollIntoView({behavior,block:'start'});
    else (region.scrollTop ? region : root).scrollTo({top:0,behavior});
  });
  new MutationObserver(records => {
    if (records.some(record=>record.target!==host)) schedule();
  }).observe(document.documentElement,{subtree:true,childList:true,attributes:true,
    attributeFilter:['disabled','open','hidden','class','style','data-theme','aria-hidden']});
  for (const type of ['resize','pageshow','focusin','focusout','toggle']) window.addEventListener(type,schedule,true);
  window.visualViewport?.addEventListener('resize',schedule);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',schedule);
  schedule();
})();
