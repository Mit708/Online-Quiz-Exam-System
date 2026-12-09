/**
 * Client-Side Standalone Vector PDF Certificate Generator & Downloader
 * Generates official PDF 1.4 documents directly in the browser.
 * Works 100% offline, requires no external dependencies or server roundtrips.
 */

function escapePdfText(str) {
  if (!str) return ''
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function getByteLength(str) {
  return new TextEncoder().encode(str).length
}

export function generateCertificatePdfBlob({
  candidateName = 'Student Candidate',
  quizTitle = 'Academic Examination',
  score = 100,
  grade = 'A+',
  accuracy = 100,
  subject = 'Computer Science',
  dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
  certId = 'OQESVERIFIED'
}) {
  const width = 842 // A4 Landscape (72 DPI points)
  const height = 595

  const streamCommands = []

  // Background Fill (Deep elegant navy/charcoal background)
  streamCommands.push('q')
  streamCommands.push('0.06 0.07 0.16 rg') // #0f1128
  streamCommands.push(`0 0 ${width} ${height} re f`)

  // Outer Gold Border
  streamCommands.push('0.85 0.65 0.13 RG') // Gold #d97706
  streamCommands.push('4 w')
  streamCommands.push(`24 24 ${width - 48} ${height - 48} re S`)

  // Inner Subtle Gold Border
  streamCommands.push('0.98 0.75 0.18 RG') // #fbbf24
  streamCommands.push('1.5 w')
  streamCommands.push(`32 32 ${width - 64} ${height - 64} re S`)

  // Corner decorative accents
  const corners = [
    [32, 32], [width - 32, 32], [32, height - 32], [width - 32, height - 32]
  ]
  corners.forEach(([cx, cy]) => {
    streamCommands.push('0.98 0.75 0.18 RG')
    streamCommands.push('2 w')
    streamCommands.push(`${cx - 10} ${cy - 10} 20 20 re S`)
  })

  // Header Title - OQES BOARD
  streamCommands.push('BT')
  streamCommands.push('/F1 14 Tf')
  streamCommands.push('0.98 0.75 0.18 rg') // Gold
  streamCommands.push(`1 0 0 1 230 528 Tm`)
  streamCommands.push(`(${escapePdfText('ONLINE QUIZ & EXAM SYSTEM (OQES)')}) Tj`)
  streamCommands.push('ET')

  streamCommands.push('BT')
  streamCommands.push('/F2 9 Tf')
  streamCommands.push('0.7 0.75 0.85 rg') // Light slate
  streamCommands.push(`1 0 0 1 270 512 Tm`)
  streamCommands.push(`(${escapePdfText('ACADEMIC EXCELLENCE & VERIFICATION BOARD')}) Tj`)
  streamCommands.push('ET')

  // Main Certificate Title
  streamCommands.push('BT')
  streamCommands.push('/F1 28 Tf')
  streamCommands.push('1 1 1 rg') // White
  streamCommands.push(`1 0 0 1 220 460 Tm`)
  streamCommands.push(`(${escapePdfText('Certificate of Achievement')}) Tj`)
  streamCommands.push('ET')

  // "THIS OFFICIAL RECORD RECOGNIZES THAT"
  streamCommands.push('BT')
  streamCommands.push('/F2 10 Tf')
  streamCommands.push('0.6 0.65 0.78 rg')
  streamCommands.push(`1 0 0 1 275 430 Tm`)
  streamCommands.push(`(${escapePdfText('THIS OFFICIAL RECORD RECOGNIZES THAT')}) Tj`)
  streamCommands.push('ET')

  // Candidate Name
  streamCommands.push('BT')
  streamCommands.push('/F1 24 Tf')
  streamCommands.push('0.98 0.75 0.18 rg') // Gold
  streamCommands.push(`1 0 0 1 240 388 Tm`)
  streamCommands.push(`(${escapePdfText(candidateName)}) Tj`)
  streamCommands.push('ET')

  // Gold line under name
  streamCommands.push('0.98 0.75 0.18 RG')
  streamCommands.push('2 w')
  streamCommands.push(`${(width / 2) - 180} 378 360 0 re S`)

  // Body Description
  streamCommands.push('BT')
  streamCommands.push('/F2 11 Tf')
  streamCommands.push('0.85 0.88 0.95 rg')
  streamCommands.push(`1 0 0 1 170 350 Tm`)
  streamCommands.push(`(${escapePdfText('has successfully demonstrated academic proficiency and completed the examination')}) Tj`)
  streamCommands.push('ET')

  // Quiz Title
  streamCommands.push('BT')
  streamCommands.push('/F1 16 Tf')
  streamCommands.push('0.5 0.7 1 rg') // Cyan-violet
  streamCommands.push(`1 0 0 1 240 322 Tm`)
  streamCommands.push(`("${escapePdfText(quizTitle)}") Tj`)
  streamCommands.push('ET')

  // Metrics Box Background
  const boxW = 540
  const boxH = 50
  const boxX = (width - boxW) / 2
  const boxY = 245
  streamCommands.push('0.1 0.12 0.25 rg')
  streamCommands.push(`${boxX} ${boxY} ${boxW} ${boxH} re f`)
  streamCommands.push('0.39 0.4 0.94 RG') // Border
  streamCommands.push('1 w')
  streamCommands.push(`${boxX} ${boxY} ${boxW} ${boxH} re S`)

  // Metrics Columns
  const colW = boxW / 4
  const metrics = [
    { label: 'SCORE ACHIEVED', val: `${score}%` },
    { label: 'GRADE', val: String(grade) },
    { label: 'ACCURACY', val: `${accuracy}%` },
    { label: 'SUBJECT', val: String(subject) }
  ]

  metrics.forEach((m, idx) => {
    const cx = boxX + (idx * colW) + (colW / 2)
    // Label
    streamCommands.push('BT')
    streamCommands.push('/F2 8 Tf')
    streamCommands.push('0.6 0.65 0.75 rg')
    streamCommands.push(`1 0 0 1 ${cx - 40} ${boxY + 32} Tm`)
    streamCommands.push(`(${escapePdfText(m.label)}) Tj`)
    streamCommands.push('ET')

    // Value
    streamCommands.push('BT')
    streamCommands.push('/F1 13 Tf')
    streamCommands.push('1 1 1 rg')
    streamCommands.push(`1 0 0 1 ${cx - 30} ${boxY + 12} Tm`)
    streamCommands.push(`(${escapePdfText(m.val)}) Tj`)
    streamCommands.push('ET')
  })

  // Signatures & Date Block
  // Left: Board Signature
  streamCommands.push('BT')
  streamCommands.push('/F1 11 Tf')
  streamCommands.push('0.98 0.75 0.18 rg')
  streamCommands.push(`1 0 0 1 110 135 Tm`)
  streamCommands.push(`(${escapePdfText('Mit Thummar / Kaushal / Jaksh')}) Tj`)
  streamCommands.push('ET')

  streamCommands.push('0.6 0.65 0.75 RG')
  streamCommands.push('1 w')
  streamCommands.push('90 128 200 0 re S')

  streamCommands.push('BT')
  streamCommands.push('/F2 9 Tf')
  streamCommands.push('0.6 0.65 0.75 rg')
  streamCommands.push(`1 0 0 1 125 114 Tm`)
  streamCommands.push(`(${escapePdfText('OQES Examination Board')}) Tj`)
  streamCommands.push('ET')

  // Center: Official Stamp Box
  const stampX = width / 2
  const stampY = 135
  streamCommands.push('0.98 0.75 0.18 RG')
  streamCommands.push('1.5 w')
  streamCommands.push(`${stampX - 35} ${stampY - 35} 70 70 re S`)
  streamCommands.push('BT')
  streamCommands.push('/F1 9 Tf')
  streamCommands.push('0.98 0.75 0.18 rg')
  streamCommands.push(`1 0 0 1 ${stampX - 22} ${stampY + 6} Tm`)
  streamCommands.push(`(${escapePdfText('VERIFIED')}) Tj`)
  streamCommands.push('ET')
  streamCommands.push('BT')
  streamCommands.push('/F1 9 Tf')
  streamCommands.push('0.1 0.75 0.5 rg') // Green pass
  streamCommands.push(`1 0 0 1 ${stampX - 20} ${stampY - 14} Tm`)
  streamCommands.push(`(${escapePdfText('★ PASS ★')}) Tj`)
  streamCommands.push('ET')

  // Right: Date Issued
  streamCommands.push('BT')
  streamCommands.push('/F1 11 Tf')
  streamCommands.push('1 1 1 rg')
  streamCommands.push(`1 0 0 1 590 135 Tm`)
  streamCommands.push(`(${escapePdfText(dateStr)}) Tj`)
  streamCommands.push('ET')

  streamCommands.push('0.6 0.65 0.75 RG')
  streamCommands.push('1 w')
  streamCommands.push('560 128 180 0 re S')

  streamCommands.push('BT')
  streamCommands.push('/F2 9 Tf')
  streamCommands.push('0.6 0.65 0.75 rg')
  streamCommands.push(`1 0 0 1 615 114 Tm`)
  streamCommands.push(`(${escapePdfText('Date Issued')}) Tj`)
  streamCommands.push('ET')

  // Bottom Verification Code
  streamCommands.push('BT')
  streamCommands.push('/F2 8 Tf')
  streamCommands.push('0.45 0.5 0.65 rg')
  streamCommands.push(`1 0 0 1 230 54 Tm`)
  streamCommands.push(`(${escapePdfText(`Verification ID: OQES-CERT-${String(certId).slice(-8).toUpperCase()} • Valid Academic Record`)}) Tj`)
  streamCommands.push('ET')

  streamCommands.push('Q')

  const contentStream = streamCommands.join('\n')
  const contentStreamByteLength = getByteLength(contentStream)

  // Assembly of PDF Objects
  const objects = []
  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`)
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n`)
  objects.push(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`)
  objects.push(`4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`)
  objects.push(`5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`)
  objects.push(`6 0 obj\n<< /Length ${contentStreamByteLength} >>\nstream\n${contentStream}\nendstream\nendobj\n`)

  let pdfString = '%PDF-1.4\n'
  const offsets = []
  offsets.push(0) // 0000000000 65535 f

  let currentOffset = getByteLength(pdfString)
  objects.forEach(obj => {
    offsets.push(currentOffset)
    pdfString += obj
    currentOffset = getByteLength(pdfString)
  })

  const xrefOffset = currentOffset
  pdfString += `xref\n0 ${objects.length + 1}\n`
  pdfString += '0000000000 65535 f \n'
  for (let i = 1; i <= objects.length; i++) {
    pdfString += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }

  pdfString += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`

  const uint8 = new TextEncoder().encode(pdfString)
  return new Blob([uint8], { type: 'application/pdf' })
}

/**
 * Triggers a direct browser download of the certificate PDF
 */
export function downloadCertificatePdf(certData) {
  try {
    const candidateName = certData.candidateName || certData.userName || certData.name || 'Student Candidate'
    const quizTitle = certData.quizTitle || certData.title || 'Academic Examination'
    const score = certData.score !== undefined ? Number(certData.score) : 100
    const grade = certData.grade || (score >= 90 ? 'A+' : score >= 80 ? 'A' : score >= 70 ? 'B' : 'C')
    const accuracy = certData.accuracy !== undefined ? Number(certData.accuracy) : score
    const subject = certData.subject || 'General Knowledge'
    const rawId = String(certData.certificateId || certData._id || certData.id || 'OQESVERIFIED')
    const cleanCertId = rawId.replace('OQES-CERT-', '').slice(-8).toUpperCase()
    const dateStr = certData.dateStr || certData.issueDate || certData.createdAt || certData.date
      ? new Date(certData.dateStr || certData.issueDate || certData.createdAt || certData.date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
      : new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

    const blob = generateCertificatePdfBlob({
      candidateName,
      quizTitle,
      score,
      grade,
      accuracy,
      subject,
      dateStr,
      certId: cleanCertId
    })

    const fileName = `OQES-Certificate-${cleanCertId}.pdf`
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()

    setTimeout(() => {
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    }, 200)

    return { success: true, fileName }
  } catch (err) {
    console.error('Failed to download certificate PDF:', err)
    // Secondary fallback: window.print()
    if (typeof window !== 'undefined' && window.print) {
      window.print()
    }
    return { success: false, error: err.message }
  }
}

