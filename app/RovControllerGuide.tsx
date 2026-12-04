const labels: Record<number, string> = { 2:"X", 3:"Y", 4:"LB", 5:"RB", 8:"檢視", 9:"選單" };

export default function RovControllerGuide({ mode, ping }: { mode: number; ping: number }) {
  return <figure className="rov-controller-guide">
    <svg viewBox="0 0 350 205" role="img" aria-label="Xbox 手把正面圖：LT、RT 在上方，左搖桿在左側，A、B、X、Y 在右側">
      <g fill="#12202f" stroke="#91b8d6" strokeWidth="2">
        <rect x="60" y="8" width="64" height="28" rx="9"/><rect x="226" y="8" width="64" height="28" rx="9"/>
        <rect x="63" y="34" width="59" height="27" rx="9"/><rect x="228" y="34" width="59" height="27" rx="9"/>
        <path d="M70 55 Q112 43 138 60 H212 Q240 43 280 55 Q320 75 329 147 Q337 202 306 198 Q293 198 268 163 L248 150 H102 L82 163 Q59 200 43 198 Q15 199 21 151 Q30 76 70 55Z"/>
        <circle cx="91" cy="90" r="23"/><circle cx="218" cy="126" r="20"/>
        <circle cx="258" cy="67" r="11"/><circle cx="277" cy="85" r="11"/><circle cx="239" cy="85" r="11"/><circle cx="258" cy="103" r="11"/>
      </g>
      <path d="M125 114h10v10h10v10h-10v10h-10v-10h-10v-10h10Z" fill="#91b8d6"/>
      <g textAnchor="middle" dominantBaseline="middle" fill="#f1f8ff" fontSize="11" fontWeight="700">
        <text x="92" y="23">LT</text><text x="258" y="23">RT</text>
        <text x="92" y="46">LB</text><text x="258" y="46">RB</text>
        <text x="91" y="90">左搖桿</text><text x="218" y="126">右搖桿</text>
        <text x="148" y="87">檢視</text><text x="185" y="87">選單</text>
        <text x="258" y="67" fill="#ffdc52">Y</text><text x="277" y="85" fill="#ff9989">B</text>
        <text x="239" y="85" fill="#9fdfff">X</text><text x="258" y="103" fill="#a5e7ad">A</text>
      </g>
    </svg>
    <figcaption>
      <strong>手把操作速查</strong>
      <dl>
        <div><dt>左搖桿</dt><dd>前後航行、左右轉向</dd></div>
        <div><dt>LT／RT</dt><dd>下潛／上浮；放開左搖桿和扳機即可懸停</dd></div>
        <div><dt>A／B</dt><dd>拍照／開關探照燈</dd></div>
        <div><dt>{labels[mode]}／鍵盤 M</dt><dd>切換水下影像與聲納</dd></div>
        <div><dt>{labels[ping]}／鍵盤 P</dt><dd>發射聲納</dd></div>
        <div><dt>按下右搖桿／F</dt><dd>切換巡航與精細操作</dd></div>
      </dl>
      <small>預設 X 切換、Y 發射；可在「音效與聲納按鍵」改鍵。未指定的按鈕不必使用。</small>
    </figcaption>
  </figure>;
}
