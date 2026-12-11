/*
 * 그림
 * - detective(cls) : 중절모에 트렌치코트를 입고 턱을 짚은 탐정
 * - portrait(name) : 용의자 사진 (이름에 따라 머리 모양이 정해지는 갈색 실루엣)
 */
(function (root) {
  'use strict';

  function svg(markup, viewBox, cls) {
    const t = document.createElement('template');
    t.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" class="${cls}" aria-hidden="true">${markup}</svg>`;
    return t.content.firstChild;
  }

  const DETECTIVE = `
    <g stroke="#150e08" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
      <path d="M34 420 L42 262 Q48 196 96 172 L146 172 Q196 190 206 262 L218 420 Z" fill="#6f5a3f"/>
      <path d="M146 172 Q196 190 206 262 L218 420 L172 420 L168 264 Q164 208 136 180 Z" fill="#4c3c29"/>
      <path d="M98 152 L121 224 L144 152 Z" fill="#d9ccab"/>
      <path d="M115 164 H127 L132 208 L121 226 L110 208 Z" fill="#53201b"/>
      <path d="M104 126 H138 L136 158 L121 172 L106 158 Z" fill="#a57d58"/>
      <path d="M98 150 L78 148 L68 188 L88 196 L80 212 L121 268 L121 224 Z" fill="#7d6648"/>
      <path d="M144 150 L166 146 L178 188 L156 196 L166 212 L121 268 L121 224 Z" fill="#5b4831"/>
      <path d="M92 82 Q89 128 104 145 Q121 160 138 145 Q153 128 150 82 Z" fill="#c8a07a"/>
      <path d="M138 145 Q153 128 150 82 L132 84 Q142 118 128 150 Z" fill="#a98260" stroke="none"/>
      <path d="M92 80 H150 L150 98 Q121 106 92 100 Z" fill="#1b120b" opacity=".62" stroke="none"/>
      <path d="M150 100 q10 -3 8 12 q-2 10 -10 7" fill="#bb936e"/>
      <path d="M101 99 L116 101 M127 101 L142 98" fill="none" stroke-width="3"/>
      <path d="M106 106 h7 M130 106 h7" fill="none" stroke="#f1e2bb" stroke-width="2.2"/>
      <path d="M122 104 L119 119 L126 121" fill="none" stroke="#6d4a2f"/>
      <path d="M111 133 Q121 129 133 133" fill="none" stroke="#5a3722" stroke-width="3"/>
      <path d="M52 78 Q70 66 121 66 Q172 66 192 77 Q176 92 150 88 Q121 82 92 88 Q66 94 52 78 Z" fill="#33271c"/>
      <path d="M86 70 L92 32 Q98 16 115 24 Q121 29 128 24 Q148 15 152 34 L158 70 Q121 62 86 70 Z" fill="#4a3a29"/>
      <path d="M89 56 Q121 49 155 56 L157 69 Q121 61 87 69 Z" fill="#1c140d"/>
      <path d="M121 28 Q124 40 121 50" fill="none" stroke="#2a2017"/>
      <path d="M44 262 Q42 316 66 322 Q86 326 96 310 L134 206 L110 186 L76 276 L70 236 Z" fill="#7a6346"/>
      <path d="M108 182 L136 204 L130 216 L102 194 Z" fill="#8d7452"/>
      <path d="M106 188 Q100 168 106 154 L105 132 Q107 122 114 127 L117 150 Q130 142 136 150 Q142 160 135 170 Q140 180 130 190 L124 198 Z" fill="#c8a07a"/>
      <path d="M118 160 Q128 156 134 160 M118 172 Q128 170 135 172" fill="none" stroke="#7b5636" stroke-width="1.8"/>
      <path d="M41 330 H209 L211 350 H39 Z" fill="#3c2e1f"/>
      <rect x="108" y="327" width="26" height="26" rx="3" fill="none" stroke="#c79a52" stroke-width="4"/>
    </g>
    <g stroke="#150e08" stroke-width="1.1" opacity=".45" fill="none">
      <path d="M180 232 l18 22 M178 244 l20 26 M177 258 l22 28 M178 274 l22 28 M180 360 l24 30 M180 376 l26 32 M180 392 l22 28"/>
      <path d="M54 360 l-8 36 M64 362 l-8 40 M150 268 l-6 52 M160 262 l-4 56 M96 360 l-4 54"/>
    </g>
    <circle cx="150" cy="286" r="5" fill="#2a1f14"/><circle cx="150" cy="376" r="5" fill="#2a1f14"/><circle cx="96" cy="376" r="5" fill="#2a1f14"/>`;

  // crop 'bust' 는 얼굴 부분만 크게 보여 줍니다.
  const detective = (cls, crop) => svg(DETECTIVE, crop === 'bust' ? '46 6 150 190' : '0 0 240 420', 'detective ' + (cls || ''));

  const HAIR = [
    'M28 46 Q24 12 50 12 Q76 12 72 46 Q66 30 50 28 Q34 30 28 46 Z',
    'M24 70 Q18 12 50 12 Q82 12 76 70 L66 66 Q74 32 56 26 Q44 36 30 36 Q26 48 34 66 Z',
    'M28 44 Q22 18 40 16 Q50 6 62 16 Q80 18 72 44 L64 30 L56 36 L50 26 L42 36 L34 30 Z',
    'M26 56 Q14 14 50 14 Q86 14 74 56 Q70 34 64 28 Q48 40 32 30 Q30 42 26 56 Z',
  ];

  function portrait(name) {
    const n = Array.from(String(name)).reduce((a, ch) => (a * 31 + ch.codePointAt(0)) % 9973, 7);
    return svg(`
      <rect width="100" height="100" fill="#a98e66"/>
      <path d="M0 0 H100 V22 L0 44 Z" fill="#fff4d6" opacity=".13"/>
      <g fill="#3a2a1b">
        <path d="M10 100 Q12 74 38 70 L42 62 H58 L62 70 Q88 74 90 100 Z"/>
        <ellipse cx="50" cy="42" rx="20" ry="24"/>
        <path d="${HAIR[n % HAIR.length]}" fill="#22170d"/>
      </g>
      <path d="M38 71 L50 88 L62 71" fill="none" stroke="#c4ab80" stroke-width="2.4"/>
    `, '0 0 100 100', 'portrait');
  }

  root.FactArt = { detective, portrait };
})(window);
