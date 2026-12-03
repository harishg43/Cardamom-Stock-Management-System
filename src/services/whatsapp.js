const messageLabels = {
  en: {
    greeting: 'Dear',
    addRegistered: 'Your stock has been successfully registered.',
    beforeDry: 'Before Dry:',
    afterDry: 'After Dry:',
    stockIn: 'Stock In has been recorded successfully.',
    bagsReceived: 'Bags Received',
    weightReceived: 'Weight Received',
    stockOut: 'Stock Out has been recorded successfully.',
    bagsIssued: 'Bags Issued',
    weightIssued: 'Weight Issued',
    remainingStock: 'Remaining Stock:',
    bags: 'Bags',
    weight: 'Weight',
    date: 'Date',
    thankYou: 'Thank you!',
  },
  ta: {
    greeting: 'அன்புள்ள',
    addRegistered: 'உங்கள் சரக்கு வெற்றிகரமாக பதிவு செய்யப்பட்டது.',
    beforeDry: 'உலர்த்துவதற்கு முன்:',
    afterDry: 'உலர்த்திய பிறகு:',
    stockIn: 'சரக்கு வரவு வெற்றிகரமாக பதிவு செய்யப்பட்டது.',
    bagsReceived: 'பெறப்பட்ட பைகள்',
    weightReceived: 'பெறப்பட்ட எடை',
    stockOut: 'சரக்கு வெளியேற்றம் வெற்றிகரமாக பதிவு செய்யப்பட்டது.',
    bagsIssued: 'வழங்கப்பட்ட பைகள்',
    weightIssued: 'வழங்கப்பட்ட எடை',
    remainingStock: 'மீதமுள்ள சரக்கு:',
    bags: 'பைகள்',
    weight: 'எடை',
    date: 'தேதி',
    thankYou: 'நன்றி!',
  },
  ml: {
    greeting: 'പ്രിയ',
    addRegistered: 'നിങ്ങളുടെ സ്റ്റോക്ക് വിജയകരമായി രജിസ്റ്റർ ചെയ്തു.',
    beforeDry: 'ഉണക്കുന്നതിന് മുമ്പ്:',
    afterDry: 'ഉണക്കിയ ശേഷം:',
    stockIn: 'സ്റ്റോക്ക് ഇൻ വിജയകരമായി രേഖപ്പെടുത്തി.',
    bagsReceived: 'ലഭിച്ച ചാക്കുകൾ',
    weightReceived: 'ലഭിച്ച ഭാരം',
    stockOut: 'സ്റ്റോക്ക് ഔട്ട് വിജയകരമായി രേഖപ്പെടുത്തി.',
    bagsIssued: 'നൽകിയ ചാക്കുകൾ',
    weightIssued: 'നൽകിയ ഭാരം',
    remainingStock: 'ശേഷിക്കുന്ന സ്റ്റോക്ക്:',
    bags: 'ചാക്കുകൾ',
    weight: 'ഭാരം',
    date: 'തീയതി',
    thankYou: 'നന്ദി!',
  },
}

export const normalizeIndianWhatsAppPhone = (value) => {
  const phone = String(value ?? '').trim()
  if (!phone || !/^(?:\+|00)?[0-9][0-9\s().-]*$/.test(phone)) return ''

  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('0091') && digits.length === 14) {
    digits = digits.slice(4)
  } else if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2)
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1)
  }

  return digits.length === 10 && /^[6-9]/.test(digits) ? `91${digits}` : ''
}

export const buildWhatsAppMessage = (transaction, language) => {
  const labels = messageLabels[language] ?? messageLabels.en
  const lines = [
    'GURUSAMY CARDAMOM MANAGEMENT SYSTEM',
    '',
    `${labels.greeting} ${transaction.customerName},`,
    '',
  ]
  const addBagWeight = (bags, weight) => {
    const values = []
    if (bags != null) values.push(`${labels.bags}: ${bags}`)
    if (weight != null) values.push(`${labels.weight}: ${weight} kg`)
    return values
  }

  if (transaction.type === 'add') {
    lines.push(labels.addRegistered, '')
    const beforeDry = addBagWeight(transaction.beforeDryBags, transaction.beforeDryWeight)
    if (beforeDry.length) lines.push(labels.beforeDry, ...beforeDry, '')
    const afterDry = addBagWeight(transaction.afterDryBags, transaction.afterDryWeight)
    if (afterDry.length) lines.push(labels.afterDry, ...afterDry, '')
  } else if (transaction.type === 'in') {
    lines.push(labels.stockIn, '')
    if (transaction.afterDryBags != null) {
      lines.push(`${labels.bagsReceived}: ${transaction.afterDryBags}`)
    }
    lines.push(`${labels.weightReceived}: ${transaction.afterDryWeight} kg`, '')
  } else {
    lines.push(labels.stockOut, '')
    if (transaction.afterDryBags != null) {
      lines.push(`${labels.bagsIssued}: ${transaction.afterDryBags}`)
    }
    lines.push(`${labels.weightIssued}: ${transaction.afterDryWeight} kg`, '', labels.remainingStock)
    if (transaction.remainingBags != null) {
      lines.push(`${transaction.remainingBags} ${labels.bags.toLocaleLowerCase()}`)
    }
    lines.push(`${transaction.remainingWeight} kg`, '')
  }

  lines.push(`${labels.date}: ${transaction.stockDate}`, '', labels.thankYou)
  return lines.join('\n')
}
