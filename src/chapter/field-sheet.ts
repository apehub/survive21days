import { leads, sites, type Site } from './mission';

// A local planning diagram, not a live feed. All pins refer to reports, not people.
const pins = {
  house: {x:23, y:41, via:'M109 358 L109 257 L166 257 L166 180'},
  clinic:{x:52, y:24, via:'M109 358 L109 257 L374 257 L374 106'},
  shop:  {x:79, y:49, via:'M109 358 L109 257 L459 257 L459 297 L569 297 L569 216'},
};

function contours() {
  return Array.from({length:19}, (_,i)=>{
    const p=i*8;
    return `<path d="M${-80+p} -15 Q${-120+p} ${100+p} ${12+p} ${80+p} T${250+p} ${-94+p} M${565+p} -10 Q${430+p} 67 ${550+p} 97 T${760+p} 198"/>`;
  }).join('');
}

// Footprints and roads deliberately describe only the pre-disaster street plan.
export function fieldSheet(site: Site, interactive: boolean) {
  return `<div class="c1-sheet">
    <svg aria-hidden="true" viewBox="0 0 720 440" width="720" height="440">
      <defs>
        <pattern id="c1-hatch" patternUnits="userSpaceOnUse" width="5" height="5"><path d="M0 5L5 0" stroke="#657465" opacity=".38"/></pattern>
        <pattern id="c1-grid" patternUnits="userSpaceOnUse" width="45" height="44"><path d="M0 44V0H45" fill="none" stroke="#314939" stroke-width="1.2" opacity=".22"/></pattern>
        <filter id="c1-grain"><feTurbulence type="fractalNoise" baseFrequency=".52" numOctaves="3" stitchTiles="stitch"/></filter>
        <path id="c1-streets" d="M20 257H698 M109 400V256 M166 256V79H363 M374 0V257 M459 258V297H691 M569 298V140 M588 298V335"/>
        <g id="c1-canopy" stroke="#667e68" stroke-width="1.4" fill="#92a28a"><circle r="6"/><circle cx="9" cy="6" r="5"/><circle cx="-2" cy="9" r="4"/></g>
      </defs>
      <rect width="720" height="440" fill="#cccfb7"/>
      <g stroke="#748665" opacity=".49" stroke-width=".85" fill="none">${contours()}</g>
      <path d="M-10 285Q113 267 183 312L162 452H-10Z M561 0H728V158L595 109Z M0 0H110L51 95L0 104Z" fill="#9caf92" opacity=".7"/>
      <g fill="none" stroke="#6b7862" stroke-width="1.4" stroke-dasharray="6 3"><path d="M93 108H243V227H93Z M289 43H459V184H289Z M494 152H642V273H494Z M245 286H409V356H245Z"/></g>
      <path d="M-5 463Q140 388 303 406T549 387T733 355" fill="none" stroke="#7d9d98" stroke-width="48"/>
      <path d="M-5 431Q140 356 303 374T549 355T733 323" fill="none" stroke="#677e6a" stroke-width="8"/>
      <path d="M-5 431Q140 356 303 374T549 355T733 323" fill="none" stroke="#c9c7a4" stroke-width="3" stroke-dasharray="4 3"/>
      <use href="#c1-streets" stroke="#88927d" stroke-width="18" fill="none"/>
      <use href="#c1-streets" stroke="#e9e5cf" stroke-width="15" fill="none"/>
      <use href="#c1-streets" stroke="#989f89" stroke-width="1" stroke-dasharray="8 5" fill="none"/>
      <g fill="url(#c1-hatch)" stroke="#62725f" stroke-width="2.4" stroke-linejoin="round">
        <path d="M119 130H202V154H222V199H119Z M315 60H432V91H445V157H400V130H315Z M514 173H594V191H627V239H514Z M269 295H344V337H269Z"/>
        <path d="M121 155H199V199 M345 61V130 M399 130V91H432 M570 175V239 M270 317H343" stroke-width="1.4"/>
      </g>
      <g fill="#536b57" font-size="15" font-weight="bold"><text x="355" y="324">便利店</text><text x="223" y="242" letter-spacing="7">日照主街</text><text x="448" y="405" transform="rotate(-11 448 405)" letter-spacing="7">盐河</text></g>
      <g>${[[35,118],[48,148],[83,58],[64,65],[62,86],[225,58],[272,31],[486,87],[490,106],[675,146],[686,171],[660,202],[668,216],[643,229],[147,319],[162,336],[211,355],[203,342],[47,320],[30,350],[62,365],[49,380],[429,338]].map(([x,y])=>`<use href="#c1-canopy" x="${x}" y="${y}"/>`).join('')}</g>
      <rect width="720" height="440" fill="url(#c1-grid)"/>
      <rect width="720" height="440" opacity=".105" filter="url(#c1-grain)"/>
      <g stroke-linejoin="round" fill="none"><path d="${pins[site].via}" stroke="#f7edcd" stroke-width="8"/><path d="${pins[site].via}" stroke="#aa4e1b" stroke-width="4" stroke-dasharray="10 6"/></g>
      <g stroke="#224d44" stroke-width="3" fill="#e3e1c6"><path d="M109 340L126 370H92Z"/><circle cx="588" cy="334" r="17"/><path d="M581 325V343 M595 325V343 M581 334H595"/></g>
      <g fill="#193d35" font-size="17" font-weight="bold" paint-order="stroke" stroke="#d7dac4" stroke-width="4"><text x="137" y="367">空投点</text><text x="612" y="325">待命机</text></g>
      <g fill="#35483f" text-anchor="middle" transform="translate(44 40)"><text font-family="monospace" font-size="16" font-weight="bold">N</text><path d="M0 6L8 32L0 26L-8 32Z"/></g>
    </svg>
    ${sites.map(id=>{
      const label=`<b>${leads[id].code}</b><span>${leads[id].name}</span>`;
      const base=`class="c1-pin ${site === id ? 'is-current' : ''}" style="left:${pins[id].x}%;top:${pins[id].y}%"`;
      return interactive ? `<button ${base} data-site="${id}" aria-pressed="${site === id}">${label}</button>` : `<span ${base}>${label}</span>`;
    }).join('')}
  </div>`;
}
