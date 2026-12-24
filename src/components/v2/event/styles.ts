/** Styles of the event landing sections; they build on V2_CSS. */
export const EVENT_CSS = `
/* hero */
.ev-hero{padding-top:64px}
.ev-hero-grid{display:grid;gap:2.25rem;padding-block:2.25rem 4rem}
.ev-hero-title{font-family:var(--display);font-weight:900;color:var(--paper-hi);margin:0;font-size:clamp(2.7rem,6vw,5.6rem);line-height:1.25;text-wrap:balance}
.v2:lang(en) .ev-hero-title{line-height:1.05}
.ev-hero .v2-arch{max-height:52svh;max-width:340px}
@media(min-width:1024px){
  .ev-hero{padding-top:76px}
  .ev-hero-grid{grid-template-columns:1.25fr 1fr;align-items:center;gap:5rem;min-height:min(calc(100svh - 76px),820px);padding-block:3rem}
  .ev-hero .v2-arch{max-height:min(70vh,640px);max-width:420px}
}
.ev-facts{display:grid;gap:.9rem;margin:2rem 0 0!important}
.ev-facts li{display:flex;align-items:center;gap:.75rem;font-weight:700;font-size:1.05rem;color:var(--paper-hi)}
.ev-facts svg{color:var(--gold);flex-shrink:0}

/* shared heading */
.ev-h{font-family:var(--display);font-weight:900;margin:0;color:var(--ink);font-size:clamp(2.1rem,4.4vw,3.9rem);line-height:1.3;text-wrap:balance}
.v2:lang(en) .ev-h{line-height:1.1}
.v2-night .ev-h{color:var(--paper-hi)}
.v2-night .v2-lead{color:rgba(251,245,230,.8)}
.ev-sec{padding-block:clamp(4rem,8vw,7rem)}

/* package: one row per group, the photo follows the active row */
.ev-pack{display:grid;gap:2rem;margin-top:2.5rem}
.ev-pack-photo{position:relative;aspect-ratio:16/10}
.ev-pack-photo>div{position:absolute;inset:0;opacity:0;transition:opacity .6s}
.ev-pack-photo>div.is-on{opacity:1}
.ev-pack-rows{border-top:1.5px solid rgba(140,106,28,.35)}
.ev-pack-row{display:grid;gap:.75rem;padding:1.35rem 0;border-bottom:1.5px solid rgba(140,106,28,.35)}
.ev-pack-row h3{font-family:var(--display);font-weight:900;font-size:1.65rem;line-height:1.3;margin:0;transition:color .3s}
.ev-pack-row ul{display:flex;flex-wrap:wrap;gap:.5rem}
@media(min-width:640px){.ev-pack-row{grid-template-columns:11.5rem 1fr;align-items:center;gap:1.5rem}}
@media(min-width:1024px){
  .ev-pack{grid-template-columns:1.25fr 1fr;gap:4rem;align-items:stretch}
  .ev-pack-photo{order:2;aspect-ratio:auto;min-height:420px}
  .ev-pack-row.is-on h3{color:var(--ember)}
}

/* split */
.ev-split{display:grid;gap:2rem;align-items:center}
.ev-split-media{aspect-ratio:4/3}
@media(min-width:1024px){.ev-split{grid-template-columns:1fr 1.25fr;gap:5rem}.ev-split.is-flip{grid-template-columns:1.25fr 1fr}.ev-split.is-flip .ev-split-media{order:-1}}

/* mosaic */
.ev-mosaic-head{display:grid;gap:1rem}
@media(min-width:1024px){.ev-mosaic-head{grid-template-columns:1.25fr 1fr;align-items:end;gap:4rem}}
.ev-mosaic{display:grid;gap:1rem;grid-template-columns:1fr 1fr;margin-top:2.5rem}
.ev-mosaic>:first-child{grid-column:1/-1;aspect-ratio:16/10}
.ev-mosaic>:not(:first-child){aspect-ratio:4/3}
.ev-mosaic>:nth-child(2):last-child{grid-column:1/-1;aspect-ratio:16/10}
@media(min-width:1024px){
  .ev-mosaic{grid-template-columns:2fr 1fr;grid-template-rows:1fr 1fr;height:min(72vh,640px);gap:1.25rem}
  .ev-mosaic>*,.ev-mosaic>:nth-child(2):last-child{aspect-ratio:auto!important;grid-column:auto!important}
  .ev-mosaic>:first-child,.ev-mosaic>:nth-child(2):last-child{grid-row:1/-1}
  .ev-mosaic>:only-child{grid-column:1/-1!important}
}

/* wide */
.ev-wide{position:relative;margin-top:2.5rem;aspect-ratio:4/3}
@media(min-width:768px){.ev-wide{aspect-ratio:21/9}}

/* night */
.ev-night{display:grid;gap:3rem;align-items:center}
.ev-night .v2-arch{max-width:340px}
@media(min-width:1024px){.ev-night{grid-template-columns:1fr 1.25fr;gap:5rem}.ev-night .v2-arch{max-width:400px}.ev-night>:first-child{order:2}}

/* program */
.ev-prog{display:grid;margin-top:2.5rem!important;border-top:3px solid var(--ember)}
.ev-prog li{padding:1.4rem 0;border-bottom:1.5px solid rgba(140,106,28,.3)}
.ev-prog h3{font-family:var(--display);font-weight:900;font-size:1.5rem;line-height:1.35;margin:0}
.ev-prog p{margin:.35rem 0 0;color:var(--ink-soft);line-height:1.7}
@media(min-width:1024px){.ev-prog{grid-auto-flow:column;grid-auto-columns:1fr;gap:1.75rem}.ev-prog li{border:0}}

/* registration */
.ev-book .ev-h{margin-bottom:2rem}
.ev-form h3{margin-top:2rem}
.ev-types+.v2-small,.ev-review+.v2-small{margin-top:1.25rem}
.ev-book{scroll-margin-top:72px}
.ev-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:.75rem}
.ev-steps li{display:flex;align-items:center;gap:.6rem;padding-top:.8rem;border-top:3px solid rgba(140,106,28,.25);font-weight:700;font-size:.95rem;color:var(--ink-soft)}
.ev-steps li.is-on,.ev-steps li.is-done{border-color:var(--ember);color:var(--ink)}
.ev-step-n{display:grid;place-items:center;width:28px;height:28px;border-radius:99px;flex-shrink:0;border:1.5px solid rgba(140,106,28,.4);font-size:.9rem}
.is-on .ev-step-n{background:var(--ember);border-color:var(--ember);color:var(--paper-hi)}
.is-done .ev-step-n{border-color:var(--ember);color:var(--ember)}
@media(max-width:639px){.ev-steps li{flex-direction:column;align-items:flex-start;font-size:.85rem;gap:.35rem}}
.ev-error{margin:1.25rem 0 0;padding:.8rem 1rem;border-radius:14px;border:1.5px solid rgba(181,56,42,.4);background:rgba(181,56,42,.08);color:#9a2e22;font-weight:700}
.ev-types{display:grid;gap:.9rem;margin-top:1.5rem}
@media(min-width:640px){.ev-types{grid-template-columns:repeat(auto-fit,minmax(9rem,1fr))}}
.ev-type{position:relative;display:flex;flex-direction:column;gap:.2rem;padding:1.3rem 1.25rem;border-radius:18px;border:1.5px solid rgba(140,106,28,.35);background:rgba(244,234,210,.5);cursor:pointer;transition:border-color .2s,background .2s}
.ev-type:hover{border-color:var(--ember)}
.ev-type.is-on{border-color:var(--ember);background:#fff;box-shadow:inset 0 0 0 1.5px var(--ember)}
.ev-type input{position:absolute;opacity:0;inset:0;width:100%;height:100%;cursor:pointer}
.ev-type:focus-within{outline:3px solid rgba(181,56,42,.35);outline-offset:2px}
.ev-type-name{font-family:var(--display);font-weight:900;font-size:1.6rem;line-height:1.35}
.ev-review{margin:1.5rem 0 0;border-top:1.5px solid rgba(140,106,28,.3)}
.ev-review>div{display:flex;align-items:center;justify-content:space-between;gap:1.5rem;padding:1rem 0;border-bottom:1.5px solid rgba(140,106,28,.3)}
.ev-review dt{color:var(--ink-soft);font-weight:600}.ev-review dt small{display:block;font-size:.85rem}
.ev-review dd{margin:0;font-weight:700;text-align:end}
.ev-review .ev-price dd{font-family:var(--display);font-weight:900;font-size:clamp(2rem,5vw,2.8rem);line-height:1.3;color:var(--ember);white-space:nowrap}
.ev-actions{display:flex;flex-wrap:wrap;gap:.75rem;margin-top:2rem}
@media(max-width:639px){.ev-actions>*{width:100%}}

/* phone booking bar */
.ev-bar{position:fixed;inset-inline:0;bottom:0;z-index:40;padding:.75rem 1.25rem calc(.75rem + env(safe-area-inset-bottom));background:rgba(244,234,210,.97);border-top:1px solid rgba(140,106,28,.3);transition:transform .35s}
.ev-bar.is-off{transform:translateY(110%);visibility:hidden}
@media(min-width:1024px){.ev-bar{display:none}}
@media(max-width:1023px){.ev-foot{padding-bottom:6rem}}
`;
