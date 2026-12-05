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
      <h2>課中實作｜六站操作與網頁任務</h2>
      <p>沉船、船上物件及其遺址都可能提供水下文化資產的線索。考古紀錄會保留物件的位置、朝向，以及它和周圍物件的相對關係。</p>
      <ul>
        <li><strong>ROV 海底定位。</strong>先找關主老師，再選擇探索區域。三人分任操作、觀察與紀錄，開燈拍一張船殼舊字，再拍兩格不同的探方文物。關主送出照片後，學生依兩張文物照片的北向與格位核對考古盒（北排 A1–A3、南排 B1–B3）。</li>
        <li><strong>考古工具箱與文物鑑識。</strong>先在網頁翻卡與配對，再用約 10 分鐘做雙層沙盒調查。三人分任定位、清理與記錄，回到網頁完成鑑識與保存題，交站前復原沙盒。</li>
        <li><strong>大清電報局解密。</strong>用網頁的摩斯表分工查碼、抄寫和複核，再輸入答案。</li>
        <li><strong>影像偵察與時間膠囊。</strong>先放大網頁影像找證據，再讀蘇布倫號故事，從文章找線索回答選擇題。</li>
      </ul>
      <p>每輪完成一關。考古工具箱、文物鑑識、影像偵察、時間膠囊各有一站；各站均可獨立開始。若本組尚未取得 ROV 照片，沙盒站可先用教師提供的示範探方照片。跨站時等教師口令，依色組輪轉表移動。</p>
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

export function CourseSchedule() {
  return (
    <section className="task-content classroom-guide">
      <h2>三小時課程流程</h2>
      <p>最多 6 組，每組建議 3 人。每組完成 6 關。以下時間以開課起算。</p>
      <ul>
        <li><strong>0–20 分鐘｜開場。</strong>投影 A-01，區分觀察與推論。示範原地記錄與 ROV 操作，再請各組到網頁登記。</li>
        <li><strong>20–125 分鐘｜六輪分站。</strong>第 20、37、54、74、91、108 分鐘開站；每輪操作 15 分鐘，預留換站時間，第三輪後休息。依教師口令換站，一次只有一組操作實體 ROV。</li>
        <li><strong>125–140 分鐘｜補做。</strong>查看小組紀錄板，補齊六枚碎片。</li>
        <li><strong>140–165 分鐘｜結案。</strong>在網頁判讀沉船、列出證據、寫下守護承諾，通過後下載證書。</li>
        <li><strong>165–180 分鐘｜分享。</strong>各組說明最有說服力的證據，並清點教具。</li>
      </ul>
    </section>
  );
}

export function SandBoxGuide() {
  return (
    <details className="classroom-sandbox">
      <summary>雙層沙盒探方｜操作與復原</summary>
      <ol>
        <li>定位員指出探方與北方。透明盒的直立隔板將保留區與挖掘區隔開。</li>
        <li>由關主確認器材及介質並示範。可用模擬吸泥器時，只短時間清理挖掘格內的鬆散表層，吸嘴不碰文物、不吸水、濕砂或石粒。器材不適用就改用軟刷和小匙，把淺色表層收進小碟。露出文物輪廓或深色底層就停。</li>
        <li>紀錄員在移動文物前放比例尺與指北卡，俯拍或畫圖，標記格位、朝向與可見線索。</li>
        <li>保留文物原位，將回收的淺色顆粒倒回挖掘區並抹平，讓下一組接著使用。</li>
      </ol>
    </details>
  );
}
