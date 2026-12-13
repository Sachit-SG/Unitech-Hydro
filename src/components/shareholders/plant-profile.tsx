/**
 * Schematic long-section of Upper Phawa Khola, the company's operating plant.
 * Figures come from `src/lib/project-technical-data.ts` (intake ~1,185 masl,
 * powerhouse ~915 masl, headrace 4,357 m, penstock 461 m). Not to scale.
 */
const facts = [
  ["Capacity", "5.8 MW"],
  ["Gross head", "270 m"],
  ["Design discharge", "2.6 m³/s"],
  ["Grid connection", "Amarpur substation"],
] as const;

export function PlantProfile() {
  return (
    <figure aria-labelledby="plant-profile-title" className="rounded-[4px] border border-cloud bg-white p-6 md:p-8">
      <p id="plant-profile-title" className="font-heading text-xl font-bold text-brand-blue">Upper Phawa Khola</p>
      <p className="mt-1 text-sm text-steel">Unitech&rsquo;s operating run-of-river plant, Taplejung</p>

      <svg viewBox="0 0 400 330" role="img" aria-labelledby="plant-svg-title plant-svg-desc" className="-mx-6 mt-6 block h-auto w-[calc(100%+3rem)] md:mx-0 md:w-full">
        <title id="plant-svg-title">Long-section of the Upper Phawa Khola plant</title>
        <desc id="plant-svg-desc">
          Water leaves Phawa Khola at the intake, about 1,185 metres above sea level, runs 4.4 kilometres through the headrace pipe to the surge tank, then drops through the penstock to the powerhouse at about 915 metres and returns to the river.
        </desc>

        <defs>
          <linearGradient id="plant-ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--color-glacier-mist)" />
            <stop offset="1" stopColor="#fff" />
          </linearGradient>
        </defs>

        {/* distant ridge */}
        <path d="M0 44 L38 22 L62 32 L104 8 L140 26 L176 14 L214 30 L250 12 L292 34 L330 24 L372 46 L400 40" fill="none" stroke="var(--color-cloud)" strokeWidth="1.25" strokeLinejoin="round" />

        {/* ground */}
        <path d="M0 80 L18 80 L24 62 C70 52 120 40 170 46 S250 38 290 58 L304 76 L346 262 Q352 276 364 282 L382 288 L400 290 L400 330 L0 330 Z" fill="url(#plant-ground)" />
        <path d="M0 80 L18 80 L24 62 C70 52 120 40 170 46 S250 38 290 58 L304 76 L346 262 Q352 276 364 282 L382 288 L400 290" fill="none" stroke="var(--color-steel)" strokeOpacity="0.45" strokeWidth="1" />

        {/* elevation guides */}
        <g stroke="var(--color-steel)" strokeOpacity="0.35" strokeDasharray="3 4" strokeWidth="1">
          <line x1="0" y1="72" x2="400" y2="72" />
          <line x1="0" y1="282" x2="400" y2="282" />
        </g>

        {/* river at intake and at tailrace */}
        <g stroke="var(--color-current-blue)" strokeWidth="1.5" fill="none" strokeLinecap="round">
          <path d="M0 84 q5 -3 10 0 t10 0" />
          <path d="M374 294 q5 -3 10 0 t10 0 t10 0" />
        </g>

        {/* water path: intake → desander → headrace → surge tank → penstock → powerhouse → tailrace */}
        <g fill="none" stroke="var(--color-brand-teal)" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 74 L52 74" strokeWidth="3" />
          <path d="M74 75 L298 84" strokeWidth="3" />
          <path d="M300 86 L350 276" strokeWidth="4" />
          <path d="M372 286 L382 292" strokeWidth="3" />
        </g>

        {/* structures */}
        <g fill="#fff" stroke="var(--color-brand-blue)" strokeWidth="1.5">
          <rect x="18" y="66" width="8" height="14" />
          <rect x="52" y="69" width="22" height="10" />
          <rect x="294" y="50" width="10" height="36" />
          <path d="M346 290 V270 L360 262 L374 270 V290 Z" />
        </g>

        {/* power out to the grid */}
        <path d="M374 268 L398 246" stroke="var(--color-brand-amber)" strokeWidth="2" strokeDasharray="4 3" fill="none" />

        {/* labels */}
        <g fill="var(--color-brand-slate)" fontSize="14">
          <text x="4" y="46">Intake</text>
          <text x="140" y="100" textAnchor="middle">Headrace pipe · 4.4 km</text>
          <text x="299" y="42" textAnchor="middle">Surge tank</text>
          <text x="308" y="168" textAnchor="end">Penstock</text>
          <text x="308" y="187" textAnchor="end">461 m</text>
          <text x="398" y="312" textAnchor="end">Powerhouse</text>
        </g>
        <g fill="var(--color-steel)" fontSize="13">
          <text x="398" y="66" textAnchor="end">1,185 m</text>
          <text x="4" y="276">915 m</text>
        </g>
      </svg>

      <figcaption className="mt-5 text-sm leading-relaxed text-brand-slate">
        Water taken from Phawa Khola runs 4.4 km by pipe, then drops 270 m to the turbines before returning to the river.
      </figcaption>

      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-cloud pt-5">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-steel">{label}</dt>
            <dd className="mt-1 font-heading text-lg font-semibold text-brand-blue">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-xs text-steel">Schematic, not to scale.</p>
    </figure>
  );
}
