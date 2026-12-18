import { getClassOfDegree, type ProgrammeType } from '../utils/tertiaryGrading'

export interface PrintableResultRow {
  id: string | number
  code: string
  title: string
  units: number
  score: number | string | null | undefined
  grade: string
  gp: number
  qp: number
  ijmbPoints: number
  remark?: string | null
  isIjmb: boolean
}

export interface PrintableSemesterBlock {
  key: string
  name: string
  isIjmb: boolean
  gpa: number | null
  units: number
  ijmbPoints: number
  rows: PrintableResultRow[]
}

export interface TertiaryResultSlipPayload {
  institutionName: string
  institutionMotto?: string | null
  institutionAddress?: string | null
  institutionType?: string | null
  logoUrl?: string | null
  passportUrl?: string | null
  watermarkText?: string | null
  programmeType: ProgrammeType
  studentName: string
  matricNumber?: string | null
  faculty?: string | null
  department?: string | null
  level?: string | number | null
  sessionName?: string | null
  totalUnits: number
  totalQP: number
  totalIjmbPoints: number
  blocks: PrintableSemesterBlock[]
}

interface InstitutionSpec {
  docTitle: string
  termLabel: string
  standingLabel: string
  unitHeader: string
  signatory: string
  accent: string
  accentDark: string
  bannerBg: string
  bannerBorder: string
  bannerText: string
  gradient: string
}

function safeStr(v: unknown, fallback = 'N/A'): string {
  const s = String(v ?? '').trim()
  return s.length > 0 ? s : fallback
}

function fitText(text: string, maxChars: number): string {
  const clean = safeStr(text, '')
  if (clean.length <= maxChars) return clean
  return maxChars > 3 ? `${clean.slice(0, maxChars - 3)}...` : clean.slice(0, maxChars)
}

function getInstitutionSpec(rawType: string | null | undefined, programmeType: ProgrammeType): InstitutionSpec {
  if (programmeType === 'ijmb') {
    return {
      docTitle: 'IJMB STATEMENT OF SUBJECT RESULTS',
      termLabel: 'IJMB Subject Session',
      standingLabel: 'IJMB STANDING',
      unitHeader: 'Units',
      signatory: 'IJMB Coordinator / Examinations Officer',
      accent: '#4c1d95',
      accentDark: '#2e1065',
      bannerBg: '#f5f3ff',
      bannerBorder: '#ddd6fe',
      bannerText: '#3b0764',
      gradient: 'linear-gradient(90deg, #4c1d95 0%, #7c3aed 50%, #a855f7 100%)',
    }
  }
  const normalized = safeStr(rawType, 'university').toLowerCase().replace(/\s+/g, '_')
  switch (normalized) {
    case 'polytechnic':
      return {
        docTitle: 'POLYTECHNIC STATEMENT OF RESULTS',
        termLabel: 'Semester',
        standingLabel: 'CLASS / STANDING',
        unitHeader: 'CU',
        signatory: 'Registrar / Examinations Officer',
        accent: '#1e40af',
        accentDark: '#1e3a8a',
        bannerBg: '#eff6ff',
        bannerBorder: '#bfdbfe',
        bannerText: '#1e3a8a',
        gradient: 'linear-gradient(90deg, #1e40af 0%, #2563eb 50%, #60a5fa 100%)',
      }
    case 'college_of_education':
      return {
        docTitle: 'NCE ACADEMIC RESULT STATEMENT',
        termLabel: 'Semester',
        standingLabel: 'NCE CLASSIFICATION',
        unitHeader: 'CU',
        signatory: 'Academic Secretary / Examinations Officer',
        accent: '#065f46',
        accentDark: '#064e3b',
        bannerBg: '#ecfdf5',
        bannerBorder: '#a7f3d0',
        bannerText: '#064e3b',
        gradient: 'linear-gradient(90deg, #065f46 0%, #10b981 50%, #34d399 100%)',
      }
    case 'monotechnic':
      return {
        docTitle: 'DIPLOMA ACADEMIC RESULT SLIP',
        termLabel: 'Semester',
        standingLabel: 'DIPLOMA STANDING',
        unitHeader: 'CU',
        signatory: 'Registrar / Academic Registry',
        accent: '#1e3a5f',
        accentDark: '#172a4a',
        bannerBg: '#f0f7ff',
        bannerBorder: '#c6d9f0',
        bannerText: '#183052',
        gradient: 'linear-gradient(90deg, #1e3a5f 0%, #2d5a87 50%, #4a8bbf 100%)',
      }
    case 'nursing_school':
      return {
        docTitle: 'NURSING ACADEMIC RESULT STATEMENT',
        termLabel: 'Term / Block',
        standingLabel: 'ASSESSMENT STANDING',
        unitHeader: 'Hrs/CU',
        signatory: 'Principal / Head of Examinations',
        accent: '#b4234b',
        accentDark: '#881337',
        bannerBg: '#fff1f2',
        bannerBorder: '#fecdd3',
        bannerText: '#881337',
        gradient: 'linear-gradient(90deg, #881337 0%, #e11d48 50%, #fb7185 100%)',
      }
    case 'university':
    default:
      return {
        docTitle: 'OFFICIAL UNIVERSITY ACADEMIC TRANSCRIPT SLIP',
        termLabel: 'Semester',
        standingLabel: 'CLASS OF DEGREE',
        unitHeader: 'CU',
        signatory: 'Registrar / Examinations Officer',
        accent: '#4c1d95',
        accentDark: '#1e3a8a',
        bannerBg: '#f5f3ff',
        bannerBorder: '#ddd6fe',
        bannerText: '#3b0764',
        gradient: 'linear-gradient(90deg, #1e3a8a 0%, #4c1d95 50%, #7c3aed 100%)',
      }
  }
}

function buildSlipFilename(payload: TertiaryResultSlipPayload): string {
  const idPart = (payload.matricNumber || payload.studentName || 'Student')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
  const typePart = safeStr(payload.institutionType || payload.programmeType, 'RESULT')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
  return `Result_Slip_${idPart || 'Student'}_${typePart}.pdf`
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function printTertiaryResultSlip(payload: TertiaryResultSlipPayload): Promise<void> {
  const schoolName = safeStr(payload.institutionName, 'Tertiary Institution')
  const schoolType = safeStr(payload.institutionType, 'university')
  const spec = getInstitutionSpec(schoolType, payload.programmeType)
  const isIjmb = payload.programmeType === 'ijmb'

  const cgpa = payload.totalUnits > 0 ? payload.totalQP / payload.totalUnits : 0
  const standing = payload.totalUnits > 0 ? getClassOfDegree(schoolType, cgpa, 'degree') : 'N/A'

  const logoHtml = payload.logoUrl
    ? `<img src="${payload.logoUrl}" alt="Logo" style="width:78px;height:78px;object-fit:contain;border-radius:14px;background:white;box-shadow:0 4px 16px rgba(0,0,0,0.08);border:1px solid #e2e8f0;padding:4px;" />`
    : `<div style="width:78px;height:78px;border-radius:14px;background:linear-gradient(135deg,#f8fafc,#f1f5f9);border:1.5px dashed #cbd5e1;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:2px;"><span style="font-size:10px;font-weight:800;color:#94a3b8;letter-spacing:0.5px;">SCHOOL</span><span style="font-size:10px;font-weight:800;color:#94a3b8;">LOGO</span></div>`

  const passportHtml = payload.passportUrl
    ? `<div style="position:relative;"><img src="${payload.passportUrl}" alt="Passport" style="width:104px;height:126px;object-fit:cover;border-radius:12px;border:2.5px solid ${spec.accent};box-shadow:0 10px 24px rgba(0,0,0,0.16);" /><div style="position:absolute;bottom:-6px;left:50%;transform:translateX(-50%);background:${spec.accent};color:white;font-size:7px;font-weight:800;padding:2px 8px;border-radius:999px;letter-spacing:0.5px;white-space:nowrap;">PASSPORT</div></div>`
    : `<div style="width:104px;height:126px;border-radius:12px;background:linear-gradient(135deg,#f8fafc,#eef2ff);border:1.5px dashed #cbd5e1;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:3px;"><span style="font-size:22px;">🪪</span><span style="font-size:9px;font-weight:800;color:#94a3b8;">NO PHOTO</span></div>`

  const watermarkHtml = payload.logoUrl
    ? `<div style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:600px;height:600px;opacity:0.07;pointer-events:none;z-index:0;display:flex;align-items:center;justify-content:center;"><img src="${payload.logoUrl}" style="width:100%;height:100%;object-fit:contain;" /></div>`
    : `<div style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-32deg);font-size:44px;font-weight:900;color:${spec.accent};opacity:0.05;pointer-events:none;z-index:0;letter-spacing:10px;white-space:nowrap;">${escapeHtml((payload.watermarkText || schoolName).toUpperCase())}</div>`

  const facultyVal = payload.faculty ? fitText(payload.faculty, 28) : 'N/A'
  const deptVal = payload.department ? fitText(payload.department, 28) : 'N/A'
  const sessionVal = payload.sessionName ? fitText(payload.sessionName, 40) : null

  const bioGridHtml = `
    <div style="border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;background:white;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
      <div style="display:grid;grid-template-columns:92px 1fr 92px 1fr;gap:0;">
        <div style="padding:10px 10px;background:#f8fafc;font-size:10px;font-weight:800;color:#475569;letter-spacing:0.4px;border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">STUDENT NAME</div>
        <div style="padding:10px 10px;background:white;font-size:11px;font-weight:800;color:#0f172a;border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">${escapeHtml(fitText(payload.studentName, 32))}</div>
        <div style="padding:10px 10px;background:#f8fafc;font-size:10px;font-weight:800;color:#475569;letter-spacing:0.4px;border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">MATRIC NO</div>
        <div style="padding:10px 10px;background:white;font-size:11px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${escapeHtml(fitText(payload.matricNumber || 'N/A', 22))}</div>
        
        <div style="padding:10px 10px;background:#f8fafc;font-size:10px;font-weight:800;color:#475569;letter-spacing:0.4px;border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">FACULTY</div>
        <div style="padding:10px 10px;background:white;font-size:11px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">${escapeHtml(facultyVal)}</div>
        <div style="padding:10px 10px;background:#f8fafc;font-size:10px;font-weight:800;color:#475569;letter-spacing:0.4px;border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">DEPARTMENT</div>
        <div style="padding:10px 10px;background:white;font-size:11px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${escapeHtml(deptVal)}</div>
        
        <div style="padding:10px 10px;background:#f8fafc;font-size:10px;font-weight:800;color:#475569;letter-spacing:0.4px;border-bottom:${sessionVal ? '1px solid #e2e8f0' : 'none'};border-right:1px solid #e2e8f0;">LEVEL</div>
        <div style="padding:10px 10px;background:white;font-size:11px;font-weight:600;color:#0f172a;border-bottom:${sessionVal ? '1px solid #e2e8f0' : 'none'};border-right:1px solid #e2e8f0;">${escapeHtml(payload.level ? `${payload.level} Level` : 'N/A')}</div>
        <div style="padding:10px 10px;background:#f8fafc;font-size:10px;font-weight:800;color:#475569;letter-spacing:0.4px;border-bottom:${sessionVal ? '1px solid #e2e8f0' : 'none'};border-right:1px solid #e2e8f0;">PROGRAMME</div>
        <div style="padding:10px 10px;background:white;font-size:11px;font-weight:600;color:#0f172a;text-transform:uppercase;border-bottom:${sessionVal ? '1px solid #e2e8f0' : 'none'};">${escapeHtml(payload.programmeType)}</div>
        ${sessionVal ? `
        <div style="padding:10px 10px;background:#f8fafc;font-size:10px;font-weight:800;color:#475569;letter-spacing:0.4px;border-right:1px solid #e2e8f0;">SESSION</div>
        <div style="padding:10px 10px;background:white;font-size:11px;font-weight:600;color:#0f172a;grid-column:span 3;">${escapeHtml(sessionVal)}</div>
        ` : ``}
      </div>
    </div>
  `

  let blocksHtml = ''
  if (!payload.blocks || payload.blocks.length === 0) {
    blocksHtml = `
      <div style="border:1.5px dashed #cbd5e1;border-radius:14px;padding:32px 20px;text-align:center;background:linear-gradient(135deg,#f8fafc,#f5f3ff);margin-top:18px;">
        <div style="width:48px;height:48px;border-radius:12px;background:white;border:1px solid #e2e8f0;display:flex;align-items:center;justify-content:center;margin:0 auto 12px auto;box-shadow:0 4px 12px rgba(0,0,0,0.05);font-size:22px;">📄</div>
        <p style="font-size:13px;font-weight:700;color:#334155;margin:0 0 4px 0;">No published results yet</p>
        <p style="font-size:11px;color:#64748b;margin:0;">Course results will appear here once published by the Examinations Office</p>
      </div>
    `
  } else {
    for (const block of payload.blocks) {
      const gpaLabel = block.isIjmb ? `IJMB Points: ${block.ijmbPoints} | Subjects: ${block.rows.length}` : `${block.gpa != null ? `GPA: ${block.gpa.toFixed(2)}` : 'GPA: N/A'} | ${spec.unitHeader}: ${block.units}`
      const colsHeader = block.isIjmb
        ? `<tr>
            <th style="width:42px;">S/N</th>
            <th style="width:82px;">Code</th>
            <th style="text-align:left;">Subject</th>
            <th style="width:62px;">Score</th>
            <th style="width:62px;">Grade</th>
            <th style="width:52px;">Pts</th>
            <th style="width:96px;text-align:left;">Remark</th>
          </tr>`
        : `<tr>
            <th style="width:42px;">S/N</th>
            <th style="width:82px;">Code</th>
            <th style="text-align:left;">Course Title</th>
            <th style="width:48px;">${spec.unitHeader}</th>
            <th style="width:58px;">Score</th>
            <th style="width:58px;">Grade</th>
            <th style="width:48px;">GP</th>
            <th style="width:52px;">QP</th>
          </tr>`

      const rowsHtml = block.rows
        .map((r, idx) => {
          const bg = idx % 2 === 0 ? 'white' : '#f8fafc'
          const cells = block.isIjmb
            ? `
              <td style="text-align:center;">${idx + 1}</td>
              <td style="font-weight:700;color:${spec.accentDark};">${escapeHtml(fitText(r.code, 14))}</td>
              <td style="text-align:left;">${escapeHtml(fitText(r.title, 42))}</td>
              <td style="text-align:center;font-weight:600;">${escapeHtml(String(r.score ?? '-'))}</td>
              <td style="text-align:center;"><span style="display:inline-block;padding:2px 8px;border-radius:999px;background:${spec.bannerBg};border:1px solid ${spec.bannerBorder};color:${spec.bannerText};font-weight:800;font-size:10px;">${escapeHtml(r.grade || '-')}</span></td>
              <td style="text-align:center;font-weight:700;">${r.ijmbPoints ?? 0}</td>
              <td style="text-align:left;color:#475569;">${escapeHtml(fitText(r.remark || '-', 18))}</td>
            `
            : `
              <td style="text-align:center;color:#64748b;">${idx + 1}</td>
              <td style="font-weight:700;color:${spec.accentDark};">${escapeHtml(fitText(r.code, 14))}</td>
              <td style="text-align:left;font-weight:500;">${escapeHtml(fitText(r.title, 44))}</td>
              <td style="text-align:center;">${r.units ?? 0}</td>
              <td style="text-align:center;font-weight:600;">${escapeHtml(String(r.score ?? '-'))}</td>
              <td style="text-align:center;"><span style="display:inline-block;padding:2px 8px;border-radius:999px;background:${spec.bannerBg};border:1px solid ${spec.bannerBorder};color:${spec.bannerText};font-weight:800;font-size:10px;">${escapeHtml(r.grade || '-')}</span></td>
              <td style="text-align:center;">${Number(r.gp || 0).toFixed(2)}</td>
              <td style="text-align:center;font-weight:700;">${Number(r.qp || 0).toFixed(2)}</td>
            `
          return `<tr style="background:${bg};">${cells}</tr>`
        })
        .join('')

      blocksHtml += `
        <div style="margin-top:20px;page-break-inside:avoid;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:11px 14px;background:linear-gradient(90deg,${spec.bannerBg},white);border-bottom:1px solid ${spec.bannerBorder};">
            <span style="font-size:11px;font-weight:900;color:${spec.bannerText};letter-spacing:0.3px;">${escapeHtml(fitText(block.name, 55))}</span>
            <span style="font-size:10px;font-weight:700;color:${spec.accent};background:white;border:1px solid ${spec.bannerBorder};padding:3px 10px;border-radius:999px;">${escapeHtml(gpaLabel)}</span>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:11px;">
            <thead style="background:${spec.accent};color:white;">
              ${colsHeader}
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      `
    }
  }

  const summaryCards = isIjmb
    ? [
        { label: 'TOTAL IJMB POINTS', value: String(payload.totalIjmbPoints), color: spec.accent },
        { label: 'SESSION BLOCKS', value: String(payload.blocks.length), color: '#334155' },
        { label: spec.standingLabel, value: 'IJMB Programme', color: spec.accentDark, small: true },
      ]
    : [
        { label: `TOTAL ${spec.unitHeader}`, value: String(payload.totalUnits), color: spec.accent },
        { label: 'TOTAL QUALITY PTS', value: Number(payload.totalQP || 0).toFixed(2), color: '#0f172a' },
        { label: 'CUMULATIVE CGPA', value: cgpa.toFixed(2), color: spec.accent, big: true },
        { label: spec.standingLabel, value: standing, color: spec.accentDark, small: false },
      ]

  const summaryHtml = `
    <div style="display:grid;grid-template-columns:repeat(${summaryCards.length}, 1fr);gap:12px;margin-top:22px;page-break-inside:avoid;">
      ${summaryCards
        .map(
          (card) => `
        <div style="border:1.5px solid #cbd5e1;border-radius:14px;padding:14px 16px;background:linear-gradient(135deg,white,#f8fafc);box-shadow:0 4px 12px rgba(0,0,0,0.04);position:relative;overflow:hidden;">
          <div style="position:absolute;top:0;left:0;right:0;height:3px;background:${spec.gradient};"></div>
          <div style="font-size:9px;font-weight:800;letter-spacing:0.7px;color:#64748b;margin-bottom:8px;">${escapeHtml(card.label)}</div>
          <div style="font-size:${(card as any).big ? '24px' : (card as any).small ? '13px' : '20px'};font-weight:900;color:${card.color};line-height:1.15;letter-spacing:-0.2px;">${escapeHtml(fitText(card.value, 28))}</div>
        </div>
      `
        )
        .join('')}
    </div>
  `

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(buildSlipFilename(payload))}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap');
    * { font-family: 'Inter', Helvetica, Arial, sans-serif; box-sizing: border-box; }
  body { margin:0; padding:0; background:#f1f5f9; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  @media print {
    body { background:white; }
    .no-print { display:none !important; }
    .page { box-shadow:none !important; margin:0 !important; }
  }
  .page { position:relative; width:210mm; min-height:297mm; margin:0 auto; background:white; padding:18mm 14mm 16mm 14mm; box-shadow:0 20px 60px rgba(0,0,0,0.12); overflow:hidden; }
  table th { padding:10px 8px; font-size:10px; font-weight:800; letter-spacing:0.3px; text-transform:uppercase; }
  table td { padding:9px 8px; font-size:11px; border-bottom:1px solid #eef2f7; }
  .toolbar { position:fixed;top:0;left:0;right:0;z-index:9999;background:rgba(15,23,42,0.94);backdrop-filter:blur(14px);padding:10px 16px;display:flex;justify-content:space-between;align-items:center; }
  .toolbar button { border:none;border-radius:10px;padding:9px 16px;font-size:13px;font-weight:700;cursor:pointer;transition:all 0.2s; }
  .toolbar button:hover { transform:translateY(-1px); }
</style>
</head>
<body>
  <div class="toolbar no-print">
    <button onclick="window.history.back()" style="background:#334155;color:white;">← Back</button>
    <div style="display:flex;gap:10px;align-items:center;">
      <span style="color:#94a3b8;font-size:12px;">${escapeHtml(schoolName)} • ${escapeHtml(payload.matricNumber || payload.studentName)}</span>
      <button onclick="window.print()" style="background:white;color:#0f172a;box-shadow:0 4px 12px rgba(0,0,0,0.15);">🖨 Print / Save as PDF</button>
    </div>
  </div>
  ${watermarkHtml}
  <div class="page" style="margin-top:54px;">
    <div style="height:5px;width:100%;background:${spec.gradient};border-radius:999px;margin-bottom:16px;"></div>
    
    <div style="display:flex;gap:18px;align-items:flex-start;">
      ${logoHtml}
      <div style="flex:1;text-align:center;padding-top:2px;">
        <h1 style="margin:0;font-size:17px;font-weight:900;letter-spacing:0.3px;color:${spec.accent};text-transform:uppercase;line-height:1.25;">${escapeHtml(schoolName)}</h1>
        ${payload.institutionMotto ? `<div style="margin-top:5px;font-size:11px;font-style:italic;color:#475569;font-weight:500;">"${escapeHtml(payload.institutionMotto)}"</div>` : ''}
        ${payload.institutionAddress ? `<div style="margin-top:4px;font-size:10px;color:#64748b;line-height:1.4;">${escapeHtml(payload.institutionAddress)}</div>` : ''}
      </div>
      <div style="width:78px;"></div>
    </div>

    <div style="margin-top:16px;padding:11px 16px;background:linear-gradient(90deg,${spec.bannerBg},white);border:1px solid ${spec.bannerBorder};border-radius:12px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,0.03);">
      <div style="font-size:11px;font-weight:900;letter-spacing:1px;color:${spec.bannerText};">${escapeHtml(spec.docTitle)}</div>
    </div>

    <div style="display:flex;gap:16px;margin-top:18px;align-items:flex-start;">
      <div style="flex-shrink:0;">${passportHtml}</div>
      <div style="flex:1;">${bioGridHtml}</div>
    </div>

    ${blocksHtml}
    ${summaryHtml}

    <div style="margin-top:30px;border-top:1px solid #e2e8f0;padding-top:18px;display:flex;justify-content:space-between;align-items:flex-end;page-break-inside:avoid;">
      <div>
        <div style="font-size:9px;color:#94a3b8;font-weight:500;">Generated: ${new Date().toLocaleString()}</div>
        <div style="margin-top:6px;font-size:9px;color:#94a3b8;line-height:1.4;max-width:380px;">Provisional academic statement - subject to official registry verification. This document is computer generated and does not require physical signature when verified online.</div>
      </div>
      <div style="text-align:center;min-width:200px;">
        <div style="width:200px;height:1px;background:linear-gradient(90deg,#334155,#94a3b8);margin:0 auto 10px auto;"></div>
        <div style="font-size:10px;font-weight:800;color:#334155;letter-spacing:0.2px;">${escapeHtml(spec.signatory)}</div>
        <div style="margin-top:3px;font-size:8px;color:#94a3b8;font-weight:600;letter-spacing:0.3px;">Signature & Official Stamp</div>
      </div>
    </div>

    <div style="margin-top:20px;text-align:center;font-size:8px;color:#cbd5e1;letter-spacing:0.6px;font-weight:600;">${escapeHtml(schoolName.toUpperCase())} • ACADEMIC REGISTRY • ${new Date().getFullYear()} • OFFICIAL TRANSCRIPT SLIP</div>
  </div>
</body>
</html>`

  const blob = new Blob([html], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  const win = window.open(url, '_blank')
  if (!win) {
    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    iframe.src = url
    document.body.appendChild(iframe)
    iframe.onload = () => {
      setTimeout(() => {
        try { iframe.contentWindow?.print() } catch {}
      }, 500)
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    return
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
