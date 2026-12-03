export function ClassroomGuide({ missionLink }: { missionLink: React.ReactNode }) {
  return (
  <div className="task-content classroom-guide">
    <p className="eyebrow">高中水下文化資產課程</p>
    <h1>一張沉船影像能告訴我們什麼？</h1>
    <p>從水下影像提出假設，再用航行紀錄、儀器與文物位置檢驗推論。這份教材可直接投影，也可作為學生的課前閱讀與課後複習。</p>
    <section>
      <h2>課前觀察｜一分鐘看現場</h2>
      <a href="/underwater-heritage.png" target="_blank" rel="noreferrer" aria-label="另開 A-01 水下影像供投影">
        <img src="/underwater-heritage.png" alt="水下考古教學示意：潛水員與 ROV 在沉船附近記錄海床上的物件" />
      </a>
      <p><a href="/underwater-heritage.png" target="_blank" rel="noreferrer">另開大圖供投影</a> · A-01 為教學示意圖</p>
      <ol>
        <li>找出一個畫面中確實看得到的細節。如果只能拍一張照片，你會拍哪裡？</li>
        <li>用「我看到＿＿，所以暫時推測＿＿」提出一個說法。</li>
        <li>想一個也能解釋同樣線索的說法。你還需要哪項證據來區分？</li>
      </ol>
    </section>
    <section>
      <h2>課中實作｜記下物件與現場的關係</h2>
      <p>沉船、船上物件及其遺址都可能提供水下文化資產的線索。考古紀錄會保留物件的位置、朝向，以及它和周圍物件的相對關係。</p>
      <p><strong>ROV：</strong>慢速接近，保持距離，拍下標記與周圍環境。三人分任操作、觀察與紀錄。</p>
      <SandBoxGuide />
      {missionLink}
    </section>
    <section>
      <h2>課後討論｜讓別人能檢查你的判斷</h2>
      <ol>
        <li>挑兩項證據，說明它們如何支持你的沉船判斷。哪一項仍有其他解釋？</li>
        <li>假如照片只拍到文物特寫，你會請同學補拍或補記什麼？</li>
        <li>用三句話交代「我觀察到什麼、我怎麼推論、我還想查什麼」。</li>
      </ol>
    </section>
  </div>
  );
}

export function SandBoxGuide() {
  return (
    <details className="classroom-sandbox">
      <summary>雙層沙盒探方｜操作與復原</summary>
      <ol>
        <li>定位員指出探方與北方。透明盒的直立隔板將保留區與挖掘區隔開。</li>
        <li>清理員用軟刷和小匙把淺色表層收進小碟，露出文物輪廓或深色底層就停。</li>
        <li>紀錄員在移動文物前放比例尺與指北卡，俯拍或畫圖，標記格位、朝向與可見線索。</li>
        <li>保留文物原位，將回收的淺色顆粒倒回挖掘區並抹平，讓下一組接著使用。</li>
      </ol>
    </details>
  );
}
