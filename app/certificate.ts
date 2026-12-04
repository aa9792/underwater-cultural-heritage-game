export interface CertificateData {
  studentName: string;
  teamName: string;
  groupName: string;
  serialNumber: string;
  issueDate?: string;
  sessionNumber?: number | null;
}

// Map group name to short English code
const groupCodeMap: Record<string, string> = {
  藍組: "BLU",
  黃組: "YEL",
  紅組: "RED",
  綠組: "GRN",
  橙組: "ORG",
  紫組: "PUR",
};

/**
 * Generate an authentic, consistent serial number for each student
 * Format: UCH-2026-[GROUP]-[SESSION]-[HASH]
 */
export function generateSerialNumber(
  group: string,
  studentName: string,
  sessionNumber: number | null = 1
): string {
  const gCode = groupCodeMap[group] ?? "EXP";
  const sNum = String(sessionNumber || 1).padStart(2, "0");

  // Simple deterministic 4-character hex hash from name
  let hash = 0x811c9dc5;
  const nameToHash = (studentName || "INVESTIGATOR").trim();
  for (let i = 0; i < nameToHash.length; i++) {
    hash ^= nameToHash.charCodeAt(i);
    hash = (hash * 0x01000193) >>> 0;
  }
  const hashPart1 = (hash & 0xffff).toString(16).toUpperCase().padStart(4, "0");
  const hashPart2 = ((hash >>> 16) & 0xffff).toString(16).toUpperCase().padStart(4, "0");

  return `UCH-2026-${gCode}${sNum}-${hashPart1}-${hashPart2}`;
}

/**
 * Split members string (e.g. "王大明、李小美、張小華") into individual clean names
 */
export function parseMemberNames(membersStr: string): string[] {
  if (!membersStr || !membersStr.trim()) return [];
  return membersStr
    .split(/[,，、\s\n/;&+]+/g)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Convert Canvas to a standard A4 Landscape PDF Blob in pure JavaScript (Zero external dependencies)
 * PDF Specification 1.4 compliant with /DCTDecode JPEG stream
 */
export function canvasToPdfBlob(canvas: HTMLCanvasElement): Blob {
  const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.94);
  const base64Data = jpegDataUrl.split(",")[1];
  const binaryString = window.atob(base64Data);
  const len = binaryString.length;
  const jpegBytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    jpegBytes[i] = binaryString.charCodeAt(i);
  }

  // A4 Landscape dimensions in points (72 points per inch)
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const contentStream = `q\n${pageWidth.toFixed(2)} 0 0 ${pageHeight.toFixed(2)} 0 0 cm\n/Im1 Do\nQ\n`;
  const contentBytes = new TextEncoder().encode(contentStream);

  const parts: Uint8Array[] = [];
  const offsets: number[] = [];

  function addString(str: string) {
    const bytes = new TextEncoder().encode(str);
    const offset = parts.reduce((acc, p) => acc + p.length, 0);
    offsets.push(offset);
    parts.push(bytes);
  }

  function addPayload(bytes: Uint8Array) {
    parts.push(bytes);
  }

  // PDF Header
  const headerBytes = new Uint8Array([
    0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, // %PDF-1.4\n
    0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a,                   // %âãÏÓ\n
  ]);
  parts.push(headerBytes);

  // Obj 1: Catalog
  addString("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // Obj 2: Pages
  addString("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // Obj 3: Page
  addString(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // Obj 4: Image XObject
  const imgHeader = `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`;
  addString(imgHeader);
  addPayload(jpegBytes);
  const imgFooter = "\nendstream\nendobj\n";
  addPayload(new TextEncoder().encode(imgFooter));

  // Obj 5: Contents
  addString(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  // Cross-reference table
  const startXref = parts.reduce((acc, p) => acc + p.length, 0);
  let xref = "xref\n0 6\n0000000000 65535 f \n";
  for (let i = 0; i < offsets.length; i++) {
    xref += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  }
  xref += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;
  parts.push(new TextEncoder().encode(xref));

  return new Blob(parts as unknown as BlobPart[], { type: "application/pdf" });
}

/**
 * Trigger download of canvas as a PDF file
 */
export function downloadCertificatePdf(
  canvas: HTMLCanvasElement,
  filename = "水下文化資產守護證書.pdf"
) {
  const blob = canvasToPdfBlob(canvas);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Trigger download of canvas as a high-resolution PNG file
 */
export function downloadCertificatePng(
  canvas: HTMLCanvasElement,
  filename = "水下文化資產守護證書.png"
) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".png") ? filename : `${filename}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}

/**
 * Draw a magnificent, official certificate on Canvas
 * Dimensions: 2400 x 1700 (A4 Landscape ratio ~1.412, ~200-300 DPI print quality)
 */
export function drawCertificate(
  ctx: CanvasRenderingContext2D,
  data: CertificateData,
  width = 2400,
  height = 1700
) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. Background: Warm Ivory Parchment with gentle ocean radial gradient
  const bgGrad = ctx.createRadialGradient(width / 2, height / 2, 200, width / 2, height / 2, width * 0.7);
  bgGrad.addColorStop(0, "#ffffff");
  bgGrad.addColorStop(0.65, "#f7faf9");
  bgGrad.addColorStop(1, "#edf4f2");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Subtle Watermark in background: Concentric Sonar Rings and Compass
  ctx.save();
  ctx.strokeStyle = "rgba(16, 61, 78, 0.035)";
  ctx.lineWidth = 3;
  const centerX = width / 2;
  const centerY = height / 2 + 30;
  [180, 320, 460, 600, 750].forEach((r) => {
    ctx.beginPath();
    ctx.arc(centerX, centerY, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  // Crosshairs
  ctx.beginPath();
  ctx.moveTo(centerX - 780, centerY);
  ctx.lineTo(centerX + 780, centerY);
  ctx.moveTo(centerX, centerY - 650);
  ctx.lineTo(centerX, centerY + 650);
  ctx.stroke();
  ctx.restore();

  // 3. Ornate Double Borders & Guilloche Corners
  // Outer Navy Border
  ctx.strokeStyle = "#082b59";
  ctx.lineWidth = 14;
  ctx.strokeRect(60, 60, width - 120, height - 120);

  // Gold Trim Border
  ctx.strokeStyle = "#d4a338";
  ctx.lineWidth = 4;
  ctx.strokeRect(80, 80, width - 160, height - 160);

  // Inner Elegant Teal/Navy Frame with rounded corners
  ctx.strokeStyle = "#1b4d66";
  ctx.lineWidth = 2;
  const anyCtx = ctx as unknown as { roundRect?: (x: number, y: number, w: number, h: number, r: number) => void };
  if (typeof anyCtx.roundRect === "function") {
    ctx.beginPath();
    anyCtx.roundRect.call(ctx, 96, 96, width - 192, height - 192, 16);
    ctx.stroke();
  } else {
    ctx.strokeRect(96, 96, width - 192, height - 192);
  }

  // Draw 4 Ornate Golden Corner Ornaments
  const cornerSize = 75;
  const corners = [
    { x: 106, y: 106, dx: 1, dy: 1 },
    { x: width - 106, y: 106, dx: -1, dy: 1 },
    { x: 106, y: height - 106, dx: 1, dy: -1 },
    { x: width - 106, y: height - 106, dx: -1, dy: -1 },
  ];

  corners.forEach(({ x, y, dx, dy }) => {
    ctx.save();
    ctx.strokeStyle = "#d4a338";
    ctx.fillStyle = "#d4a338";
    ctx.lineWidth = 3;

    // Outer corner bracket
    ctx.beginPath();
    ctx.moveTo(x + dx * cornerSize, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * cornerSize);
    ctx.stroke();

    // Corner diamond
    ctx.beginPath();
    ctx.moveTo(x + dx * 20, y + dy * 10);
    ctx.lineTo(x + dx * 30, y + dy * 20);
    ctx.lineTo(x + dx * 20, y + dy * 30);
    ctx.lineTo(x + dx * 10, y + dy * 20);
    ctx.closePath();
    ctx.fill();

    // Inner accent line
    ctx.beginPath();
    ctx.moveTo(x + dx * 16, y + dy * (cornerSize - 15));
    ctx.lineTo(x + dx * (cornerSize - 15), y + dy * 16);
    ctx.stroke();

    ctx.restore();
  });

  // 4. Top Medal / Sonar Crest (Center Top)
  const medalY = 165;
  ctx.save();
  // Gold circular crest
  const medalGrad = ctx.createLinearGradient(centerX - 45, medalY - 45, centerX + 45, medalY + 45);
  medalGrad.addColorStop(0, "#ffe891");
  medalGrad.addColorStop(0.5, "#d4a338");
  medalGrad.addColorStop(1, "#8e6515");
  ctx.fillStyle = medalGrad;
  ctx.beginPath();
  ctx.arc(centerX, medalY, 44, 0, Math.PI * 2);
  ctx.fill();

  // Inner Navy Circle
  ctx.fillStyle = "#082b59";
  ctx.beginPath();
  ctx.arc(centerX, medalY, 36, 0, Math.PI * 2);
  ctx.fill();

  // Stylized Anchor & Sonar Icon in Center
  ctx.strokeStyle = "#ffe891";
  ctx.fillStyle = "#ffe891";
  ctx.lineWidth = 3;
  ctx.beginPath();
  // Anchor ring & vertical staff
  ctx.arc(centerX, medalY - 14, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(centerX, medalY - 8);
  ctx.lineTo(centerX, medalY + 18);
  ctx.stroke();
  // Crossbar
  ctx.beginPath();
  ctx.moveTo(centerX - 12, medalY - 1);
  ctx.lineTo(centerX + 12, medalY - 1);
  ctx.stroke();
  // Fluke curve
  ctx.beginPath();
  ctx.arc(centerX, medalY + 6, 16, 0.2 * Math.PI, 0.8 * Math.PI, false);
  ctx.stroke();
  ctx.restore();

  // 5. Header English Subtitle
  ctx.save();
  ctx.fillStyle = "#155ea9";
  ctx.font = "800 20px 'Noto Sans TC', sans-serif";
  ctx.textAlign = "center";
  ctx.letterSpacing = "4px";
  ctx.fillText("REPUBLIC OF CHINA (TAIWAN) · UNDERWATER CULTURAL HERITAGE EXPLORATION", centerX, medalY + 80);
  ctx.restore();

  // 6. Header Titles
  ctx.save();
  ctx.textAlign = "center";

  // Main Activity Organization
  ctx.fillStyle = "#294d60";
  ctx.font = "800 36px 'Noto Sans TC', 'Microsoft JhengHei', sans-serif";
  ctx.fillText("臺灣水下文化資產探索隊・海底檔案解密行動", centerX, medalY + 140);

  // Certificate Type Heading
  ctx.fillStyle = "#082b59";
  ctx.font = "900 68px 'Noto Sans TC', 'Microsoft JhengHei', serif";
  ctx.fillText("考 驗 合 格 證 書", centerX, medalY + 225);

  // English Award Title
  ctx.fillStyle = "#c18d22";
  ctx.font = "800 22px 'Noto Sans TC', sans-serif";
  ctx.letterSpacing = "3px";
  ctx.fillText("CERTIFICATE OF COMPLETION & HONORARY INVESTIGATOR", centerX, medalY + 268);
  ctx.restore();

  // Decorative Golden Ribbon Divider with Center Diamond
  const divY = medalY + 300;
  ctx.save();
  ctx.strokeStyle = "#d4a338";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerX - 420, divY);
  ctx.lineTo(centerX - 35, divY);
  ctx.moveTo(centerX + 35, divY);
  ctx.lineTo(centerX + 420, divY);
  ctx.stroke();

  // Center diamond
  ctx.fillStyle = "#d4a338";
  ctx.beginPath();
  ctx.moveTo(centerX, divY - 9);
  ctx.lineTo(centerX + 15, divY);
  ctx.moveTo(centerX, divY + 9);
  ctx.lineTo(centerX - 15, divY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 7. Recipient Block
  ctx.save();
  ctx.textAlign = "center";

  // "茲證明學員"
  ctx.fillStyle = "#4a6775";
  ctx.font = "700 28px 'Noto Sans TC', 'Microsoft JhengHei', sans-serif";
  ctx.fillText("茲 證 明 學 員", centerX, divY + 55);

  // Student Name (Large, authoritative, prominent)
  const studentDisplayName = data.studentName?.trim() || "水下調查隊員";
  ctx.fillStyle = "#092e5c";
  ctx.font = "900 76px 'Noto Sans TC', 'Microsoft JhengHei', serif";
  ctx.fillText(studentDisplayName, centerX, divY + 145);

  // Subtle golden bracket underneath the name
  const nameWidth = ctx.measureText(studentDisplayName).width;
  ctx.strokeStyle = "#d4a338";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(centerX - nameWidth / 2 - 40, divY + 165);
  ctx.lineTo(centerX + nameWidth / 2 + 40, divY + 165);
  ctx.stroke();
  ctx.fillStyle = "#d4a338";
  ctx.beginPath();
  ctx.arc(centerX - nameWidth / 2 - 40, divY + 165, 4, 0, Math.PI * 2);
  ctx.arc(centerX + nameWidth / 2 + 40, divY + 165, 4, 0, Math.PI * 2);
  ctx.fill();

  // Team & Group Info
  const teamLabel = data.teamName ? `「${data.teamName}」` : "";
  const groupLabel = data.groupName ? `${data.groupName} ${teamLabel}` : "特遣調查小組";
  ctx.fillStyle = "#1e5b77";
  ctx.font = "700 30px 'Noto Sans TC', 'Microsoft JhengHei', sans-serif";
  ctx.fillText(`所屬小組：${groupLabel}`, centerX, divY + 220);
  ctx.restore();

  // 8. Citation Body Text
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "#1d3847";
  ctx.font = "500 24px 'Noto Sans TC', 'Microsoft JhengHei', sans-serif";

  const lineY = divY + 285;
  const citationLines = [
    "參與臺灣海域水下文化資產解密行動，展現團隊協作、科學探究與文化資產保存之崇高素養，",
    "憑藉敏銳觀察與科技儀器操作，圓滿破解六大深海檔案謎題：",
    "【水下影像偵察】・【沉船時間膠囊】・【水下考古探測】・【ROV海底定位】・【大清電報解密】・【文物鑑識通報】",
    "依據學習成效檢核全數合格，特授予「水下文化資產 榮譽守護調查員」之榮銜，以資表揚。",
  ];

  citationLines.forEach((text, idx) => {
    if (idx === 2) {
      ctx.font = "800 25px 'Noto Sans TC', 'Microsoft JhengHei', sans-serif";
      ctx.fillStyle = "#0c4468";
    } else if (idx === 3) {
      ctx.font = "700 25px 'Noto Sans TC', 'Microsoft JhengHei', sans-serif";
      ctx.fillStyle = "#082b59";
    } else {
      ctx.font = "500 24px 'Noto Sans TC', 'Microsoft JhengHei', sans-serif";
      ctx.fillStyle = "#1d3847";
    }
    ctx.fillText(text, centerX, lineY + idx * 42);
  });
  ctx.restore();

  // 9. Six Achievement Badges Horizontal Row
  const badgesY = lineY + 185;
  const badgeList = [
    { title: "影像偵察", frag: "影像座標", icon: "◉" },
    { title: "時間膠囊", frag: "蘇布倫號", icon: "◇" },
    { title: "考古工具", frag: "聲納探測", icon: "⌁" },
    { title: "ROV任務", frag: "海底定位", icon: "⊕" },
    { title: "電報解密", frag: "SOS譯碼", icon: "•••" },
    { title: "文物鑑識", frag: "廣丙艦證物", icon: "⬡" },
  ];

  const totalBadgesWidth = 1760;
  const badgeSpacing = totalBadgesWidth / (badgeList.length - 1);
  const startBadgeX = centerX - totalBadgesWidth / 2;

  badgeList.forEach((badge, idx) => {
    const bx = startBadgeX + idx * badgeSpacing;
    ctx.save();

    // Badge circle background
    ctx.fillStyle = "#f0f7f5";
    ctx.strokeStyle = "#c9dfd8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, badgesY, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner gold ring
    ctx.strokeStyle = "#d4a338";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(bx, badgesY, 28, 0, Math.PI * 2);
    ctx.stroke();

    // Icon in circle
    ctx.fillStyle = "#0e4b60";
    ctx.font = "800 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badge.icon, bx, badgesY - 2);

    // Text below badge
    ctx.fillStyle = "#082b59";
    ctx.font = "800 19px 'Noto Sans TC', sans-serif";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(badge.title, bx, badgesY + 54);

    // Small green checkmark tag
    ctx.fillStyle = "#277a52";
    ctx.font = "700 14px sans-serif";
    ctx.fillText("✓ 通過", bx, badgesY + 74);

    ctx.restore();
  });

  // 10. Official Footer Section (Verification + Official Red Chop + Date/Signature)
  const footerY = height - 290;

  // --- Left: Security Verification & Serial Number Block ---
  ctx.save();
  const leftBoxX = 140;
  const leftBoxY = footerY;
  const boxWidth = 620;
  const boxHeight = 175;

  ctx.fillStyle = "#f5faf8";
  ctx.strokeStyle = "#b9d4cd";
  ctx.lineWidth = 2;
  if (typeof anyCtx.roundRect === "function") {
    ctx.beginPath();
    anyCtx.roundRect.call(ctx, leftBoxX, leftBoxY, boxWidth, boxHeight, 14);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillRect(leftBoxX, leftBoxY, boxWidth, boxHeight);
    ctx.strokeRect(leftBoxX, leftBoxY, boxWidth, boxHeight);
  }

  // Label
  ctx.fillStyle = "#53707c";
  ctx.font = "800 16px 'Noto Sans TC', sans-serif";
  ctx.letterSpacing = "1px";
  ctx.fillText("證 書 查 驗 序 號  /  SERIAL NO.", leftBoxX + 24, leftBoxY + 36);

  // Serial Number (Prominent monospace)
  ctx.fillStyle = "#082b59";
  ctx.font = "900 27px 'Courier New', monospace";
  ctx.letterSpacing = "1.5px";
  ctx.fillText(data.serialNumber, leftBoxX + 24, leftBoxY + 76);

  // Barcode / verification deco strip
  ctx.fillStyle = "#2e7082";
  for (let b = 0; b < 42; b++) {
    const barW = (b * 7) % 5 === 0 ? 4 : (b * 3) % 2 === 0 ? 2.5 : 1.5;
    ctx.fillRect(leftBoxX + 24 + b * 13, leftBoxY + 95, barW, 24);
  }

  // Verification Tag
  ctx.fillStyle = "#1e7256";
  ctx.font = "700 15px 'Noto Sans TC', sans-serif";
  ctx.fillText("● 臺灣水下文化資產數位檔案庫登錄合格", leftBoxX + 24, leftBoxY + 150);
  ctx.restore();

  // --- Center: Traditional Official Red Stamp (朱文篆印) ---
  ctx.save();
  const stampX = centerX;
  const stampY = footerY + 85;

  // Slight tilt for authentic hand-stamped appearance (-2.5 degrees)
  ctx.translate(stampX, stampY);
  ctx.rotate((-2.5 * Math.PI) / 180);

  // Outer red circle
  ctx.strokeStyle = "#be2626";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 72, 0, Math.PI * 2);
  ctx.stroke();

  // Inner dashed circle
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, 64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Five-point star at top of seal
  ctx.fillStyle = "#be2626";
  ctx.font = "700 16px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★", 0, -48);

  // Circular text
  ctx.font = "800 14px 'Noto Sans TC', sans-serif";
  ctx.fillText("水下文化資產調查營隊", 0, -28);

  // Center Seal Characters (4 characters in 2x2 grid)
  ctx.font = "900 24px 'Noto Serif TC', 'Noto Sans TC', serif";
  ctx.fillText("檢核", 0, 4);
  ctx.fillText("合格", 0, 32);

  // Bottom seal text
  ctx.font = "700 11px sans-serif";
  ctx.letterSpacing = "2px";
  ctx.fillText("VERIFIED & PASSED", 0, 52);

  ctx.restore();

  // --- Right: Issue Date & Signatures Block ---
  ctx.save();
  const rightBoxX = width - 760;
  const rightBoxY = footerY;
  const rightBoxW = 620;

  ctx.fillStyle = "#f5faf8";
  ctx.strokeStyle = "#b9d4cd";
  ctx.lineWidth = 2;
  if (typeof anyCtx.roundRect === "function") {
    ctx.beginPath();
    anyCtx.roundRect.call(ctx, rightBoxX, rightBoxY, rightBoxW, boxHeight, 14);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillRect(rightBoxX, rightBoxY, rightBoxW, boxHeight);
    ctx.strokeRect(rightBoxX, rightBoxY, rightBoxW, boxHeight);
  }

  // Date
  ctx.fillStyle = "#53707c";
  ctx.font = "800 16px 'Noto Sans TC', sans-serif";
  ctx.fillText("頒 發 日 期  /  DATE ISSUED", rightBoxX + 24, rightBoxY + 36);

  const currentDate = new Date();
  const rocYear = currentDate.getFullYear() - 1911;
  const month = String(currentDate.getMonth() + 1).padStart(2, "0");
  const day = String(currentDate.getDate()).padStart(2, "0");
  const dateStr = `中華民國 ${rocYear} 年 ${month} 月 ${day} 日`;
  const dateAdStr = `（西元 ${currentDate.getFullYear()} 年 ${month} 月 ${day} 日）`;

  ctx.fillStyle = "#082b59";
  ctx.font = "800 21px 'Noto Sans TC', sans-serif";
  ctx.fillText(dateStr, rightBoxX + 24, rightBoxY + 68);

  ctx.fillStyle = "#657e8a";
  ctx.font = "500 16px 'Noto Sans TC', sans-serif";
  ctx.fillText(dateAdStr, rightBoxX + 24, rightBoxY + 94);

  // Issuing Authority & Signer
  ctx.strokeStyle = "#c5d7d3";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rightBoxX + 24, rightBoxY + 112);
  ctx.lineTo(rightBoxX + rightBoxW - 24, rightBoxY + 112);
  ctx.stroke();

  ctx.fillStyle = "#082b59";
  ctx.font = "800 17px 'Noto Sans TC', sans-serif";
  ctx.fillText("審定單位：水下文化資產探索教育委員會", rightBoxX + 24, rightBoxY + 138);

  ctx.fillStyle = "#53707c";
  ctx.font = "700 15px 'Noto Sans TC', sans-serif";
  ctx.fillText("特聘水下考古總召集人  簽署", rightBoxX + 24, rightBoxY + 160);

  ctx.restore();

  ctx.restore();
}
