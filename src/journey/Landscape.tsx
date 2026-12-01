import { useId } from 'react'

export type TrailStop = { n: number; complete: boolean; begun: boolean; pct: number; today: boolean }
type Pt = [number, number]
const wide: Pt[] = [
  [79, 367],
  [187, 346],
  [253, 289],
  [402, 317],
  [473, 255],
  [357, 224],
  [461, 166],
  [612, 180],
  [673, 100],
]
const tall: Pt[] = [
  [67, 536],
  [206, 506],
  [302, 444],
  [152, 413],
  [83, 335],
  [215, 307],
  [288, 234],
  [172, 204],
  [239, 116],
]
function curve(a: Pt, b: Pt, i: number) {
  const bend = (i % 2 === 0 ? -1 : 1) * 20
  return `M ${a} C ${a[0] + (b[0] - a[0]) * 0.57} ${a[1] + bend}, ${b[0] - (b[0] - a[0]) * 0.25} ${b[1] - bend}, ${b}`
}

/** Original vector illustration. Landforms, forest stands and path markers are local. */
export function Landscape({
  stops,
  select,
  selected,
  portrait,
}: {
  stops: TrailStop[]
  select: (n: number) => void
  selected: number
  portrait: boolean
}) {
  const prefix = useId().replace(/:/g, ''),
    points = portrait ? tall : wide
  const w = portrait ? 370 : 760,
    h = portrait ? 592 : 432
  const summit = points[8]
  const trees: Pt[] = [
    [11, 376],
    [31, 359],
    [42, 375],
    [48, 338],
    [58, 346],
    [74, 340],
    [83, 318],
    [91, 337],
    [98, 330],
    [124, 341],
    [131, 353],
    [146, 351],
    [166, 317],
    [169, 312],
    [218, 365],
    [222, 366],
    [230, 362],
    [239, 374],
    [286, 367],
    [301, 369],
    [311, 383],
    [319, 358],
    [327, 371],
    [344, 375],
    [337, 355],
    [366, 348],
    [371, 353],
    [400, 359],
    [432, 366],
    [455, 341],
    [462, 340],
    [473, 336],
    [494, 321],
    [504, 326],
    [520, 314],
    [537, 315],
    [541, 302],
    [557, 294],
    [563, 309],
    [568, 292],
    [587, 323],
    [603, 312],
    [614, 319],
    [664, 342],
    [671, 327],
    [682, 333],
    [698, 318],
    [716, 304],
    [734, 303],
    [741, 309],
    [750, 290],
  ]
  const dots = (i: number) => (i % 7) * 0.18 + 0.57
  return (
    <svg
      className={'trail-map ' + (portrait ? 'portrait' : 'wide')}
      viewBox={`0 0 ${w} ${h}`}
      role="group"
      aria-label="Trilha de montanha com os nove dias de revisão"
    >
      <defs>
        <linearGradient id={prefix + 'sky'} x2=".17" y2="1">
          <stop stopColor="#ecf0df" />
          <stop offset=".69" stopColor="#f6e9c9" />
          <stop offset="1" stopColor="#dfdbb6" />
        </linearGradient>
        <linearGradient id={prefix + 'meadow'} x2=".25" y2="1">
          <stop stopColor="#bdc69d" />
          <stop offset="1" stopColor="#8fa58a" />
        </linearGradient>
        <g id={prefix + 'fir'}>
          <path d="M0 0L-4 10H-2L-7 16H-4L-10 23Q-1 26 8 22L3 16H6L2 10H4Z" fill="currentColor" />
          <path d="M0 3L-1 28" stroke="#405b4b" strokeWidth="1.4" />
        </g>
        <g id={prefix + 'plant'} fill="none" stroke="#617e65" strokeWidth="1.5" strokeLinecap="round">
          <path d="M0 0Q-2-9-6-11M0 0Q3-8 8-10M0 0Q-1-8 1-15" />
          <circle cx="1" cy="-15" r="1.8" fill="#c48566" stroke="none" />
        </g>
      </defs>
      <rect width={w} height={h} fill={`url(#${prefix}sky)`} />
      <svg width={w} height={h} viewBox="0 0 760 432" preserveAspectRatio="none" aria-hidden="true">
        <circle cx="566" cy="72" r="28" fill="#edcfa1" />
        <g fill="none" stroke="#fff8df" strokeWidth="3.5" strokeLinecap="round" opacity=".85">
          <path d="M32 76q25-6 49-3m-22-5q32-6 64 0M261 45q16-2 28 0m-10-5q20-3 41 2m311 35q20-5 34 0" />
        </g>
        <path
          fill="#ccd9bd"
          d="M0 175L38 149 82 158 137 121 164 139 226 98 264 130 297 114 324 126 371 91 390 105 447 72 504 119 550 96 585 109 681 65 760 93V432H0Z"
        />
        <path
          fill="#aec3af"
          d="M0 191L47 160 76 178 100 141 128 161 162 118 190 146 239 129 294 162 335 129 365 141 403 104 447 149 485 151 548 107 593 139 640 108 688 66 714 115 760 100V432H0Z"
        />
        <path
          fill="#90aaa0"
          d="M263 253L350 178 387 158 414 166 467 111 487 134 519 119 539 158 594 126 633 132 677 86 702 122 724 107 760 138V304Z"
        />
        <path
          fill="#c5ceae"
          d="M319 244L384 176 371 204 406 174 398 197 466 114 445 156 463 142 436 191ZM584 168L632 138 675 90 657 127 668 120 644 148Z"
        />
        <path
          fill="#9eb29c"
          d="M0 182Q78 155 139 191T281 180Q331 173 375 189Q435 206 487 183T623 163Q695 142 760 162V432H0Z"
        />
        <path
          fill="#b5bea1"
          d="M0 217Q105 188 185 211T327 211Q394 190 471 223T615 195Q696 164 760 189V432H0Z"
        />
        <path
          fill="#839f90"
          d="M0 262Q76 225 139 246T267 242Q327 219 389 235T551 231Q654 201 760 216V432H0Z"
        />
        <path
          fill={`url(#${prefix}meadow)`}
          d="M0 288Q93 251 185 267T333 262Q434 224 528 248T669 237Q724 229 760 243V432H0Z"
        />
        <path
          fill="#91afab"
          d="M760 266Q688 256 628 283T473 324Q414 325 365 354T207 385Q106 391 48 432H117Q150 403 234 396T392 366Q443 339 493 337T645 289Q707 266 760 277Z"
        />
        <g fill="none" stroke="#d3dad0" opacity=".85" strokeWidth="1.5">
          <path d="M707 269Q665 273 652 281M521 322Q485 331 469 331M358 363Q328 378 308 379M259 386l-18 3M186 397l-23 7" />
        </g>
        <g fill="none" stroke="#7c987c" opacity=".48">
          <path d="M0 311Q115 274 170 289t106-3M544 259q62 10 102-7M0 320q84-27 129-25M0 351q70-29 139-32m22-3 33-2M459 383q89-34 160-28t141-11M432 396q94-37 181-31t147-10M502 406q78-26 140-25t118-6M555 419q75-27 154-18" />
        </g>
        {trees.map(([x, y], i) => (
          <use
            key={i}
            href={'#' + prefix + 'fir'}
            xlinkHref={'#' + prefix + 'fir'}
            transform={`translate(${x} ${y}) scale(${dots(i)})`}
            color={i % 3 === 0 ? '#567768' : i % 3 === 1 ? '#76917a' : '#658574'}
          />
        ))}
        {[
          [25, 406],
          [189, 412],
          [200, 409],
          [305, 388],
          [442, 388],
          [448, 384],
          [616, 369],
          [710, 379],
          [702, 385],
          [251, 343],
          [122, 317],
          [85, 342],
          [524, 281],
        ].map(([x, y], i) => (
          <use
            key={i}
            href={'#' + prefix + 'plant'}
            xlinkHref={'#' + prefix + 'plant'}
            transform={`translate(${x} ${y}) scale(${dots(i) * 0.8})`}
          />
        ))}
        <g fill="#91a38c" stroke="#758775" strokeWidth=".8">
          <path d="M267 370l5-5 7 1 3 4zM281 373l2-3 6-1 3 4zM590 310l5-6 7 2 4 5zM55 394l5-5 5 1 4 4zM474 388l3-4 8 1 3 4z" />
        </g>
        <g transform="translate(374 356) rotate(-25)" stroke="#866e53" fill="none" strokeLinecap="round">
          <path strokeWidth="7" d="M-16 1q16-5 32 0" />
          <path strokeWidth="1.8" d="M-16-8q16-5 32 0m-31 9v-11m14 9v-11m17 13V-9" />
        </g>
      </svg>
      {points.map((p, i) => {
        const a = i ? points[i - 1] : ([0, h - 27] as Pt),
          d = curve(a, p, i)
        return (
          <g key={i} aria-hidden="true">
            <path d={d} fill="none" stroke="#d8c9a8" strokeWidth="9" strokeLinecap="round" />
            <path
              d={d}
              fill="none"
              stroke={stops[i].complete ? '#466851' : '#8e775c'}
              strokeDasharray={stops[i].complete ? undefined : '2 5'}
              strokeWidth={stops[i].complete ? 3.5 : 1.8}
              strokeLinecap="round"
            />
          </g>
        )
      })}
      <g aria-hidden="true" transform={`translate(${summit[0] + 5} ${summit[1] - 11})`}>
        <path d="M0 0V-36" stroke="#5f5144" strokeWidth="2.7" />
        <path d="M1-36q9-2 16 2l10 2-8 5-4 4q-6-5-14-2Z" fill="#b86e54" />
      </g>
      {points.map(([x, y], i) => {
        const s = stops[i],
          active = s.n === selected
        const name = `Dia ${s.n}${s.today ? ', hoje' : ''}, ${s.complete ? 'concluído' : s.begun ? 'em andamento' : 'não iniciado'}, ${s.pct}%`
        return (
          <g
            key={s.n}
            transform={`translate(${x} ${y})`}
            className="trail-pin"
            role="button"
            tabIndex={0}
            aria-label={name}
            aria-pressed={active}
            onClick={() => select(s.n)}
            onKeyDown={(e) => {
              if (['Enter', ' '].includes(e.key)) {
                e.preventDefault()
                select(s.n)
              }
            }}
          >
            <title>{name}</title>
            <circle r="28" fill="transparent" />
            {active && <circle r="19" fill="none" stroke="#fff7df" strokeWidth="3" />}
            <circle
              className="pin-body"
              r="15"
              fill={s.complete ? '#385c49' : s.begun ? '#dceacb' : '#fff6df'}
              stroke={s.begun ? '#4b6e57' : '#817862'}
              strokeWidth={s.begun ? 2.5 : 1.3}
            />
            {s.begun && !s.complete && s.pct > 0 && (
              <circle
                r="17"
                fill="none"
                stroke="#44694f"
                strokeWidth="2.5"
                strokeDasharray={`${s.pct * 1.068} 107`}
                transform="rotate(-90)"
              />
            )}
            <text
              textAnchor="middle"
              y="5"
              fontSize="14"
              fontWeight="680"
              fontFamily="system-ui"
              fill={s.complete ? 'white' : '#354d3e'}
            >
              {s.n}
            </text>
            {s.complete && (
              <g transform="translate(12 -10)">
                <circle r="6" fill="#365b49" />
                <path d="m-3 0 2 2 4-4" stroke="white" fill="none" strokeWidth="1.6" />
              </g>
            )}
            {s.today && (
              <g transform="translate(0 26)">
                <rect x="-18" y="-8" width="36" height="16" rx="8" fill="#435d48" />
                <text y="3.5" textAnchor="middle" fontFamily="system-ui" fontSize="10" fill="white">
                  Hoje
                </text>
              </g>
            )}
          </g>
        )
      })}
    </svg>
  )
}
