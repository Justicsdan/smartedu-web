import { getClassOfDegree, type ProgrammeType } from '../utils/tertiaryGrading'

export interface PrintableResultRow {
  id: string | number;
  code: string;
  title: string;
  units: number;
  score: number | string | null | undefined;
  grade: string;
  gp: number;
  qp: number;
  ijmbPoints: number;
  remark?: string | null;
  isIjmb: boolean;
}

export interface PrintableSemesterBlock {
  key: string;
  name: string;
  isIjmb: boolean;
  gpa: number | null;
  units: number;
  ijmbPoints: number;
  rows: PrintableResultRow[];
}

export interface TertiaryResultSlipPayload {
  institutionName: string;
  institutionMotto?: string | null;
  institutionAddress?: string | null;
  institutionType?: string | null;
  logoUrl?: string | null;
  passportUrl?: string | null;
  watermarkText?: string | null;
  programmeType: ProgrammeType;
  studentName: string;
  matricNumber?: string | null;
  department?: string | null;
  level?: string | number | null;
  totalUnits: number;
  totalQP: number;
  totalIjmbPoints: number;
  blocks: PrintableSemesterBlock[];
}

interface DrawOp {
  raw: string;
}

interface InstitutionSpec {
  docTitle: string;
  termLabel: string;
  standingLabel: string;
  unitHeader: string;
  signatory: string;
  accentRgb: [number, number, number];
  bannerFillRgb: [number, number, number];
  bannerStrokeRgb: [number, number, number];
  bannerTextRgb: [number, number, number];
}

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 36;
const CONTENT_W = PAGE_W - MARGIN * 2;

function safeStr(v: unknown, fallback = 'N/A'): string {
  const s = String(v ?? '').trim();
  return s.length > 0 ? s : fallback;
}

function pdfText(v: unknown, fallback = ''): string {
  return safeStr(v, fallback)
    .replace(/[^\x20-\x7E]/g, '-')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function fitText(text: string, maxChars: number): string {
  const clean = safeStr(text, '');
  if (clean.length <= maxChars) return clean;
  return maxChars > 3 ? `${clean.slice(0, maxChars - 3)}...` : clean.slice(0, maxChars);
}

function getInstitutionSpec(rawType: string | null | undefined, programmeType: ProgrammeType): InstitutionSpec {
  if (programmeType === 'ijmb') {
    return {
      docTitle: 'IJMB STATEMENT OF SUBJECT RESULTS',
      termLabel: 'IJMB Subject Session',
      standingLabel: 'IJMB STANDING',
      unitHeader: 'Units',
      signatory: 'IJMB Coordinator / Examinations Officer',
      accentRgb: [0.298, 0.114, 0.584],
      bannerFillRgb: [0.961, 0.953, 1.0],
      bannerStrokeRgb: [0.867, 0.839, 0.996],
      bannerTextRgb: [0.231, 0.027, 0.392],
    };
  }

  const normalized = safeStr(rawType, 'university').toLowerCase().replace(/\s+/g, '_');
  switch (normalized) {
    case 'polytechnic':
      return {
        docTitle: 'POLYTECHNIC STATEMENT OF RESULTS',
        termLabel: 'Semester',
        standingLabel: 'CLASS / STANDING',
        unitHeader: 'CU',
        signatory: 'Registrar / Examinations Officer',
        accentRgb: [0.118, 0.251, 0.686],
        bannerFillRgb: [0.937, 0.965, 1.0],
        bannerStrokeRgb: [0.749, 0.859, 0.996],
        bannerTextRgb: [0.118, 0.227, 0.541],
      };
    case 'college_of_education':
      return {
        docTitle: 'NCE ACADEMIC RESULT STATEMENT',
        termLabel: 'Semester',
        standingLabel: 'NCE CLASSIFICATION',
        unitHeader: 'CU',
        signatory: 'Academic Secretary / Examinations Officer',
        accentRgb: [0.024, 0.467, 0.345],
        bannerFillRgb: [0.925, 0.992, 0.961],
        bannerStrokeRgb: [0.651, 0.945, 0.816],
        bannerTextRgb: [0.024, 0.373, 0.275],
      };
    case 'monotechnic':
      return {
        docTitle: 'DIPLOMA ACADEMIC RESULT SLIP',
        termLabel: 'Semester',
        standingLabel: 'DIPLOMA STANDING',
        unitHeader: 'CU',
        signatory: 'Registrar / Academic Registry',
        accentRgb: [0.122, 0.314, 0.475],
        bannerFillRgb: [0.941, 0.969, 0.988],
        bannerStrokeRgb: [0.776, 0.878, 0.949],
        bannerTextRgb: [0.098, 0.247, 0.376],
      };
    case 'nursing_school':
      return {
        docTitle: 'NURSING ACADEMIC RESULT STATEMENT',
        termLabel: 'Term / Block',
        standingLabel: 'ASSESSMENT STANDING',
        unitHeader: 'Hrs/CU',
        signatory: 'Principal / Head of Examinations',
        accentRgb: [0.706, 0.141, 0.267],
        bannerFillRgb: [0.996, 0.945, 0.957],
        bannerStrokeRgb: [0.992, 0.804, 0.835],
        bannerTextRgb: [0.533, 0.086, 0.192],
      };
    case 'university':
    default:
      return {
        docTitle: 'OFFICIAL UNIVERSITY ACADEMIC TRANSCRIPT SLIP',
        termLabel: 'Semester',
        standingLabel: 'CLASS OF DEGREE',
        unitHeader: 'CU',
        signatory: 'Registrar / Examinations Officer',
        accentRgb: [0.298, 0.114, 0.584],
        bannerFillRgb: [0.961, 0.953, 1.0],
        bannerStrokeRgb: [0.867, 0.839, 0.996],
        bannerTextRgb: [0.231, 0.027, 0.392],
      };
  }
}

function buildSlipFilename(payload: TertiaryResultSlipPayload): string {
  const idPart = (payload.matricNumber || payload.studentName || 'Student')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const typePart = safeStr(payload.institutionType || payload.programmeType, 'RESULT')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_');
  return `Result_Slip_${idPart || 'Student'}_${typePart}.pdf`;
}

function toPdfY(topY: number): number {
  return PAGE_H - topY;
}

function addRect(
  ops: DrawOp[],
  x: number,
  topY: number,
  w: number,
  h: number,
  opts: { fill?: [number, number, number]; stroke?: [number, number, number]; lineWidth?: number }
): void {
  const yBottom = PAGE_H - (topY + h);
  const lw = opts.lineWidth ?? 0.8;
  const rectPath = `${x.toFixed(1)} ${yBottom.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re`;
  if (opts.fill) {
    ops.push({
      raw: [
        'q',
        `${opts.fill[0].toFixed(3)} ${opts.fill[1].toFixed(3)} ${opts.fill[2].toFixed(3)} rg`,
        rectPath,
        'f',
        'Q',
      ].join('\n'),
    });
  }
  if (opts.stroke) {
    ops.push({
      raw: [
        'q',
        `${lw} w`,
        `${opts.stroke[0].toFixed(3)} ${opts.stroke[1].toFixed(3)} ${opts.stroke[2].toFixed(3)} RG`,
        rectPath,
        'S',
        'Q',
      ].join('\n'),
    });
  }
}

function addLine(
  ops: DrawOp[],
  x1: number,
  topY1: number,
  x2: number,
  topY2: number,
  stroke: [number, number, number] = [0.796, 0.835, 0.882],
  lineWidth = 0.6
): void {
  ops.push({
    raw: [
      'q',
      `${lineWidth} w`,
      `${stroke[0].toFixed(3)} ${stroke[1].toFixed(3)} ${stroke[2].toFixed(3)} RG`,
      `${x1.toFixed(1)} ${toPdfY(topY1).toFixed(1)} m ${x2.toFixed(1)} ${toPdfY(topY2).toFixed(1)} l S`,
      'Q',
    ].join('\n'),
  });
}

function addText(
  ops: DrawOp[],
  text: string,
  x: number,
  topY: number,
  opts: {
    size?: number;
    bold?: boolean;
    color?: [number, number, number];
    align?: 'left' | 'center' | 'right';
  } = {}
): void {
  const size = opts.size ?? 8.5;
  const font = opts.bold ? '/F2' : '/F1';
  const [r, g, b] = opts.color ?? [0.059, 0.09, 0.165];
  const escaped = pdfText(text, '');
  const approxW = escaped.length * size * 0.48;
  let drawX = x;
  if (opts.align === 'center') drawX = x - approxW / 2;
  else if (opts.align === 'right') drawX = x - approxW;

  ops.push({
    raw: [
      'BT',
      `${font} ${size} Tf`,
      `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`,
      `${Math.max(MARGIN, drawX).toFixed(1)} ${toPdfY(topY).toFixed(1)} Td`,
      `(${escaped}) Tj`,
      'ET',
    ].join('\n'),
  });
}

function assemblePdf(pagesOps: DrawOp[][]): Uint8Array {
  const pageCount = pagesOps.length;
  const pageIds = pagesOps.map((_, idx) => 4 + idx * 2);
  const contentIds = pagesOps.map((_, idx) => 5 + idx * 2);

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`,
    '3 0 obj\n<< /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> /F2 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> >> >>\nendobj\n',
  ];

  for (let i = 0; i < pageCount; i++) {
    const stream = pagesOps[i].map((o) => o.raw).join('\n');
    objects.push(
      `${pageIds[i]} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources 3 0 R /Contents ${contentIds[i]} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentIds[i]} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function drawWatermark(ops: DrawOp[], wmLabel: string): void {
  const label = pdfText(fitText(wmLabel.toUpperCase(), 24), 'ACADEMIC RESULT SLIP');
  const fontSize = 18;
  const approxWidth = label.length * fontSize * 0.52;
  const centerX = PAGE_W / 2 - (approxWidth * 0.866) / 2;
  const centerY = PAGE_H / 2 - (approxWidth * 0.5) / 2;
  ops.push({
    raw: [
      'q',
      '0.945 0.935 0.975 rg',
      `BT /F2 ${fontSize} Tf 0.866 0.5 -0.5 0.866 ${centerX.toFixed(1)} ${centerY.toFixed(1)} Tm`,
      `(${label}) Tj`,
      'ET',
      'Q',
    ].join('\n'),
  });
}

export async function printTertiaryResultSlip(payload: TertiaryResultSlipPayload): Promise<void> {
  const schoolName = safeStr(payload.institutionName, 'Tertiary Institution');
  const schoolType = safeStr(payload.institutionType, 'university');
  const spec = getInstitutionSpec(schoolType, payload.programmeType);
  const wmText = safeStr(payload.watermarkText, schoolName);
  const isIjmb = payload.programmeType === 'ijmb';

  const pages: DrawOp[][] = [[]];
  let ops = pages[0];
  drawWatermark(ops, wmText);

  // Top accent bar
  addRect(ops, MARGIN, 28, CONTENT_W, 5, { fill: spec.accentRgb });

  // Logo frame (top-left)
  const logoSize = 54;
  const logoTop = 42;
  addRect(ops, MARGIN, logoTop, logoSize, logoSize, {
    fill: [0.973, 0.98, 0.988],
    stroke: [0.580, 0.640, 0.720],
    lineWidth: 0.75,
  });
  addText(ops, 'SCHOOL', MARGIN + logoSize / 2, logoTop + 24, {
    size: 7.5,
    bold: true,
    color: [0.392, 0.455, 0.545],
    align: 'center',
  });
  addText(ops, 'LOGO', MARGIN + logoSize / 2, logoTop + 34, {
    size: 7.5,
    bold: true,
    color: [0.392, 0.455, 0.545],
    align: 'center',
  });

  // Institution header text
  const centerX = MARGIN + logoSize + 12 + (CONTENT_W - logoSize - 12) / 2;
  addText(ops, fitText(schoolName.toUpperCase(), 48), centerX, 55, {
    size: 13.5,
    bold: true,
    color: spec.accentRgb,
    align: 'center',
  });

  let y = 71;
  if (payload.institutionMotto) {
    addText(ops, fitText(`"${payload.institutionMotto}"`, 64), centerX, y, {
      size: 8.5,
      color: [0.278, 0.333, 0.412],
      align: 'center',
    });
    y += 12;
  }
  if (payload.institutionAddress) {
    addText(ops, fitText(payload.institutionAddress, 72), centerX, y, {
      size: 8,
      color: [0.392, 0.455, 0.545],
      align: 'center',
    });
    y += 12;
  }

  // Document banner
  const bannerTop = Math.max(106, y + 4);
  addRect(ops, MARGIN, bannerTop, CONTENT_W, 20, {
    fill: spec.bannerFillRgb,
    stroke: spec.bannerStrokeRgb,
    lineWidth: 0.6,
  });
  addText(ops, spec.docTitle, MARGIN + CONTENT_W / 2, bannerTop + 13, {
    size: 9.5,
    bold: true,
    color: spec.bannerTextRgb,
    align: 'center',
  });

  // Passport box + Student Bio Grid
  const bioTop = bannerTop + 28;
  const passW = 64;
  const passH = 74;
  addRect(ops, MARGIN, bioTop, passW, passH, {
    fill: [0.973, 0.98, 0.988],
    stroke: [0.580, 0.640, 0.720],
    lineWidth: 0.75,
  });
  addText(ops, 'PASSPORT', MARGIN + passW / 2, bioTop + 34, {
    size: 7.5,
    bold: true,
    color: [0.392, 0.455, 0.545],
    align: 'center',
  });
  addText(ops, 'PHOTO', MARGIN + passW / 2, bioTop + 44, {
    size: 7.5,
    bold: true,
    color: [0.392, 0.455, 0.545],
    align: 'center',
  });

  const gridX = MARGIN + passW + 10;
  const gridW = CONTENT_W - passW - 10;
  const rowH = passH / 3;
  const c1W = 74;
  const c2W = gridW * 0.5 - c1W;
  const c3W = 66;
  const c4W = gridW - c1W - c2W - c3W;

  const bioRows = [
    ['Student Name', fitText(payload.studentName, 24), 'Matric No.', fitText(payload.matricNumber || 'N/A', 18)],
    ['Department', fitText(payload.department || 'N/A', 24), 'Level', payload.level ? `${payload.level} Level` : 'N/A'],
    ['Programme', payload.programmeType.toUpperCase(), 'Institution', fitText(schoolType.replace(/_/g, ' ').toUpperCase(), 16)],
  ];

  bioRows.forEach((r, idx) => {
    const ry = bioTop + idx * rowH;
    const xCols = [gridX, gridX + c1W, gridX + c1W + c2W, gridX + c1W + c2W + c3W];
    const wCols = [c1W, c2W, c3W, c4W];
    r.forEach((cell, cIdx) => {
      addRect(ops, xCols[cIdx], ry, wCols[cIdx], rowH, {
        fill: cIdx === 0 || cIdx === 2 ? [0.973, 0.98, 0.988] : [1, 1, 1],
        stroke: [0.580, 0.640, 0.720],
        lineWidth: 0.5,
      });
      addText(ops, cell, xCols[cIdx] + 5, ry + rowH / 2 + 3, {
        size: 8,
        bold: cIdx === 0 || cIdx === 2 || (idx === 0 && cIdx === 1),
        color: cIdx === 0 || cIdx === 2 ? [0.2, 0.255, 0.333] : [0.059, 0.09, 0.165],
      });
    });
  });

  y = bioTop + passH + 16;

  // Semester / Subject Blocks
  if (!payload.blocks || payload.blocks.length === 0) {
    addRect(ops, MARGIN, y, CONTENT_W, 28, {
      fill: [0.973, 0.98, 0.988],
      stroke: [0.580, 0.640, 0.720],
      lineWidth: 0.6,
    });
    addText(
      ops,
      'No published course or subject result records available for this student yet.',
      MARGIN + CONTENT_W / 2,
      y + 17,
      { size: 8.5, color: [0.392, 0.455, 0.545], align: 'center' }
    );
    y += 40;
  } else {
    for (const block of payload.blocks) {
      const tableRowH = 17;
      const headerH = 18;
      const blockHeaderH = 18;
      const minNeeded = blockHeaderH + headerH + Math.min(block.rows.length, 2) * tableRowH + 24;

      if (y + minNeeded > PAGE_H - 72) {
        pages.push([]);
        ops = pages[pages.length - 1];
        drawWatermark(ops, wmText);
        y = 36;
      }

      addRect(ops, MARGIN, y, CONTENT_W, blockHeaderH, {
        fill: spec.bannerFillRgb,
        stroke: spec.bannerStrokeRgb,
        lineWidth: 0.5,
      });
      addText(ops, fitText(safeStr(block.name, spec.termLabel), 42), MARGIN + 6, y + 12, {
        size: 8.5,
        bold: true,
        color: spec.bannerTextRgb,
      });
      const rightSummary = block.isIjmb
        ? `IJMB Points: ${block.ijmbPoints} | Subjects: ${block.rows.length}`
        : `${block.gpa != null ? `GPA: ${block.gpa.toFixed(2)}` : 'GPA: N/A'} | ${spec.unitHeader}: ${block.units}`;
      addText(ops, rightSummary, MARGIN + CONTENT_W - 6, y + 12, {
        size: 8,
        bold: true,
        color: spec.bannerTextRgb,
        align: 'right',
      });
      y += blockHeaderH;

      const cols = block.isIjmb
        ? [
            { label: 'S/N', w: 32, align: 'center' as const },
            { label: 'Code', w: 68, align: 'left' as const },
            { label: 'Subject', w: CONTENT_W - 32 - 68 - 46 - 46 - 54 - 75, align: 'left' as const },
            { label: 'Score', w: 46, align: 'center' as const },
            { label: 'Grade', w: 46, align: 'center' as const },
            { label: 'Pts', w: 54, align: 'center' as const },
            { label: 'Remark', w: 75, align: 'left' as const },
          ]
        : [
            { label: 'S/N', w: 32, align: 'center' as const },
            { label: 'Code', w: 68, align: 'left' as const },
            { label: 'Course Title', w: CONTENT_W - 32 - 68 - 42 - 46 - 46 - 44 - 46, align: 'left' as const },
            { label: spec.unitHeader, w: 42, align: 'center' as const },
            { label: 'Score', w: 46, align: 'center' as const },
            { label: 'Grade', w: 46, align: 'center' as const },
            { label: 'GP', w: 44, align: 'center' as const },
            { label: 'QP', w: 46, align: 'center' as const },
          ];

      let cx = MARGIN;
      for (const col of cols) {
        addRect(ops, cx, y, col.w, headerH, {
          fill: spec.accentRgb,
          stroke: spec.accentRgb,
          lineWidth: 0.5,
        });
        addText(ops, col.label, col.align === 'center' ? cx + col.w / 2 : cx + 5, y + 12, {
          size: 7.5,
          bold: true,
          color: [1, 1, 1],
          align: col.align,
        });
        cx += col.w;
      }
      y += headerH;

      block.rows.forEach((r, idx) => {
        if (y + tableRowH > PAGE_H - 72) {
          pages.push([]);
          ops = pages[pages.length - 1];
          drawWatermark(ops, wmText);
          y = 36;
        }

        const cells = block.isIjmb
          ? [
              String(idx + 1),
              fitText(r.code, 12),
              fitText(r.title, 34),
              String(r.score ?? '-'),
              safeStr(r.grade, '-'),
              String(r.ijmbPoints ?? 0),
              fitText(r.remark || '-', 14),
            ]
          : [
              String(idx + 1),
              fitText(r.code, 12),
              fitText(r.title, 36),
              String(r.units ?? 0),
              String(r.score ?? '-'),
              safeStr(r.grade, '-'),
              Number(r.gp || 0).toFixed(2),
              Number(r.qp || 0).toFixed(2),
            ];

        const bg: [number, number, number] = idx % 2 === 1 ? [0.98, 0.98, 1.0] : [1, 1, 1];
        let rx = MARGIN;
        cells.forEach((val, cIdx) => {
          const col = cols[cIdx];
          addRect(ops, rx, y, col.w, tableRowH, {
            fill: bg,
            stroke: [0.580, 0.640, 0.720],
            lineWidth: 0.4,
          });
          addText(ops, val, col.align === 'center' ? rx + col.w / 2 : rx + 5, y + 11.5, {
            size: 8,
            bold: cIdx === 1 || cIdx === 5,
            color: [0.059, 0.09, 0.165],
            align: col.align,
          });
          rx += col.w;
        });
        y += tableRowH;
      });

      y += 14;
    }
  }

  // Summary Boxes
  if (y + 52 > PAGE_H - 48) {
    pages.push([]);
    ops = pages[pages.length - 1];
    drawWatermark(ops, wmText);
    y = 36;
  }

  const cgpa = payload.totalUnits > 0 ? payload.totalQP / payload.totalUnits : 0;
  const standing = payload.totalUnits > 0 ? getClassOfDegree(schoolType, cgpa, 'degree') : 'N/A';

  const summaryCards = isIjmb
    ? [
        { label: 'TOTAL IJMB POINTS', value: String(payload.totalIjmbPoints) },
        { label: 'SESSION BLOCKS', value: String(payload.blocks.length) },
        { label: spec.standingLabel, value: 'IJMB Programme' },
      ]
    : [
        { label: `TOTAL ${spec.unitHeader.toUpperCase()}`, value: String(payload.totalUnits) },
        { label: 'TOTAL QUALITY PTS', value: Number(payload.totalQP || 0).toFixed(2) },
        { label: 'CUMULATIVE CGPA', value: cgpa.toFixed(2) },
        { label: spec.standingLabel, value: standing },
      ];

  const gap = 8;
  const boxW = (CONTENT_W - gap * (summaryCards.length - 1)) / summaryCards.length;
  const boxH = 38;

  summaryCards.forEach((card, idx) => {
    const bx = MARGIN + idx * (boxW + gap);
    addRect(ops, bx, y, boxW, boxH, {
      fill: [0.973, 0.98, 0.988],
      stroke: [0.580, 0.640, 0.720],
      lineWidth: 0.6,
    });
    addText(ops, card.label, bx + 7, y + 12, {
      size: 7,
      bold: true,
      color: [0.392, 0.455, 0.545],
    });
    addText(ops, fitText(card.value, 22), bx + 7, y + 28, {
      size: card.label === spec.standingLabel ? 9 : 12,
      bold: true,
      color: [0.059, 0.09, 0.165],
    });
  });

  // Footer & Signatory on final page
  const footTop = Math.max(y + boxH + 26, PAGE_H - 66);
  addLine(ops, MARGIN, footTop - 8, PAGE_W - MARGIN, footTop - 8, [0.886, 0.91, 0.941], 0.6);
  addText(ops, `Generated: ${new Date().toLocaleString()}`, MARGIN, footTop + 4, {
    size: 7.5,
    color: [0.392, 0.455, 0.545],
  });
  addText(
    ops,
    'Provisional academic statement - subject to official registry verification.',
    MARGIN,
    footTop + 15,
    { size: 7.5, color: [0.392, 0.455, 0.545] }
  );

  const sigX1 = PAGE_W - MARGIN - 175;
  const sigX2 = PAGE_W - MARGIN;
  addLine(ops, sigX1, footTop + 4, sigX2, footTop + 4, [0.278, 0.333, 0.412], 0.6);
  addText(ops, spec.signatory, (sigX1 + sigX2) / 2, footTop + 15, {
    size: 7.5,
    bold: true,
    color: [0.278, 0.333, 0.412],
    align: 'center',
  });

  const pdfBytes = assemblePdf(pages);
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildSlipFilename(payload);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
