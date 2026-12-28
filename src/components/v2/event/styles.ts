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

/* ads with booking beside them */
.ev-posters,.ev-party{position:relative;overflow:hidden;isolation:isolate;background:linear-gradient(#050818,#0b1138 55%,#16206a 130%);color:#fff}
.ev-posters{padding-block:88px 3rem}
.ev-balloons{position:absolute;inset:0;z-index:-1;overflow:hidden;pointer-events:none}
.ev-balloons svg{position:absolute;margin-inline-start:-1rem;opacity:.85;animation:ev-float 9s ease-in-out infinite}
@keyframes ev-float{50%{transform:translateY(-16px) rotate(2deg)}}
@media(max-width:767px){.ev-balloons svg{opacity:.35}}
@media(prefers-reduced-motion:reduce){.ev-balloons svg{animation:none}}

/* home page: the event first, in the ad's colours */
.ev-party{padding-block:80px 2.5rem}
.ev-party-grid{display:grid;gap:1.5rem;justify-items:center}
.v2 .ev-party-poster{display:block;width:min(100%,calc((100svh - 190px)*.5625));cursor:pointer}
.ev-party-text{width:100%}
.ev-party-title{font-family:var(--sans);font-weight:900;color:#fff;margin:0;font-size:clamp(2.2rem,5.4vw,4.8rem);line-height:1.25}
.ev-party-title span{display:block;font-size:2.1em;line-height:1;background:linear-gradient(#dbe6ff,#4d80f5);-webkit-background-clip:text;background-clip:text;color:transparent;font-variant-numeric:lining-nums}
.ev-party-sub{margin:1.25rem 0 0;font-size:1.2rem;line-height:1.7;color:#dbe5ff;max-width:32rem}
.ev-party .ev-facts{margin-top:1.25rem!important;gap:.7rem}
.ev-party .ev-facts li{color:#fff}
.ev-party .ev-facts svg{color:#8fb0ff}
.ev-party-cta{margin-top:1.75rem;height:3.75rem;padding-inline:2.5rem;font-size:1.15rem;background:#3f74f0;color:#fff;box-shadow:0 14px 34px rgba(63,116,240,.4)}
.ev-party-cta:hover{background:#2f5fd8}
@media(max-width:767px){
  /* the ad already says all of it: the button comes right under it */
  .ev-party-title,.ev-party-sub{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .ev-party-text{display:flex;flex-direction:column}
  .ev-party-cta{order:-1;margin:0;width:100%}
}
@media(min-width:768px){
  .ev-party{padding-block:116px 4rem}
  .ev-party-grid{grid-template-columns:auto 1fr;align-items:center;gap:clamp(2rem,6vw,6rem)}
  .v2 .ev-party-poster{width:min(38vw,calc((100svh - 170px)*.5625),430px)}
}
.ev-posters-grid{display:grid;gap:2.25rem}
.ev-posters-row{display:flex;gap:.9rem;overflow-x:auto;scroll-snap-type:x mandatory;margin-inline:-1.25rem;padding-inline:1.25rem;scroll-padding-inline:1.25rem;scrollbar-width:none}
.ev-posters-row::-webkit-scrollbar{display:none}
.ev-poster{flex:0 0 auto;width:min(80vw,calc((100svh - 190px)*.5625));scroll-snap-align:start;padding:0;border:0;background:none;border-radius:18px;overflow:hidden;cursor:zoom-in;box-shadow:0 0 0 1px rgba(150,180,255,.22)}
.ev-poster img{display:block;width:100%;height:auto}
.ev-poster:focus-visible{outline:3px solid #6f9bff;outline-offset:3px}
.ev-posters-row.is-one{justify-content:center}
.ev-posters .ev-hero-title{font-size:clamp(2.2rem,3.6vw,3.1rem)}
.ev-posters .ev-facts{margin-top:.9rem!important;gap:.6rem}
.ev-posters .ev-facts svg{color:#8fb0ff}
/* phones open on the ad itself; wider screens put the title above both columns */
@media(max-width:767px){.ev-posters-head{order:1}.ev-posters-grid>.ev-book{order:2}}
@media(min-width:768px){
  .ev-posters{padding-top:104px}
  .ev-posters-grid{gap:1.5rem}
  .ev-posters-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5rem 2rem}
  .ev-posters .ev-facts{display:flex;flex-wrap:wrap;gap:.5rem 2rem;margin:0!important}
  .ev-posters-row{gap:1.5rem;margin:0;padding:0;overflow:visible}
  .ev-poster{flex:1 1 0;width:auto;min-width:0}
  /* one ad: it stands beside the title and the form */
  .ev-posters-grid.is-single{grid-template-columns:min(26rem,38%) minmax(0,1fr);grid-template-rows:auto 1fr;gap:1.5rem 2.5rem}
  .is-single .ev-posters-row{grid-row:1/3;grid-column:1;align-self:start}
  .is-single .ev-posters-head{display:block;grid-column:2}
  .is-single .ev-posters-head .ev-facts{margin-top:.6rem!important}
  .is-single>.ev-book{grid-column:2}
}
@media(min-width:1200px){
  /* ads and form share one top and one bottom edge */
  .ev-posters-grid:not(.is-single){grid-template-columns:1.62fr 1fr}
  .ev-posters-grid:not(.is-single) .ev-posters-head{grid-column:1/-1}
  .ev-posters-row{align-items:flex-start}
  .ev-posters-grid>.ev-book,.ev-posters .ev-book>div{display:grid}
  .ev-posters .ev-card{display:grid}
  .ev-posters .ev-card>div:not(.v2-band){display:flex;flex-direction:column;padding:2rem}
  .ev-posters .ev-steps li{flex-direction:column;align-items:flex-start;gap:.4rem;font-size:.9rem}
  .is-single .ev-types{grid-template-columns:1fr 1fr}
  .is-single .ev-form h3{margin-top:1.4rem}
  .is-single .ev-form .ev-review{margin-top:.8rem}
  .is-single .ev-form .ev-review>div{padding-block:.5rem}
  .is-single .ev-form .ev-review .ev-price dd{font-size:2rem}
  .ev-posters .ev-form{flex:1;display:flex;flex-direction:column}
  .ev-posters .ev-form .ev-actions{margin-top:auto;padding-top:1.5rem}
  .ev-posters .ev-form .ev-actions>:first-child{flex:1}
  /* the issued ticket needs the full width, and by then the ads have done their job */
  .ev-posters-grid.ev-posters-grid:has(.ev-ticket){display:block;max-width:64rem}
  .ev-posters-grid:has(.ev-ticket) .ev-book{display:block;margin-top:1.5rem}
}
/* the booking card, bar, header and footer take the ads' colours */
.ev-posters .ev-book:not(:has(.ev-ticket)),.ev-blue .ev-bar{--ink:#0b1236;--ink-soft:#4b557c;--ember:#2f5fd8;--paper-hi:#fff;--line:rgba(47,95,216,.26);color:var(--ink)}
.ev-posters .ev-book :is(.v2-title-sm,.v2-body,.v2-btn-ghost){color:var(--ink)}
.ev-posters .ev-book .v2-small{color:var(--ink-soft)}
.ev-posters .ev-card .v2-btn-ghost{background:#fff;border-color:var(--line)}
.ev-posters .ev-card{background:#fff;border:0;box-shadow:none;border-radius:18px}
.ev-posters .ev-card .v2-band{display:none}
.ev-posters .ev-form :is(input,select,textarea){background-color:#f3f6ff;border-color:var(--line);color:var(--ink)}
.ev-posters .ev-form :is(input,select,textarea):focus{background-color:#fff;border-color:var(--ember)}
.ev-posters .ev-form label,.ev-posters .ev-form label>span:last-child{color:var(--ink)}
.ev-posters .ev-form label svg{color:var(--ember)}
.ev-posters :is(.ev-steps li:not(.is-on,.is-done),.ev-step-n,.ev-type,.ev-review,.ev-review>div){border-color:var(--line)}
.ev-posters :is(.ev-steps .is-on .ev-step-n,.ev-steps .is-done .ev-step-n,.ev-type.is-on){border-color:var(--ember)}
.ev-posters .ev-type{background:#f3f6ff}.ev-posters .ev-type.is-on{background:#fff}
:is(.ev-posters .ev-book,.ev-blue .ev-bar) .v2-btn-ember{box-shadow:0 10px 24px rgba(47,95,216,.28)}
:is(.ev-posters .ev-book,.ev-blue .ev-bar) .v2-btn-ember:hover{background:#244cb4}
.ev-blue{background:#050818}
.ev-blue :is(.ev-hero-title,.v2-title-sm,.ev-type-name),.ev-blue .ev-review .ev-price dd{font-family:var(--sans)}
.ev-blue .v2-nav,.ev-blue .ev-bar{background:rgba(7,11,34,.97);border-color:rgba(150,180,255,.18);box-shadow:none}
.ev-blue .v2-nav img{filter:invert(1)}
.ev-blue .v2-nav .v2-btn-ghost{color:#fff;background:none;border-color:rgba(150,180,255,.4)}
.ev-blue .v2-nav .v2-btn-ink{color:#0b1236;background:#fff}
.ev-blue .ev-foot{background:#050818;border-color:rgba(150,180,255,.18)}
.ev-blue .ev-foot :is(div,a){color:#dbe5ff}
.ev-posters-grid:has(.ev-ticket) .ev-posters-row{display:none}
.ev-lightbox{border:0;padding:0;background:none;max-width:none;max-height:none;margin:auto;overflow:visible}
.ev-lightbox::backdrop{background:rgba(3,5,16,.9)}
.ev-lightbox img{display:block;max-width:94vw;max-height:94svh;border-radius:14px}
.ev-lightbox-x{position:absolute;top:.6rem;inset-inline-end:.6rem;display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:99px;background:#fff;color:#070b22;cursor:pointer}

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
.ev-sum+.v2-small,.ev-review+.v2-small{margin-top:1.25rem}
.ev-book{scroll-margin-top:72px}
.ev-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:.75rem}
.ev-steps li{display:flex;align-items:center;gap:.6rem;padding-top:.8rem;border-top:3px solid rgba(140,106,28,.25);font-weight:700;font-size:.95rem;color:var(--ink-soft)}
.ev-steps li.is-on,.ev-steps li.is-done{border-color:var(--ember);color:var(--ink)}
.ev-step-n{display:grid;place-items:center;width:28px;height:28px;border-radius:99px;flex-shrink:0;border:1.5px solid rgba(140,106,28,.4);font-size:.9rem}
.is-on .ev-step-n{background:var(--ember);border-color:var(--ember);color:var(--paper-hi)}
.is-done .ev-step-n{border-color:var(--ember);color:var(--ember)}
@media(max-width:639px){.ev-steps li{flex-direction:column;align-items:flex-start;font-size:.85rem;gap:.35rem}}
.ev-error{margin:1.25rem 0 0;padding:.8rem 1rem;border-radius:14px;border:1.5px solid rgba(181,56,42,.4);background:rgba(181,56,42,.08);color:#9a2e22;font-weight:700}
.ev-types{display:grid;gap:.7rem;margin:1.5rem 0 0!important}
.ev-type{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.8rem 1.1rem;border-radius:16px;border:1.5px solid rgba(140,106,28,.35);background:rgba(244,234,210,.5);transition:border-color .2s,background .2s}
.ev-type.is-on{border-color:var(--ember);background:#fff;box-shadow:inset 0 0 0 1px var(--ember)}
.ev-type-name{display:block;font-family:var(--display);font-weight:900;font-size:1.35rem;line-height:1.35}
.ev-count{display:flex;align-items:center;gap:.35rem;flex-shrink:0}
.ev-count button{display:grid;place-items:center;width:44px;height:44px;border-radius:99px;background:var(--ember);color:#fff;touch-action:manipulation;transition:opacity .2s,transform .15s}
.ev-count button:active{transform:scale(.92)}
.ev-count button:disabled{opacity:.3}
.ev-count button:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
.ev-count output{min-width:2.4rem;text-align:center;font-weight:900;font-size:1.35rem;font-variant-numeric:tabular-nums}
.ev-sum{margin:1rem 0 0!important;font-weight:700;font-size:1.05rem}
.ev-received{text-align:center}
.ev-received-ic{display:grid;place-items:center;width:72px;height:72px;margin:0 auto 1.25rem;border-radius:99px;background:var(--ember);color:#fff}
.ev-received .v2-body{text-wrap:balance;margin:.5rem 0 0;font-size:1.15rem;font-weight:700}
.ev-received .ev-actions{justify-content:center}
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
