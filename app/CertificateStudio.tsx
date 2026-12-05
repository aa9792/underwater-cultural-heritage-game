"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CertificateData,
  canvasToPdfBlob,
  downloadCertificatePdf,
  downloadCertificatePng,
  drawCertificate,
  generateSerialNumber,
  parseMemberNames,
} from "./certificate";
import { playSuccessChime } from "./audio";

interface CertificateStudioProps {
  group: string;
  teamName: string;
  members: string;
  sessionNumber?: number | null;
  preview?: boolean;
}

export default function CertificateStudio({
  group,
  teamName,
  members,
  sessionNumber = 1,
  preview = false,
}: CertificateStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Parse candidate member names from members string
  const memberList = useMemo(() => {
    const list = parseMemberNames(members);
    return list.length > 0 ? list : [teamName || "特遣調查學員"];
  }, [members, teamName]);

  const [selectedStudent, setSelectedStudent] = useState<string>(memberList[0] || "水下文化資產守護員");
  const [customNameInput, setCustomNameInput] = useState<string>(memberList[0] || "水下文化資產守護員");
  const [downloading, setDownloading] = useState(false);
  const [batchProgress, setBatchProgress] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState("");

  // Sync when member list changes
  useEffect(() => {
    if (memberList.length > 0 && !memberList.includes(selectedStudent) && selectedStudent !== `${teamName || "小組"}全體成員`) {
      setSelectedStudent(memberList[0]);
      setCustomNameInput(memberList[0]);
    }
  }, [memberList, selectedStudent, teamName]);

  // Compute unique serial number based on group, student name, and session
  const serialNumber = useMemo(() => {
    return generateSerialNumber(group, selectedStudent, sessionNumber);
  }, [group, selectedStudent, sessionNumber]);

  // Render certificate on canvas
  const renderCurrentCertificate = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Use full 2400 x 1700 high-dpi resolution for crisp print quality
    canvas.width = 2400;
    canvas.height = 1700;

    const data: CertificateData = {
      studentName: selectedStudent,
      teamName: teamName || "特遣調查小組",
      groupName: group || "探索隊",
      serialNumber,
      sessionNumber,
    };

    drawCertificate(ctx, data, 2400, 1700);
  };

  useEffect(() => {
    renderCurrentCertificate();
  }, [selectedStudent, group, teamName, serialNumber]);

  const handleSelectStudent = (name: string) => {
    setSelectedStudent(name);
    setCustomNameInput(name);
    setStatusMessage("");
  };

  const handleCustomNameChange = (val: string) => {
    setCustomNameInput(val);
    setSelectedStudent(val);
    setStatusMessage("");
  };

  const handleDownloadPdf = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setDownloading(true);
    setStatusMessage("正在產生高畫質 A4 PDF 證書…");

    try {
      const filename = `水下文化資產守護證書_${selectedStudent}_${serialNumber}.pdf`;
      downloadCertificatePdf(canvas, filename);
      playSuccessChime();
      setStatusMessage(`✓ 已成功下載「${selectedStudent}」之 PDF 證書！`);
    } catch {
      setStatusMessage("下載發生問題，請嘗試使用「直接列印」或「下載圖片」。");
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const filename = `水下文化資產守護證書_${selectedStudent}_${serialNumber}.png`;
    downloadCertificatePng(canvas, filename);
    playSuccessChime();
    setStatusMessage(`✓ 已成功下載「${selectedStudent}」之高解析度圖檔！`);
  };

  const handlePrint = () => {
    window.print();
  };

  // Batch download for all members in the group
  const handleBatchDownloadAll = async () => {
    if (memberList.length === 0) return;
    setDownloading(true);
    setBatchProgress("準備下載全隊證書…");

    // Create an offscreen canvas
    const offCanvas = document.createElement("canvas");
    offCanvas.width = 2400;
    offCanvas.height = 1700;
    const ctx = offCanvas.getContext("2d");
    if (!ctx) return;

    for (let i = 0; i < memberList.length; i++) {
      const member = memberList[i];
      setBatchProgress(`正在產生第 ${i + 1}/${memberList.length} 位學員：${member} 的 PDF…`);

      const sNum = generateSerialNumber(group, member, sessionNumber);
      const data: CertificateData = {
        studentName: member,
        teamName: teamName || "特遣調查小組",
        groupName: group || "探索隊",
        serialNumber: sNum,
        sessionNumber,
      };

      drawCertificate(ctx, data, 2400, 1700);
      const blob = canvasToPdfBlob(offCanvas);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `水下文化資產守護證書_${member}_${sNum}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      // Brief delay between downloads so browser doesn't block multi-download
      await new Promise((resolve) => window.setTimeout(resolve, 600));
      URL.revokeObjectURL(url);
    }

    playSuccessChime();
    setBatchProgress("");
    setDownloading(false);
    setStatusMessage(`✓ 已為全組 ${memberList.length} 位學員完成下載個人 PDF 證書！`);
  };

  return (
    <section className="certificate-studio">
      <header className="cert-studio-header">
        <span className="cert-pill">HONORARY CREDENTIALS</span>
        <h2>水下文化資產 榮譽調查員 通過證書</h2>
        <p>恭喜全數通過六大關卡與最終結案考驗！系統已為小組學員簽發具備官方格式與防偽序號之結訓證書。</p>
      </header>

      {/* Student selection and customization bar */}
      <div className="cert-controls-panel">
        <div className="cert-member-tabs-wrap">
          <span className="cert-label">選擇領證學員：</span>
          <div className="cert-member-tabs">
            {memberList.map((m) => (
              <button
                type="button"
                key={m}
                className={`cert-member-btn ${selectedStudent === m ? "active" : ""}`}
                onClick={() => handleSelectStudent(m)}
              >
                <span>👤</span> <b>{m}</b>
                {selectedStudent === m ? <i className="cert-dot">✓</i> : null}
              </button>
            ))}
            {memberList.length > 1 ? (
              <button
                type="button"
                className={`cert-member-btn ${selectedStudent === `${teamName || "小組"}全體成員` ? "active" : ""}`}
                onClick={() => handleSelectStudent(`${teamName || "小組"}全體成員`)}
              >
                <span>👥</span> <b>全組名義</b>
              </button>
            ) : null}
          </div>
        </div>

        <div className="cert-input-row">
          <label className="cert-name-field">
            <span>自訂證書姓名（可直接修改）：</span>
            <input
              type="text"
              value={customNameInput}
              onChange={(e) => handleCustomNameChange(e.target.value)}
              placeholder="請輸入姓名"
              maxLength={20}
            />
          </label>

          <div className="cert-meta-item">
            <span>證書專屬唯一序號：</span>
            <code>{serialNumber}</code>
          </div>
        </div>
      </div>

      {/* Certificate Actions Bar */}
      <div className="cert-actions-bar">
        <button
          type="button"
          className="cert-btn primary"
          onClick={handleDownloadPdf}
          disabled={downloading || preview}
          title="下載符合國際標準 A4 Landscape 高解析度 PDF 文件"
        >
          <span>📄</span> <strong>下載 PDF 證書</strong> <small>(A4 向量解析版)</small>
        </button>

        <button
          type="button"
          className="cert-btn secondary"
          onClick={handleDownloadPng}
          disabled={downloading || preview}
          title="下載 2400x1700 高畫質 PNG 圖片"
        >
          <span>🖼️</span> <strong>下載 高畫質圖片</strong> <small>(PNG)</small>
        </button>

        <button
          type="button"
          className="cert-btn outline"
          onClick={handlePrint}
          disabled={preview}
          title="直接在瀏覽器呼叫列印或另存為 PDF"
        >
          <span>🖨️</span> <strong>直接列印 / 預覽</strong>
        </button>

        {memberList.length > 1 ? (
          <button
            type="button"
            className="cert-btn special"
            onClick={handleBatchDownloadAll}
            disabled={downloading || preview}
            title="一鍵為小組內每一位成員依序下載個人 PDF 證書"
          >
            <span>📦</span> <strong>一鍵下載全組成員 PDF</strong> <small>({memberList.length} 人)</small>
          </button>
        ) : null}
      </div>

      {/* Progress and status alerts */}
      {batchProgress ? <div className="cert-alert-progress">{batchProgress}</div> : null}
      {statusMessage ? <div className="cert-alert-success">{statusMessage}</div> : null}

      {/* Live Certificate Preview Canvas */}
      <div className="certificate-preview-container">
        <div className="cert-frame-outer">
          <canvas ref={canvasRef} className="certificate-canvas" />
        </div>
        <p className="cert-preview-note">
          ✦ 上圖為 1:1 即時渲染預覽。下載之 PDF 檔為 2400×1700 像素標準 A4 尺寸，適合學校學習歷程檔案或直接彩色列印。
        </p>
      </div>
    </section>
  );
}
