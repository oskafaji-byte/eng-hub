import { useId } from 'react';
export function SanadFigure() {
  const id = useId().replace(/:/g, '');
  const ink = (n: string) => 'url(#' + id + n + ')';
  return (
    <svg className="sanadFigure" viewBox="0 0 128 148" aria-hidden="true">
      <defs>
        <radialGradient id={id + 'shell'} cx=".35" cy=".22" r=".78">
          <stop stopColor="#fff" />
          <stop offset=".52" stopColor="#edf5ff" />
          <stop offset=".85" stopColor="#a9bfed" />
          <stop offset="1" stopColor="#697be1" />
        </radialGradient>
        <linearGradient id={id + 'coat'} x2=".6" y2="1">
          <stop stopColor="#8f87ff" />
          <stop offset=".5" stopColor="#554de5" />
          <stop offset="1" stopColor="#222184" />
        </linearGradient>
        <linearGradient id={id + 'glass'} x2=".2" y2="1">
          <stop stopColor="#294374" />
          <stop offset=".62" stopColor="#0c1b43" />
          <stop offset="1" stopColor="#16234a" />
        </linearGradient>
        <linearGradient id={id + 'gold'} x2=".6" y2="1">
          <stop stopColor="#fff6aa" />
          <stop offset=".6" stopColor="#ffc039" />
          <stop offset="1" stopColor="#f2791c" />
        </linearGradient>
      </defs>
      <ellipse cx="64" cy="140" rx="27" ry="4" fill="#403697" opacity=".19" />
      <g className="sanadFloat">
        <path d="M52 117q12 30 24 0" fill="#36e7fa" />
        <rect x="46" y="111" width="36" height="15" rx="7" fill={ink('coat')} />
        <path d="M41 86 Q22 122 64 122 T87 86" fill={ink('coat')} stroke="#3837ae" strokeWidth="2" />
        <path d="M44 87q19 21 40 0l-4 22q-16 13-32 0Z" fill={ink('shell')} />
        <path d="M64 95l4 8 9 1-7 6 2 8-8-4-8 4 2-8-7-6 9-1Z" fill={ink('gold')} />
        {[0, 1].map((n) => (
          <g key={n} transform={n ? 'translate(128 0) scale(-1 1)' : ''}>
            <g className={n ? 'sanadHand right' : 'sanadHand'}>
              <path d="M41 92L25 101" stroke="#34349e" strokeWidth="9" strokeLinecap="round" />
              <ellipse
                cx="22"
                cy="104"
                rx="11"
                ry="15"
                transform="rotate(36 22 104)"
                fill={ink('shell')}
                stroke="#6878d6"
                strokeWidth="2"
              />
            </g>
          </g>
        ))}
        <g className="sanadHead">
          <rect x="7" y="43" width="114" height="33" rx="15" fill={ink('coat')} />
          <rect
            x="15"
            y="22"
            width="98"
            height="71"
            rx="32"
            fill={ink('shell')}
            stroke="#6372c8"
            strokeWidth="2"
          />
          <rect
            x="23"
            y="35"
            width="82"
            height="49"
            rx="23"
            fill={ink('glass')}
            stroke="#848de6"
            strokeWidth="2"
          />
          <path d="M31 52 Q37 35 78 40" stroke="#c1edff" strokeWidth="3" opacity=".28" fill="none" />
          <g className="sanadEyes" fill="#55f6ff">
            <rect x="40" y="48" width="11" height="19" rx="6" />
            <rect x="77" y="48" width="11" height="19" rx="6" />
          </g>
          <path
            className="sanadHappy"
            d="M38 60q7-16 14 0m24 0q7-16 14 0"
            fill="none"
            stroke="#69faff"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            className="sanadSmile"
            d="M57 69q7 9 14 0"
            stroke="white"
            strokeWidth="3.5"
            fill="none"
            strokeLinecap="round"
          />
          <ellipse className="sanadYawn" cx="64" cy="71" rx="5" ry="6" fill="#9deaff" />
          <path d="M35 69h6m46 0h6" stroke="#ff91ad" strokeWidth="4" strokeLinecap="round" />
          <path d="M34 16v15q29 15 60 0V16" fill={ink('coat')} />
          <path
            d="M10 17L63 2l55 15-55 16Z"
            fill={ink('coat')}
            stroke="#4541b5"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M64 16l40 4v20" fill="none" stroke="#ffc84e" strokeWidth="3" />
          <circle cx="64" cy="16" r="4" fill={ink('gold')} />
          <path d="M104 33l-5 13h10Z" fill={ink('gold')} />
        </g>
      </g>
    </svg>
  );
}
