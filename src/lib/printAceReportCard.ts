export interface AceReportData {
  schoolName: string
  schoolMotto: string
  schoolLogo: string
  schoolAddress: string
  schoolPhone?: string
  schoolEmail?: string
  schoolPhone?: string
  schoolEmail?: string
  studentName: string
  admissionNo: string
  sessionName: string
  className?: string
  termName: string
  termEndDate: string
  nextTermBegins: string
  passportUrl: string
  paceScores: Array<{ subject_id: string; pace_no: string; pt_score: number | null; grade?: string | null }>
  subjects: Array<{ id: string; name: string }>
  report: {
    reading_wpm?: number | string
    reading_progress?: string
    reading_comprehension?: number | string
    reading_composite?: number | string
    paces_completed?: number | string
    paces_avg?: number | string
    paces_total?: number | string
    day_in_term?: number | string
    days_absent?: number | string
    supervisor_comment?: string
    principal_comment?: string
    hacs_score?: number | string
    nce_score?: number | string
    total_score?: number | string
    habits_traits?: Record<string, string>
    alphabet_progress?: Record<string, string>
  } | null
}

function esc(s: any): string {
  if (s === null || s === undefined) return ''
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
function fmt(val: any): string {
  if (val === null || val === undefined || val === '') return '-'
  const n = Number(val)
  if (isNaN(n)) return String(val)
  return n === Math.round(n) ? String(Math.round(n)) : n.toFixed(1)
}

export function printAceReportCard(data: AceReportData) {
  const r = data.report
  const brand = '#1e3a8a'
  const accent = '#b45309'
  const light = '#eef2ff'
  const border = '#c7d2fe'
  const grey = '#64748b'

  const subjectOrder = (name: string) => {
    const n = name.toLowerCase()
    if (n.includes('math')) return 1
    if (n.includes('english')) return 2
    if (n.includes('science')) return 3
    if (n.includes('social')) return 4
    if (n.includes('word')) return 5
    if (n.includes('bible')) return 6
    return 9
  }
  const rows = data.subjects
    .map(sub => ({
      name: sub.name,
      scores: data.paceScores.filter(p => p.subject_id === sub.id)
        .sort((a, b) => String(a.pace_no).localeCompare(String(b.pace_no), undefined, { numeric: true })),
    }))
    .filter(row => row.scores.length > 0)
    .sort((a, b) => subjectOrder(a.name) - subjectOrder(b.name) || a.name.localeCompare(b.name))

  const maxPaces = Math.max(1, ...rows.map(row => row.scores.length))
  const allScores = rows.flatMap(row => row.scores.filter(s => s.pt_score != null).map(s => Number(s.pt_score)).filter(n => !isNaN(n)))
  const overallTotal = allScores.reduce((a, b) => a + b, 0)
  const overallAvg = allScores.length ? overallTotal / allScores.length : 0

  const paceHead = Array.from({ length: maxPaces }, (_, i) => `<th>P${i + 1}</th>`).join('')
  const paceRows = rows.map(row => {
    const vals = row.scores.filter(s => s.pt_score != null).map(s => Number(s.pt_score)).filter(n => !isNaN(n))
    const total = vals.reduce((a, b) => a + b, 0)
    const avg = vals.length ? total / vals.length : 0
    const cells = Array.from({ length: maxPaces }, (_, i) => {
      const s = row.scores[i]
      return s ? `<td><div class="paceNo">${esc(s.pace_no)}</div><div class="paceScore">${esc(s.grade || fmt(s.pt_score))}</div></td>` : '<td class="empty">-</td>'
    }).join('')
    return `<tr><td class="subject">${esc(row.name)}<div class="subNote">${row.scores.length} PACEs</div></td>${cells}<td class="total">${vals.length ? fmt(total) : '-'}</td><td class="avg">${vals.length ? fmt(avg) : '-'}</td></tr>`
  }).join('')

  const habitGroups: [string, [string, string][]][] = [
    ['Work Habits', [['attentive_to_directions','Attentive to directions'],['works_well_independently','Works well independently'],['does_not_disturb_others','Does not disturb others'],['does_work_neatly','Does work neatly'],['responsible_for_materials','Responsible for materials'],['completes_work_required','Completes work required']]],
    ['Social Traits', [['considerate_of_others','Considerate of others'],['is_cooperative','Is cooperative'],['exhibits_self_control','Exhibits self control'],['respectful_of_authority','Respectful of authority'],['responds_well_to_corrections','Responds well to corrections'],['promotes_school_spirit','Promotes school spirit']]],
    ['Personal Traits', [['ability_to_establish_own_goals','Ability to establish own goals'],['successfully_reaches_goals','Successfully reaches goals'],['displays_flexibility','Displays flexibility'],['shows_creativity','Shows creativity'],['general_overall_progress','General overall progress']]],
  ]
  const habits = r?.habits_traits || {}
  const habitsHtml = habitGroups.map(([title, items]) => `
    <div class="habitCol">
      <div class="habitTitle">${title}</div>
      ${items.map(([key, label]) => `<div class="habitRow"><span>${label}</span><strong>${esc(habits[key] || '-')}</strong></div>`).join('')}
    </div>`).join('')

  const alpha = r?.alphabet_progress || {}
  const hasAlpha = Object.values(alpha).some(v => v)
  const isRR = (data.className || '').toUpperCase().replace(/\s+/g, '').includes('RR')
  const isGrade1 = (data.className || '').includes('Grade 1')
  const rrLessons: [string, string][] = [['antelope','Antelope'],['mule','Mule'],['sunfish','Sunfish'],['fox','Fox'],['rabbit','Rabbit'],['elephant','Elephant'],['buffalo','Buffalo'],['nightingale','Nightingale'],['goldfish','Goldfish'],['tiger','Tiger'],['peacock','Peacock'],['inchworm','Inchworm'],['duck','Duck'],['hippopotamus','Hippopotamus'],['ostrich','Ostrich'],['lizard','Lizard'],['kangaroo','Kangaroo'],['cockatoo','Cockatoo'],['jaguar','Jaguar'],['walrus','Walrus'],['umbrella_bird','Umbrella Bird'],['vole','Vole'],['quail','Quail'],['ox','Ox'],['yak','Yak'],['zebra','Zebra'],['ape','Ape'],['emu','Emu'],['gerbil','Gerbil'],['ibex','Ibex'],['okapi','Okapi'],['civet','Civet'],['unicorn','Unicorn'],['butterfly','Butterfly'],['armadillo','Armadillo'],['review','Review']]
  const rrSkills: [string, string][] = [['sound_recognition','Sound Recognition'],['auditory_comprehension','Auditory Comprehension'],['oral_work','Oral Work'],['physical_development','Physical Development']]
  const grade1Lessons: [string, string][] = [['ape','Ape'],['antelope','Antelope'],['armadillo','Armadillo'],['mule','Mule'],['sunfish','Sunfish'],['fox','Fox'],['robin','Robin'],['emu','Emu'],['elephant','Elephant'],['buffalo','Buffalo'],['nightingale','Nightingale'],['gerbil','Gerbil'],['panther','Panther'],['tiger','Tiger'],['peacock','Peacock'],['ibex','Ibex'],['inchworm','Inchworm'],['duck','Duck'],['hippopotamus','Hippopotamus'],['okapi','Okapi'],['ostrich','Ostrich'],['lizard','Lizard'],['kangaroo','Kangaroo'],['cockatoo','Cockatoo'],['giraffe','Giraffe'],['jaguar','Jaguar'],['walrus','Walrus'],['unicorn','Unicorn'],['umbrella_bird','Umbrella Bird'],['vole','Vole'],['quail','Quail'],['ox','Ox'],['butterfly','Butterfly'],['yak','Yak'],['zebra','Zebra']]
  const grade1Skills: [string, string][] = [['letter_recognition','Letter Recognition'],['sounding_of_letter','Sounding of Letter'],['letter_formation','Letter Formation'],['blending_of_sounds','Blending of Sounds'],['physical_development','Physical Development'],['bible_memorization','Bible Memorization']]
  const alphaLessons = isRR ? rrLessons : grade1Lessons
  const alphaSkills = isRR ? rrSkills : grade1Skills
  const alphabetHtml = hasAlpha && (isRR || isGrade1) ? `
    <section class="card">
      <div class="cardHead">${isRR ? 'READING PROGRESS' : 'ALPHABET PROGRESS'}</div>
      <table class="alphaTable">
        <thead><tr><th class="left">Lesson</th>${alphaSkills.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>
        ${alphaLessons.map(([lk, ll], li) => `<tr style="background:${['#cfe8f7','#fff3a6','#f8bbd0'][isRR ? li % 3 : Math.floor(li / 3) % 3]}"><td class="left strong">${ll}</td>${alphaSkills.map(([sk]) => `<td class="rating">${esc(alpha[lk + '__' + sk] || Object.entries(alpha).find(([k]) => k.endsWith('__' + sk) && ('_' + k.split('__')[0] + '_').includes('_' + lk + '_'))?.[1] || '-')}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
      <div class="alphaFoot">Civics: <strong>${esc([alpha.civics_1, alpha.civics_2, alpha.civics_3].filter(Boolean).join(', ') || '-')}</strong>
      &nbsp; Post Test: <strong>${esc(alpha.post_test_score ? alpha.post_test_score + '%' : '-')}</strong> ${esc(alpha.post_test_date || '')}
      ${alpha.post_test_comments ? `<div class="italic">${esc(alpha.post_test_comments)}</div>` : ''}</div>
    </section>` : ''

  const logoHtml = data.schoolLogo
    ? `<img src="${esc(data.schoolLogo)}" class="logo" />`
    : `<div class="logoFallback">${esc((data.schoolName || 'S').slice(0, 1))}</div>`
  const passportHtml = data.passportUrl
    ? `<img src="${esc(data.passportUrl)}" class="passport" />`
    : `<div class="passportFallback">PASSPORT</div>`

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc((data.studentName || 'Student').replace(/\s+/g, '_'))}_ACE_Report</title>
  <style>
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; margin: 0; padding: 7mm; position: relative; } .watermark { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; z-index: 0; pointer-events: none; } .watermark img { width: 62%; max-height: 62%; object-fit: contain; opacity: .07; } .page { position: relative; z-index: 1; }
    .page { width: 100%; }
    .header { display: flex; align-items: center; gap: 14px; border-bottom: 3px solid ${brand}; padding-bottom: 10px; }
    .logo { width: 72px; height: 72px; object-fit: contain; }
    .logoFallback { width: 72px; height: 72px; border-radius: 12px; background: ${brand}; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 32px; font-weight: 800; }
    .schoolInfo { flex: 1; text-align: center; }
    .schoolName { font-size: 23px; font-weight: 800; color: ${brand}; letter-spacing: .4px; text-transform: uppercase; }
    .motto { font-size: 11px; font-style: italic; color: ${accent}; margin-top: 2px; }
    .address { font-size: 10px; color: ${grey}; margin-top: 2px; }
    .reportTitle { margin-top: 7px; display: inline-block; background: ${brand}; color: #fff; font-size: 11px; font-weight: 700; letter-spacing: 2px; padding: 4px 14px; border-radius: 999px; }
    .passport { width: 78px; height: 92px; object-fit: cover; object-position: top; border: 2px solid ${brand}; border-radius: 8px; }
    .passportFallback { width: 78px; height: 92px; border: 1.5px dashed ${border}; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 9px; letter-spacing: 1px; color: ${grey}; background: ${light}; }
    .infoGrid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 10px 0; }
    .infoBox { background: ${light}; border: 1px solid ${border}; border-radius: 8px; padding: 6px 9px; }
    .infoLabel { font-size: 8px; font-weight: 700; letter-spacing: 1px; color: ${grey}; text-transform: uppercase; }
    .infoValue { font-size: 12px; font-weight: 700; color: #0f172a; margin-top: 1px; }
    .summaryStrip { display: flex; gap: 6px; margin-bottom: 10px; }
    .summaryBox { flex: 1; text-align: center; border: 1px solid ${border}; border-radius: 8px; padding: 7px 4px; background: #fff; }
    .summaryValue { font-size: 17px; font-weight: 800; color: ${brand}; }
    .summaryLabel { font-size: 8px; font-weight: 700; letter-spacing: 1px; color: ${grey}; text-transform: uppercase; }
    .card { border: 1px solid ${border}; border-radius: 10px; overflow: hidden; margin-bottom: 7px; } thead { display: table-header-group; } tr { page-break-inside: avoid; }
    .cardHead { background: ${brand}; color: #fff; text-align: center; font-size: 11px; font-weight: 700; letter-spacing: 2px; padding: 7px; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th { background: ${light}; color: ${brand}; font-size: 8px; letter-spacing: .3px; padding: 5px 2px; border-bottom: 1px solid ${border}; }
    td { font-size: 10px; text-align: center; padding: 5px 2px; border-bottom: 1px solid #e2e8f0; overflow-wrap: anywhere; }
    .subject { text-align: left; font-weight: 700; padding-left: 8px; width: 18%; }
    .subNote { font-size: 8px; font-weight: 400; color: ${grey}; }
    .paceNo { font-size: 8px; color: ${grey}; }
    .paceScore { font-size: 11px; font-weight: 800; }
    .empty { color: #cbd5e1; }
    .total { font-weight: 800; color: ${accent}; font-size: 13px; }
    .avg { font-weight: 800; color: ${brand}; font-size: 13px; }
    .readingGrid { display: grid; grid-template-columns: repeat(4, 1fr); }
    .readingBox { text-align: center; padding: 9px 4px; border-right: 1px solid #e2e8f0; }
    .readingValue { font-size: 16px; font-weight: 800; color: ${brand}; }
    .readingLabel { font-size: 8px; font-weight: 700; letter-spacing: .8px; color: ${grey}; text-transform: uppercase; margin-top: 2px; }
    .keyLine { text-align: center; font-size: 9px; color: ${grey}; padding: 5px; }
    .habitsFlex { display: flex; }
    .habitCol { flex: 1; border-right: 1px solid #e2e8f0; }
    .habitTitle { background: ${light}; color: ${brand}; font-size: 10px; font-weight: 800; padding: 6px 9px; }
    .habitRow { display: flex; justify-content: space-between; gap: 6px; font-size: 10px; padding: 5px 9px; border-top: 1px solid #f1f5f9; }
    .habitRow strong { color: ${brand}; font-size: 12px; }
    .alphaTable td, .alphaTable th { font-size: 9px; padding: 3px 4px; }
    .left { text-align: left; padding-left: 9px; }
    .strong { font-weight: 700; }
    .rating { font-weight: 800; color: ${brand}; font-size: 11px; }
    .alphaFoot { font-size: 10px; padding: 7px 9px; }
    .italic { font-style: italic; margin-top: 3px; }
    .comments { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 12px; }
    .commentLabel { font-size: 9px; font-weight: 800; letter-spacing: 1px; color: ${brand}; text-transform: uppercase; }
    .commentText { font-size: 11px; font-style: italic; min-height: 30px; margin: 4px 0 8px; }
    .signLine { border-top: 1px solid #94a3b8; padding-top: 3px; font-size: 8px; color: ${grey}; letter-spacing: .6px; }
    .footerScores { display: flex; gap: 6px; }
    .footerBox { flex: 1; text-align: center; background: ${brand}; color: #fff; border-radius: 8px; padding: 8px 4px; }
    .footerValue { font-size: 17px; font-weight: 800; }
    .footerLabel { font-size: 8px; letter-spacing: 1px; opacity: .85; text-transform: uppercase; }
    .bottomLine { display: flex; justify-content: space-between; margin-top: 12px; font-size: 8px; color: ${grey}; }
    .powered { text-align: center; flex: 1; }
    .powered strong { color: ${brand}; }
  </style></head><body>${data.schoolLogo ? `<div class="watermark"><img src="${esc(data.schoolLogo)}" /></div>` : ''}<div class="page">
    <div class="header">
      ${logoHtml}
      <div class="schoolInfo">
        <div class="schoolName">${esc(data.schoolName)}</div>
        ${data.schoolMotto ? `<div class="motto">${esc(data.schoolMotto)}</div>` : ''}
        ${data.schoolAddress ? `<div class="address">${esc(data.schoolAddress)}</div>` : ''}
        ${(data.schoolPhone || data.schoolEmail) ? `<div class="address">${esc([data.schoolPhone, data.schoolEmail].filter(Boolean).join(' | '))}</div>` : ''}
        <div class="reportTitle">ACE PROGRESS REPORT</div>
      </div>
      ${passportHtml}
    </div>

    <div class="infoGrid">
      <div class="infoBox"><div class="infoLabel">Student Name</div><div class="infoValue">${esc(data.studentName)}</div></div>
      <div class="infoBox"><div class="infoLabel">Admission No</div><div class="infoValue">${esc(data.admissionNo || '-')}</div></div>
      <div class="infoBox"><div class="infoLabel">Class</div><div class="infoValue">${esc(data.className || '-')}</div></div>
      <div class="infoBox"><div class="infoLabel">Session</div><div class="infoValue">${esc(data.sessionName || '-')}</div></div>
      <div class="infoBox"><div class="infoLabel">Term</div><div class="infoValue">${esc(data.termName || '-')}</div></div>
      <div class="infoBox"><div class="infoLabel">Term Ends</div><div class="infoValue">${esc(data.termEndDate && data.termEndDate !== 'Invalid Date' ? data.termEndDate : '-')}</div></div>
      <div class="infoBox"><div class="infoLabel">Next Term Begins</div><div class="infoValue">${esc(data.nextTermBegins && data.nextTermBegins !== 'Invalid Date' ? data.nextTermBegins : '-')}</div></div>
      <div class="infoBox"><div class="infoLabel">Days in Term / Absent</div><div class="infoValue">${fmt(r?.day_in_term)} / ${fmt(r?.days_absent)}</div></div>
    </div>

    <div class="summaryStrip">
      <div class="summaryBox"><div class="summaryValue">${allScores.length}</div><div class="summaryLabel">Total PACEs</div></div>
      <div class="summaryBox"><div class="summaryValue">${allScores.length ? fmt(overallTotal) : '-'}</div><div class="summaryLabel">Total Score</div></div>
      <div class="summaryBox"><div class="summaryValue">${allScores.length ? fmt(overallAvg) : '-'}</div><div class="summaryLabel">Overall Average</div></div>
    </div>

    <section class="card">
      <div class="cardHead">PACE SCORES</div>
      <table>
        <tr><th style="text-align:left;padding-left:10px;">Subject</th>${paceHead}<th>Total</th><th>Avg</th></tr>
        ${paceRows || '<tr><td colspan="4">No PACE scores recorded</td></tr>'}
      </table>
    </section>

    ${alphabetHtml}

    <section class="card">
      <div class="cardHead">READING PROGRESS</div>
      <div class="readingGrid">
        <div class="readingBox"><div class="readingValue">${fmt(r?.reading_wpm)}</div><div class="readingLabel">Words Per Minute</div></div>
        <div class="readingBox"><div class="readingValue">${fmt(r?.reading_comprehension)}</div><div class="readingLabel">Comprehension</div></div>
        <div class="readingBox"><div class="readingValue">${fmt(r?.reading_composite)}</div><div class="readingLabel">Composite</div></div>
        <div class="readingBox"><div class="readingValue">${esc(r?.reading_progress || '-')}</div><div class="readingLabel">Reading Level</div></div>
      </div>
    </section>

    <section class="card">
      <div class="cardHead">DESIRABLE HABITS AND TRAITS</div>
      <div class="keyLine">E Excellent &nbsp; G Good &nbsp; S Satisfactory &nbsp; N Needs Improvement</div>
      <div class="habitsFlex">${habitsHtml}</div>
    </section>

    <div class="comments">
      <div>
        <div class="commentLabel">Supervisor Comment</div>
        <div class="commentText">${esc(r?.supervisor_comment || '-')}</div>
        <div class="signLine">SUPERVISOR SIGNATURE</div>
      </div>
      <div>
        <div class="commentLabel">Principal Comment</div>
        <div class="commentText">${esc(r?.principal_comment || '-')}</div>
        <div class="signLine">PRINCIPAL SIGNATURE</div>
      </div>
    </div>

    <div class="footerScores">
      <div class="footerBox"><div class="footerValue">${fmt(r?.hacs_score)}</div><div class="footerLabel">HACS Score</div></div>
      <div class="footerBox"><div class="footerValue">${fmt(r?.nce_score)}</div><div class="footerLabel">NCE Score</div></div>
      <div class="footerBox"><div class="footerValue">${fmt(r?.total_score)}</div><div class="footerLabel">Total Score</div></div>
    </div>

    <div class="bottomLine">
      <div>Generated on ${new Date().toLocaleString()}</div>
      
    </div>
  </div></body></html>`

  const existing = document.getElementById('print-overlay-frame')
  if (existing) existing.remove()
  const frame = document.createElement('iframe')
  frame.id = 'print-overlay-frame'
  frame.style.position = 'fixed'
  frame.style.right = '0'
  frame.style.bottom = '0'
  frame.style.width = '0'
  frame.style.height = '0'
  frame.style.border = '0'
  frame.style.zIndex = '-1'
  document.body.appendChild(frame)
  const doc = frame.contentWindow?.document
  if (!doc) return
  doc.open()
  doc.write(html)
  doc.close()
  setTimeout(() => {
    const originalTitle = document.title
    document.title = (data.studentName || 'Student').replace(/\s+/g, '_') + '_ACE_Report'
    frame.contentWindow?.focus()
    frame.contentWindow?.print()
    setTimeout(() => {
      document.title = originalTitle
      frame.remove()
    }, 1000)
  }, 600)
}
