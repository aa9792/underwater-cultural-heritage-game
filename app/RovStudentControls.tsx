const keys = [
  { key: "左搖桿", action: "前進、後退、轉向", color: "#e8f4ff" },
  { key: "LT", action: "下潛", color: "#e8f4ff" },
  { key: "RT", action: "上浮", color: "#e8f4ff" },
  { key: "A", action: "拍照", color: "#adf1b9" },
  { key: "B", action: "開／關探照燈", color: "#ffc0ae" },
  { key: "X", action: "切換水下影像／聲納", color: "#9fe1ff" },
  { key: "Y", action: "發射聲納", color: "#ffdf72" },
] as const;

export default function RovStudentControls() {
  return <section className="rov-student-controls" aria-labelledby="rov-student-controls-title">
    <h2 id="rov-student-controls-title">ROV 手把速查</h2>
    <div className="rov-student-controls-layout">
      <svg viewBox="65 164 873 694" role="img" aria-label="藍色手把：LT 與 RT 是上緣後方的扳機，左搖桿在左側，A、B、X、Y 在右側">
        <image href="/rov-student-controller.png" width="1000" height="1000" />
        <g fill="none" strokeWidth="7">
          <circle cx="296" cy="415" r="57" stroke="#e8f4ff" />
          <circle cx="718" cy="469" r="31" stroke="#adf1b9" />
          <circle cx="771" cy="416" r="31" stroke="#ffc0ae" />
          <circle cx="661" cy="413" r="31" stroke="#9fe1ff" />
          <circle cx="717" cy="360" r="31" stroke="#ffdf72" />
          <path d="M318 224v42M689 224v42" stroke="#143859" />
        </g>
        <g fill="#143859">
          <rect x="278" y="176" width="80" height="53" rx="12" />
          <rect x="649" y="176" width="80" height="53" rx="12" />
        </g>
        <g fill="white" fontSize="34" fontWeight="700" textAnchor="middle">
          <text x="318" y="214">LT</text><text x="689" y="214">RT</text>
        </g>
      </svg>
      <dl>
        {keys.map(({ key, action, color }) => <div key={key}><dt style={{ backgroundColor: color }}>{key}</dt><dd>{action}</dd></div>)}
      </dl>
    </div>
    <p>放開搖桿和扳機即可懸停。X、Y 為預設按鍵，若老師有改鍵，以操控台為準。</p>
  </section>;
}
